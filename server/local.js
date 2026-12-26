import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs"
import { resolve } from "node:path"
import { sampleState, updateState } from "../src/model.js"

const directory = resolve(".data")
const file = resolve(directory, "pedidos.json")
function read() {
  if (!existsSync(file)) return sampleState()
  return JSON.parse(readFileSync(file, "utf8"))
}
function save(state) {
  mkdirSync(directory, { recursive: true })
  writeFileSync(file, JSON.stringify(state, null, 2))
}

export function localApi() {
  return async (req, res, next) => {
    if (req.url?.split("?")[0] !== "/api/app") return next()
    res.setHeader("Content-Type", "application/json; charset=utf-8")
    res.setHeader("Cache-Control", "no-store")
    try {
      if (req.method === "GET") return res.end(JSON.stringify(read()))
      if (req.method !== "POST") { res.statusCode = 405; return res.end(JSON.stringify({ error: "Método no permitido." })) }
      let body = ""
      for await (const chunk of req) {
        body += chunk
        if (body.length > 5_000_000) throw new Error("El archivo es demasiado grande.")
      }
      const { action, payload } = JSON.parse(body)
      const state = updateState(read(), action, payload)
      save(state)
      res.end(JSON.stringify(state))
    } catch (error) {
      res.statusCode = 400
      res.end(JSON.stringify({ error: error.message || "No se pudo completar la operación." }))
    }
  }
}
