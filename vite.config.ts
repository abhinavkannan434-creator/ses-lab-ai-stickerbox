import { defineConfig } from "vite";

export default defineConfig({
  root: "src/client",
  server: {
    host: "127.0.0.1",
    proxy: {
      "/api": "http://127.0.0.1:4174",
    },
  },
  build: {
    outDir: "../../dist",
    emptyOutDir: true,
  },
});
