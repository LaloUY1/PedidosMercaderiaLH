import test from "node:test"
import assert from "node:assert/strict"
import { BRANCHES, ORDER_STATUSES, sampleState, parseInventory, updateState } from "../src/model.js"

test("el catálogo de ejemplo contiene stock de las seis sucursales", () => {
  const state = sampleState()
  assert.equal(state.demo, true)
  assert.equal(state.products[0].code, "10021")
  assert.deepEqual(Object.keys(state.products[0].stock), BRANCHES)
})
test("registra pedidos con sucursales distintas y cantidad disponible", () => {
  const state = sampleState()
  updateState(state, "order", { code: "10021", source: "Gral Flores", destination: "Hocquart", quantity: 3, sector: "Pedidos" })
  assert.equal(state.orders[0].id, "PED-000001")
  assert.equal(state.orders[0].quantity, 3)
  assert.equal(state.orders[0].sector, "Pedidos")
  assert.equal(state.orders[0].status, "Recibido")
  assert.throws(() => updateState(state, "order", { code: "10021", source: "Ruta", destination: "Hocquart", quantity: 1 }))
  assert.throws(() => updateState(state, "order", { code: "10021", source: "Ruta", destination: "Ruta", quantity: 1, sector: "Pedidos" }))
  assert.throws(() => updateState(state, "order", { code: "10021", source: "Cooper", destination: "Hocquart", quantity: 10, sector: "Pedidos" }))
})
test("actualiza el seguimiento y conserva el historial", () => {
  const state = sampleState()
  updateState(state, "order", { code: "10021", source: "Ruta", destination: "Hocquart", quantity: 1, sector: "Pedidos" })
  const id = state.orders[0].id
  for (const status of ORDER_STATUSES.slice(1)) updateState(state, "status", { id, status })
  assert.equal(state.orders[0].status, "Entregado")
  assert.deepEqual(state.orders[0].statusHistory.map(h => h.status), ORDER_STATUSES)
  assert.throws(() => updateState(state, "status", { id, status: "Cancelado" }))
  assert.throws(() => updateState(state, "status", { id: "inexistente", status: "Recibido" }))
})
test("registra quién confirma la recepción", () => {
  const state = sampleState()
  updateState(state, "order", { code: "10021", source: "Ruta", destination: "Hocquart", quantity: 1, sector: "Pedidos" })
  const id = state.orders[0].id
  assert.throws(() => updateState(state, "receive", { id, name: " " }))
  updateState(state, "receive", { id, name: "Ana Pérez" })
  assert.equal(state.orders[0].receivedBy, "Ana Pérez")
  assert.ok(state.orders[0].receivedAt)
  assert.throws(() => updateState(state, "receive", { id, name: "Otra persona" }))
})
test("importa CSV con descripciones entre comillas", () => {
  const csv = 'SKU,DESCRIPCION,Hocquart,Gral Flores,Propios,Ruta,Maldonado,Cooper\n001,"Tornillo, acero",1,2,3,4,5,6'
  const products = parseInventory(csv)
  assert.equal(products[0].code, "001")
  assert.equal(products[0].description, "Tornillo, acero")
  assert.equal(products[0].stock.Cooper, 6)
  const state = sampleState()
  updateState(state, "import", { csv })
  assert.equal(state.demo, false)
  assert.equal(state.products.length, 1)
  assert.throws(() => parseInventory(csv + '\n001,Repetido,0,0,0,0,0,0'))
  assert.throws(() => parseInventory(csv.replace(",6", ",abc")))
})
test("admite las columnas de UruDB, negativos y celdas vacías", () => {
  const csv = "Articulo,Cod.,Cod. Barra,Cant. Caja,Stock Hocquart,Stock Gral Flores,Stock Propios,Stock Ruta,Stock Cooper,Stock Maldonado\nCandado,1,,72,-2,6,1,1,,"
  const [product] = parseInventory(csv)
  assert.equal(product.code, "1")
  assert.equal(product.description, "Candado")
  assert.equal(product.stock.Hocquart, -2)
  assert.equal(product.stock.Cooper, null)
  assert.equal(product.stock.Maldonado, null)
  assert.throws(() => updateState({ products: [product], orders: [], counter: 0 }, "order",
    { code: "1", source: "Cooper", destination: "Hocquart", quantity: 1, sector: "Pedidos" }))
})
test("importa enlaces de fotos opcionales", () => {
  const csv = "SKU,DESCRIPCION,Hocquart,Gral Flores,Propios,Ruta,Maldonado,Cooper,Foto URL\n1,Candado,1,2,3,4,5,6,https://example.com/candado.jpg"
  assert.equal(parseInventory(csv)[0].photoUrl, "https://example.com/candado.jpg")
  assert.equal(parseInventory(csv.replace("https://example.com/candado.jpg", "sin enlace"))[0].photoUrl, undefined)
})
