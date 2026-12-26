export const BRANCHES = ["Hocquart", "Gral Flores", "Propios", "Ruta", "Maldonado", "Cooper"]
export const SECTORS = ["Pedidos", "Envíos Montevideo", "Encomiendas", "Salon", "Mercado Libre"]
export const ORDER_STATUSES = ["Recibido", "En preparación", "En viaje", "Entregado"]

export function sampleState() {
  const rows = [
    ["10021", "Taladro percutor 13 mm", [12, 30, 50, 18, 24, 9]],
    ["10034", "Amoladora angular 115 mm", [8, 16, 21, 7, 12, 5]],
    ["20418", "Juego de llaves combinadas", [4, 10, 14, 8, 6, 11]],
    ["31807", "Reflector LED 50 W", [20, 35, 42, 16, 28, 13]]
  ]
  return {
    demo: true,
    products: rows.map(([code, description, quantities]) => ({
      code, description, stock: Object.fromEntries(BRANCHES.map((b, i) => [b, quantities[i]]))
    })),
    orders: [],
    counter: 0
  }
}

function csvRows(text) {
  const rows = []
  let row = [], field = "", quoted = false
  const clean = text.replace(/^\uFEFF/, "")
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]
    if (c === '"' && quoted && clean[i + 1] === '"') { field += '"'; i++ }
    else if (c === '"') quoted = !quoted
    else if (c === "," && !quoted) { row.push(field.trim()); field = "" }
    else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && clean[i + 1] === "\n") i++
      row.push(field.trim()); if (row.some(Boolean)) rows.push(row)
      row = []; field = ""
    } else field += c
  }
  if (quoted) throw new Error("El CSV tiene comillas sin cerrar.")
  row.push(field.trim()); if (row.some(Boolean)) rows.push(row)
  return rows
}

export function parseInventory(text) {
  if (typeof text !== "string") throw new Error("Archivo inválido.")
  const [header, ...rows] = csvRows(text)
  const normalize = s => s.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const columns = (header || []).map(normalize)
  const find = aliases => columns.findIndex(c => aliases.some(a => normalize(a) === c))
  const indexes = [
    find(["SKU", "Cod.", "Código"]),
    find(["DESCRIPCION", "Articulo", "Artículo"]),
    ...BRANCHES.map(b => find([b, `Stock ${b}`]))
  ]
  const photoIndex = find(["Foto URL", "URL Foto", "Imagen URL", "URL Imagen", "Imagen", "Foto", "image_url"])
  if (indexes.some(i => i < 0) || !rows.length) throw new Error("El CSV debe incluir código, descripción y stock de las seis sucursales. Se admite el formato UruDB.")
  const seen = new Set()
  return rows.map(row => {
    const code = row[indexes[0]], description = row[indexes[1]]
    if (!code || !description || seen.has(code.toLowerCase())) throw new Error("Cada artículo necesita un código único y una descripción.")
    seen.add(code.toLowerCase())
    const stock = Object.fromEntries(BRANCHES.map((branch, i) => {
      const raw = row[indexes[i + 2]]
      if (raw === undefined || raw === "") return [branch, null]
      const quantity = Number(raw)
      if (!/^-?\d+$/.test(raw) || !Number.isSafeInteger(quantity)) throw new Error(`Stock inválido para ${code} en ${branch}.`)
      return [branch, quantity]
    }))
    const rawPhoto = photoIndex >= 0 ? row[photoIndex]?.trim() : ""
    let photoUrl
    if (rawPhoto) {
      try {
        const url = new URL(rawPhoto)
        if (url.protocol === "https:" || url.protocol === "http:") photoUrl = url.href
      } catch { /* Una celda sin enlace válido se trata como foto ausente. */ }
    }
    return { code, description, stock, ...(photoUrl ? { photoUrl } : {}) }
  })
}

export function updateState(state, action, payload = {}) {
  if (action === "import") {
    state.products = parseInventory(payload.csv)
    state.demo = false
    return state
  }
  if (action === "order") {
    const { code, source, destination, quantity, sector, createdBy } = payload
    if (!SECTORS.includes(sector)) throw new Error("Seleccioná el sector al que se enviará la mercadería.")
    if (!BRANCHES.includes(source) || !BRANCHES.includes(destination) || source === destination)
      throw new Error("Elegí dos sucursales distintas.")
    const product = state.products.find(p => p.code === code)
    if (!product || !Number.isSafeInteger(product.stock[source]) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > product.stock[source])
      throw new Error("La cantidad supera el stock disponible o el código es inválido.")
    state.counter++
    state.orders.unshift({
      id: `PED-${String(state.counter).padStart(6, "0")}`,
      code, description: product.description, source, destination, quantity, sector,
      ...(typeof createdBy === "string" && createdBy.trim() ? { createdBy: createdBy.trim().slice(0, 100) } : {}),
      status: ORDER_STATUSES[0],
      statusHistory: [{ status: ORDER_STATUSES[0], at: new Date().toISOString() }],
      createdAt: new Date().toISOString()
    })
    return state
  }
  if (action === "receive") {
    const { id, name } = payload
    const receiver = typeof name === "string" ? name.trim() : ""
    if (!receiver || receiver.length > 100) throw new Error("Ingresá el nombre del recepcionista.")
    const order = state.orders.find(o => o.id === id)
    if (!order) throw new Error("No se encontró el pedido.")
    if (order.receivedBy) throw new Error("La recepción ya fue confirmada.")
    order.receivedBy = receiver
    order.receivedAt = new Date().toISOString()
    return state
  }
  if (action === "status") {
    const { id, status } = payload
    if (!ORDER_STATUSES.includes(status)) throw new Error("Estado de pedido inválido.")
    const order = state.orders.find(o => o.id === id)
    if (!order) throw new Error("No se encontró el pedido.")
    const previous = order.status || ORDER_STATUSES[0]
    if (previous !== status) {
      order.statusHistory = [
        ...(order.statusHistory || [{ status: previous, at: order.createdAt }]),
        { status, at: new Date().toISOString() }
      ]
      order.status = status
    }
    return state
  }
  throw new Error("Operación desconocida.")
}
