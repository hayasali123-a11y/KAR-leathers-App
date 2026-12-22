import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Android packaging for the shop app.
 *
 * The web build runs through TanStack Start on nitro, which emits a server
 * build: dist/client/ (browser assets) plus dist/server/ (the SSR bundle),
 * with the SPA shell at dist/client/_shell.html. Capacitor wraps a plain web
 * root that must contain an index.html, so scripts/stage-capacitor-web.sh
 * copies the client output into dist/web and presents the shell as index.html.
 * Nothing about the running app changes — the APK is the same code the browser
 * gets, so the Supabase login, offline IndexedDB queue and printing all keep
 * working inside it.
 */
const config: CapacitorConfig = {
  appId: "app.cdschisty.counter",
  appName: "CDS CHISTY",
  webDir: "dist/web",
  android: {
    // The app is offline-first with its own sync queue, so it must never be
    // served from a stale cache after an update.
    allowMixedContent: false,
  },
  server: {
    androidScheme: "https",
  },
};

export default config;
