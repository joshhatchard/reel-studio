import path from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // `npm run dev` forwards /api to serve.py (run it alongside on 8766, or set API_PORT).
  server: {
    proxy: { "/api": `http://127.0.0.1:${process.env.API_PORT ?? "8766"}` },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
})
