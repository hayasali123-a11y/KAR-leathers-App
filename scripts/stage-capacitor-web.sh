#!/bin/sh
# Stage the web build for Capacitor.
#
# The app builds with TanStack Start on nitro, which emits a server build: the
# browser assets in a client directory (normally .output/public) plus the SSR
# bundle next to it. This pipeline never prerenders an SPA shell, so the shell
# HTML is fetched from the built app itself and saved as index.html.
# Capacitor wraps a plain web root that must contain an index.html, so the
# client output is staged into dist/web with the shell as its index.html.
# vite-plugin-pwa writes the service worker to the repo-root dist/ (its outDir
# is not the nitro client directory), so those files are carried over too and
# the APK serves the same /sw.js the web app does. Absolute asset URLs
# (/_build/..., /assets/...) resolve from the WebView root, so the move is safe.
set -e

CLIENT_DIR=""
for candidate in .output/public dist/client dist; do
  if [ -d "$candidate" ]; then CLIENT_DIR="$candidate"; break; fi
done
if [ -z "$CLIENT_DIR" ]; then
  echo "No web build output found (looked for .output/public, dist/client, dist) — run the web build first (bun run build)" >&2
  exit 1
fi

SHELL_HTML=""
for candidate in "$CLIENT_DIR/_shell.html" "$CLIENT_DIR/index.html"; do
  if [ -f "$candidate" ]; then SHELL_HTML="$candidate"; break; fi
done

# The shell is not prerendered in this pipeline, so render it from the built
# app: run the nitro Cloudflare worker locally with wrangler and fetch the
# root page — exactly the HTML the deployed site serves.
if [ -z "$SHELL_HTML" ]; then
  if [ ! -f .output/server/wrangler.json ]; then
    echo "No SPA shell in $CLIENT_DIR and no .output/server/wrangler.json to render one from." >&2
    echo "dist/ contents:" >&2; ls -la dist 2>/dev/null >&2 || true
    echo ".output/ contents:" >&2; ls -R .output 2>/dev/null | head -60 >&2 || true
    exit 1
  fi
  echo "No SPA shell found in $CLIENT_DIR — rendering one from the built app via wrangler dev…" >&2
  WRANGLER_PORT=8787
  SHELL_FILE=$(mktemp /tmp/web-shell-XXXXXX.html)
  # Use the local wrangler (a devDependency); a bare `bunx wrangler` can stall
  # a cold runner on the download prompt.
  ./node_modules/.bin/wrangler dev --config .output/server/wrangler.json --port "$WRANGLER_PORT" >/tmp/wrangler-dev.log 2>&1 &
  WRANGLER_PID=$!
  trap 'kill "$WRANGLER_PID" 2>/dev/null || true' EXIT INT TERM
  ok=""
  for i in $(seq 1 240); do
    if curl -fsS "http://localhost:$WRANGLER_PORT/" -o "$SHELL_FILE" 2>/dev/null; then ok=1; break; fi
    sleep 0.5
  done
  kill "$WRANGLER_PID" 2>/dev/null || true
  trap - EXIT INT TERM
  if [ -z "$ok" ]; then
    echo "Could not fetch the app shell from wrangler dev. Log:" >&2
    tail -30 /tmp/wrangler-dev.log >&2 || true
    echo "dist/ contents:" >&2; ls -la dist 2>/dev/null >&2 || true
    echo ".output/ contents:" >&2; ls -R .output 2>/dev/null | head -60 >&2 || true
    exit 1
  fi
  SHELL_HTML="$SHELL_FILE"
fi

mkdir -p dist/web
for entry in "$CLIENT_DIR"/*; do
  base=$(basename "$entry")
  # Never copy the staging directory into itself when the client dir is dist/.
  if [ "$base" = "web" ]; then continue; fi
  cp -r "$entry" dist/web/
done
if [ "$CLIENT_DIR" != "dist" ]; then
  for f in dist/sw.js dist/workbox-*.js; do
    if [ -f "$f" ]; then cp "$f" dist/web/; fi
  done
fi
cp "$SHELL_HTML" dist/web/index.html
case "$SHELL_HTML" in
  "$CLIENT_DIR/_shell.html"|"$CLIENT_DIR/index.html") ;;
  *) rm -f "$SHELL_HTML" ;;
esac
echo "Staged the Capacitor web root from $CLIENT_DIR (shell: $SHELL_HTML) -> dist/web/index.html"
