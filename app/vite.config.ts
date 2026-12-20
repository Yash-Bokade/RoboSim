import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  worker: { format: "es" },
  plugins: [react(), tailwindcss()],
  server: {
    fs: {
      allow: [".", "../assets", "../examples"],
      deny: ["**/.env*", "**/*.{crt,pem,key,sqlite,db,sqlite-*,db-*}", "**/data/**", "**/.git/**"],
    },
    proxy: { "/api": "http://127.0.0.1:3030" },
  },
  build: { target: "es2022" },
});
