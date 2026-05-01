import { defineConfig } from "vite";

export default defineConfig({
  cacheDir: "/tmp/sandgrid-vite",
  server: {
    port: 5173,
  },
});
