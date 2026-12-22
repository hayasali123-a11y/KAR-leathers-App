import { defineConfig } from "@lovable.dev/vite-tanstack-config";
import { VitePWA } from "vite-plugin-pwa";
export default defineConfig({
  plugins: [
    VitePWA({ registerType: "autoUpdate", includeAssets: ["favicon.png", "apple-touch-icon.png"] }),
  ],
  server: { entry: "server" },
});
