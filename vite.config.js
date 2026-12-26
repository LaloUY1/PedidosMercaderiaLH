import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import { localApi } from "./server/local.js"

export default defineConfig({
  plugins: [
    react(),
    {
      name: "uruimporta-local-api",
      configureServer(server) { server.middlewares.use(localApi()) },
      configurePreviewServer(server) { server.middlewares.use(localApi()) }
    }
  ]
})
