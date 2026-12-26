import { createHmac, timingSafeEqual } from "node:crypto"
import { createAccount, findAccount, findAccountByUsername, listAccounts } from "./user-store.js"

const COOKIE = "uruimporta_session"
const SESSION_SECONDS = 60 * 60 * 12
function configuration() {
  const development = process.env.NODE_ENV !== "production"
  return { secret: process.env.AUTH_SECRET || (development ? "local-development-only-change-before-deploy" : "") }
}
function equal(a, b) {
  const left = Buffer.from(String(a)), right = Buffer.from(String(b))
  return left.length === right.length && timingSafeEqual(left, right)
}
function sign(value, secret) { return createHmac("sha256", secret).update(value).digest("base64url") }
function cookieValue(header = "") {
  const entry = header.split(";").map(part => part.trim()).find(part => part.startsWith(`${COOKIE}=`))
  return entry ? decodeURIComponent(entry.slice(COOKIE.length + 1)) : ""
}
export async function currentUser(req) {
  const { secret } = configuration()
  if (!secret) return null
  const [value, signature] = cookieValue(req.headers.cookie).split(".")
  if (!value || !signature || !equal(signature, sign(value, secret))) return null
  try {
    const session = JSON.parse(Buffer.from(value, "base64url").toString("utf8"))
    if (session.exp <= Date.now()) return null
    return await findAccountByUsername(session.username)
  } catch { return null }
}
function setCookie(res, value, maxAge) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : ""
  res.setHeader("Set-Cookie", `${COOKIE}=${encodeURIComponent(value)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`)
}
export async function handleAuth(req, res, body = {}) {
  const { secret } = configuration()
  if (!secret) { res.statusCode = 503; return { error: "Configurá AUTH_SECRET para habilitar el acceso." } }
  if (req.method === "GET") {
    try { return { user: await currentUser(req), accounts: await listAccounts() } }
    catch { res.statusCode = 503; return { error: "No se pudo cargar la lista de usuarios." } }
  }
  if (req.method !== "POST") { res.statusCode = 405; return { error: "Método no permitido." } }
  if (body.action === "logout") { setCookie(res, "", 0); return { user: null } }
  try {
    if (body.action === "login") {
      const user = await findAccount(body.username || "", body.password || "")
      if (!user) { res.statusCode = 401; return { error: "Elegí tu nombre e ingresá tu contraseña." } }
      const value = Buffer.from(JSON.stringify({ username: user.username, exp: Date.now() + SESSION_SECONDS * 1000 })).toString("base64url")
      setCookie(res, `${value}.${sign(value, secret)}`, SESSION_SECONDS)
      return { user }
    }
    if (body.action === "create-user") {
      const user = await currentUser(req)
      if (!user) { res.statusCode = 401; return { error: "Iniciá sesión para continuar." } }
      if (user.role !== "admin") { res.statusCode = 403; return { error: "Solo administración puede crear usuarios." } }
      const created = await createAccount(body)
      return { user: created, accounts: await listAccounts() }
    }
    res.statusCode = 400
    return { error: "Operación de acceso no válida." }
  } catch (error) {
    res.statusCode = 400
    return { error: error.message || "No se pudo completar la operación." }
  }
}
export async function requireUser(req, res) {
  const user = await currentUser(req)
  if (!user) res.statusCode = 401
  return user
}
