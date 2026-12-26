import { defineConfig, loadEnv } from "vite"
import react from "@vitejs/plugin-react"
import { localApi } from "./server/local.js"

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "")
  for (const key of ["AUTH_SECRET", "LOGIN_USERS"]) {
    if (env[key] && !process.env[key]) process.env[key] = env[key]
  }
  return {
  plugins: [
    react(),
    {
      name: "uruimporta-local-api",
      configureServer(server) { server.middlewares.use(localApi()) },
      configurePreviewServer(server) { server.middlewares.use(localApi()) }
    }
  ]
  }
})
