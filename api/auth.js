import { handleAuth } from "../server/auth.js"

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store")
  let body = req.body || {}
  if (typeof body === "string") {
    try { body = JSON.parse(body) } catch { body = {} }
  }
  const result = await handleAuth(req, res, body)
  return res.status(res.statusCode || 200).json(result)
}
