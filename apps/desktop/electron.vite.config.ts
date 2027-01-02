import tailwind from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import { resolve } from "node:path";

export default defineConfig(({ command }) => ({
  main: {},
  renderer: {
    plugins: [react(), tailwind()],
    resolve: {
      alias: {
        "@": resolve(__dirname, "../../packages/workspace/src"),
        "@platform": resolve(__dirname, "src/renderer/src"),
      },
      dedupe: ["react", "react-dom"],
    },
    define: {
      __DAYWEAVE_DESKTOP_ORIGIN__: JSON.stringify(command === "serve" ? "http://127.0.0.1:5173" : "dayweave://app"),
    },
    server: { host: "127.0.0.1", port: 5173, strictPort: true },
  },
}));
