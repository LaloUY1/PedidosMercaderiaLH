import pg from "pg"
import { sampleState, updateState } from "../src/model.js"
import { requireUser } from "../server/auth.js"

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store")
  if (!["GET", "POST"].includes(req.method)) return res.status(405).json({ error: "Método no permitido." })
  const user = await requireUser(req, res)
  if (!user) return res.status(401).json({ error: "Iniciá sesión para continuar." })
  if (!process.env.DATABASE_URL) return res.status(503).json({ error: "Falta configurar la base compartida." })
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  try {
    await client.connect()
    await client.query("CREATE TABLE IF NOT EXISTS uruimporta_pedidos (id integer PRIMARY KEY, version bigint NOT NULL, data jsonb NOT NULL)")
    await client.query("INSERT INTO uruimporta_pedidos (id, version, data) VALUES (1, 0, $1::jsonb) ON CONFLICT (id) DO NOTHING", [JSON.stringify(sampleState())])
    for (let attempt = 0; attempt < 8; attempt++) {
      const { rows: [row] } = await client.query("SELECT version, data FROM uruimporta_pedidos WHERE id = 1")
      if (req.method === "GET") return res.status(200).json(row.data)
      let state
      try {
        if (req.body?.action === "order") {
          req.body.payload.createdBy = user.name
          req.body.payload.destination = user.branch
        }
        state = updateState(row.data, req.body?.action, req.body?.payload)
      } catch (error) {
        return res.status(400).json({ error: error.message })
      }
      const result = await client.query("UPDATE uruimporta_pedidos SET data = $1::jsonb, version = version + 1 WHERE id = 1 AND version = $2 RETURNING id", [JSON.stringify(state), row.version])
      if (result.rowCount) return res.status(200).json(state)
    }
    return res.status(409).json({ error: "Hubo cambios simultáneos. Volvé a intentar." })
  } catch (error) {
    console.error(error)
    return res.status(400).json({ error: "No se pudo completar la operación. Revisá los datos e intentá nuevamente." })
  } finally {
    await client.end().catch(() => undefined)
  }
}
