import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto"
import pg from "pg"
import { BRANCHES } from "../src/model.js"

const file = resolve(".data", "usuarios.json")
const development = process.env.NODE_ENV !== "production"
function configuredUsers() {
  let rows = []
  try { rows = JSON.parse(process.env.LOGIN_USERS || "[]") } catch {}
  if (!Array.isArray(rows)) rows = []
  if (!rows.length && development) rows = [{ username: "admin", password: "admin123", name: "Administrador local", role: "admin" }]
  return rows.filter(row => row && typeof row.username === "string" && typeof row.password === "string" && typeof row.name === "string")
}
function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  return { salt, passwordHash: scryptSync(password, salt, 64).toString("hex") }
}
function seedRows() {
  return configuredUsers().map(row => ({
    username: row.username.trim(), name: row.name.trim(), role: row.role === "admin" ? "admin" : "staff",
    branch: BRANCHES.includes(row.branch) ? row.branch : BRANCHES[0],
    ...hashPassword(row.password)
  }))
}
function safeAccount(account) {
  return { username: account.username, name: account.name, role: account.role || "staff", branch: account.branch || BRANCHES[0] }
}
function equalHash(password, account) {
  const actual = scryptSync(password, account.salt, 64)
  const expected = Buffer.from(account.passwordHash, "hex")
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

async function withDatabase(run) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL })
  try {
    await client.connect()
    await client.query("CREATE TABLE IF NOT EXISTS uruimporta_users (username text PRIMARY KEY, name text NOT NULL, role text NOT NULL, branch text NOT NULL DEFAULT 'Hocquart', salt text NOT NULL, password_hash text NOT NULL)")
    await client.query("ALTER TABLE uruimporta_users ADD COLUMN IF NOT EXISTS branch text NOT NULL DEFAULT 'Hocquart'")
    for (const user of seedRows()) await client.query("INSERT INTO uruimporta_users (username,name,role,branch,salt,password_hash) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (username) DO NOTHING", [user.username,user.name,user.role,user.branch,user.salt,user.passwordHash])
    return await run(client)
  } finally { await client.end().catch(() => undefined) }
}
function withLocal(run) {
  mkdirSync(resolve(".data"), { recursive: true })
  let users
  if (existsSync(file)) users = JSON.parse(readFileSync(file, "utf8"))
  else { users = seedRows(); writeFileSync(file, JSON.stringify(users, null, 2)) }
  const save = () => writeFileSync(file, JSON.stringify(users, null, 2))
  return run({
    list: () => users,
    get: username => users.find(user => user.username === username),
    add: user => { users.push(user); save() }
  })
}
async function access(run) {
  if (process.env.DATABASE_URL) return withDatabase(async client => run({
    list: async () => (await client.query("SELECT username,name,role,branch,salt,password_hash AS \"passwordHash\" FROM uruimporta_users ORDER BY name")).rows,
    get: async username => (await client.query("SELECT username,name,role,branch,salt,password_hash AS \"passwordHash\" FROM uruimporta_users WHERE username=$1", [username])).rows[0],
    add: async user => client.query("INSERT INTO uruimporta_users (username,name,role,branch,salt,password_hash) VALUES ($1,$2,$3,$4,$5,$6)", [user.username,user.name,user.role,user.branch,user.salt,user.passwordHash])
  }))
  return withLocal(async store => run({
    list: async () => store.list(), get: async username => store.get(username), add: async user => store.add(user)
  }))
}

export async function listAccounts() {
  return access(async store => (await store.list()).map(safeAccount))
}
export async function findAccount(username, password) {
  return access(async store => {
    const account = await store.get(username)
    return account && equalHash(password, account) ? safeAccount(account) : null
  })
}
export async function findAccountByUsername(username) {
  return access(async store => {
    const account = await store.get(username)
    return account ? safeAccount(account) : null
  })
}
export async function createAccount({ name, password, branch }) {
  const cleanName = String(name || "").trim().replace(/\s+/g, " ")
  if (cleanName.length < 2 || cleanName.length > 100) throw new Error("El nombre debe tener entre 2 y 100 caracteres.")
  if (typeof password !== "string" || password.length < 8 || password.length > 200) throw new Error("La contraseña debe tener al menos 8 caracteres.")
  if (!BRANCHES.includes(branch)) throw new Error("Seleccioná la sucursal del funcionario.")
  const username = cleanName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "")
  const { salt, passwordHash } = hashPassword(password)
  const account = { username: `${username}.${randomBytes(3).toString("hex")}`, name: cleanName, role: "staff", branch, salt, passwordHash }
  try { await access(async store => store.add(account)) }
  catch (error) {
    if (error.code === "23505") throw new Error("Ya existe una cuenta para ese usuario.")
    throw error
  }
  return safeAccount(account)
}
