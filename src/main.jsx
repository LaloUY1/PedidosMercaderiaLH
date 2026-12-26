import React, { useEffect, useMemo, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import {
  ArrowDownToLine, ArrowRight, Barcode, Boxes, Building2, Check, ChevronDown,
  ClipboardList, FileUp, Layers3, Package, PackageCheck, Search, Store, X,
  Inbox, PackageOpen, Truck, CheckCircle2, Warehouse, LayoutDashboard, Users, LogOut, LockKeyhole, UserPlus
} from "lucide-react"
import { BRANCHES, SECTORS, ORDER_STATUSES } from "./model.js"
import "./style.css"

const formatDate = new Intl.DateTimeFormat("es-UY", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Montevideo"
})
const normalize = value => value.trim().toLowerCase()
const STATUS_ICONS = {
  "Recibido": Inbox,
  "En preparación": PackageOpen,
  "En viaje": Truck,
  "Entregado": CheckCircle2
}
const template = "SKU,DESCRIPCION,Hocquart,Gral Flores,Propios,Ruta,Maldonado,Cooper,Foto URL\n10021,Taladro percutor 13 mm,12,30,50,18,24,9,\n"

async function request(action, payload) {
  const response = await fetch("/api/app", action ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, payload })
  } : { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "No se pudo completar la operación.")
  return data
}
async function authRequest(action, payload) {
  const response = await fetch("/api/auth", action ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...payload })
  } : { cache: "no-store" })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || "No se pudo validar el acceso.")
  return data
}
function downloadTemplate() {
  const url = URL.createObjectURL(new Blob(["\uFEFF", template], { type: "text/csv;charset=utf-8" }))
  const link = document.createElement("a")
  link.href = url; link.download = "plantilla-inventario.csv"; link.click()
  URL.revokeObjectURL(url)
}
function ProductPhoto({ product }) {
  const [failed, setFailed] = useState(false)
  useEffect(() => { setFailed(false) }, [product?.photoUrl])
  return <div className="product-photo">
    {product?.photoUrl && !failed
      ? <img src={product.photoUrl} alt={product.description} onError={() => setFailed(true)} />
      : <Package size={25} />}
  </div>
}

const menu = [
  { id: "consulta", label: "Consultar mercadería", icon: Search },
  { id: "pedidos", label: "Pedidos", icon: ClipboardList },
  { id: "deposito", label: "Depósito", icon: Warehouse },
  { id: "inventario", label: "Inventario", icon: Boxes },
  { id: "admin", label: "Administración", icon: LayoutDashboard }
]
function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loginName, setLoginName] = useState("")
  const [loginPassword, setLoginPassword] = useState("")
  const [accounts, setAccounts] = useState([])
  const [newUserName, setNewUserName] = useState("")
  const [newUserPassword, setNewUserPassword] = useState("")
  const [newUserBranch, setNewUserBranch] = useState(BRANCHES[0])
  const [userNotice, setUserNotice] = useState("")
  const [loginError, setLoginError] = useState("")
  const [loginBusy, setLoginBusy] = useState(false)
  const [state, setState] = useState(null)
  const [page, setPage] = useState("consulta")
  const [destination, setDestination] = useState("Hocquart")
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get("codigo") || "")
  const [source, setSource] = useState("")
  const [quantity, setQuantity] = useState(1)
  const [sector, setSector] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState("")
  const [limit, setLimit] = useState(100)
  const [expandedOrder, setExpandedOrder] = useState("")
  const [warehouse, setWarehouse] = useState("Hocquart")
  const [showDelivered, setShowDelivered] = useState(false)
  const [receiverName, setReceiverName] = useState("")
  const input = useRef(null)
  const file = useRef(null)
  useEffect(() => {
    authRequest().then(({ user: signedIn, accounts: available }) => {
      setUser(signedIn)
      setAccounts(available || [])
      if (signedIn?.branch) setDestination(signedIn.branch)
      if (signedIn) request().then(setState).catch(() => setNotice("No se pudo cargar el inventario. Intentá recargar la página."))
    }).catch(error => setLoginError(error.message)).finally(() => setAuthLoading(false))
  }, [])
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(""), 6500)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => { if (page === "consulta") input.current?.focus() }, [page])
  async function signIn(event) {
    event.preventDefault(); setLoginBusy(true); setLoginError("")
    try {
      const result = await authRequest("login", { username: loginName, password: loginPassword })
      setUser(result.user); setDestination(result.user.branch || BRANCHES[0]); setLoginPassword(""); setState(await request())
    } catch (error) { setLoginError(error.message) } finally { setLoginBusy(false) }
  }
  async function signOut() {
    try { await authRequest("logout", {}) } finally { setUser(null); setState(null); setPage("consulta") }
  }
  async function addUser(event) {
    event.preventDefault(); setUserNotice(""); setLoginBusy(true)
    try {
      const result = await authRequest("create-user", { name: newUserName, password: newUserPassword, branch: newUserBranch })
      setAccounts(result.accounts || accounts); setNewUserName(""); setNewUserPassword(""); setNewUserBranch(BRANCHES[0])
      setUserNotice(`Usuario creado para ${result.user.name}.`)
    } catch (error) { setUserNotice(error.message) } finally { setLoginBusy(false) }
  }
  const product = useMemo(() => state?.products.find(p => normalize(p.code) === normalize(code)), [state, code])
  const alternatives = BRANCHES.filter(b => b !== destination)
  const total = product ? alternatives.reduce((sum, b) => sum + Math.max(0, product.stock[b] ?? 0), 0) : 0
  const validQuantity = !!product && !!source && SECTORS.includes(sector) && Number.isSafeInteger(product.stock[source]) && Number.isSafeInteger(quantity) && quantity > 0 && quantity <= product.stock[source]
  const visibleMenu = user?.role === "admin" ? menu : menu.filter(item => item.id !== "admin")
  const activeMenu = visibleMenu.find(m => m.id === page) || visibleMenu[0]
  function changeCode(value) { setCode(value); setSource(""); setQuantity(1) }
  function changeDestination(value) { setDestination(value); setSource(""); setQuantity(1) }
  async function createOrder() {
    if (!validQuantity) return
    setBusy(true)
    try {
      const updated = await request("order", { code: product.code, source, destination, quantity, sector })
      setState(updated)
      setNotice(`Pedido ${updated.orders[0].id} registrado para ${source}.`)
      changeCode(""); setSector(""); input.current?.focus()
    } catch (e) { setNotice(e.message) } finally { setBusy(false) }
  }
  async function importFile(selected) {
    if (!selected) return
    setBusy(true)
    try {
      const updated = await request("import", { csv: await selected.text() })
      setState(updated); setNotice("Inventario actualizado correctamente.")
    } catch (e) { setNotice(e.message) }
    finally { setBusy(false); if (file.current) file.current.value = "" }
  }
  async function changeStatus(id, status) {
    setBusy(true)
    try {
      setState(await request("status", { id, status }))
      setNotice("Estado del pedido actualizado.")
    } catch (e) { setNotice(e.message) } finally { setBusy(false) }
  }
  async function confirmReceipt(id) {
    if (!receiverName.trim()) return
    setBusy(true)
    try {
      setState(await request("receive", { id, name: receiverName }))
      setNotice("Recepción confirmada.")
    } catch (e) { setNotice(e.message) } finally { setBusy(false) }
  }
  async function refreshOrders() {
    setBusy(true)
    try { setState(await request()) }
    catch (e) { setNotice(e.message) } finally { setBusy(false) }
  }
  if (authLoading) return <div className="login-page"><div className="login-card"><div className="brand-mark"><Layers3 size={25} /></div><p className="loading">Verificando acceso…</p></div></div>
  if (!user) return <div className="login-page"><form className="login-card" onSubmit={signIn}>
    <div className="login-brand"><div className="brand-mark"><Layers3 size={25} strokeWidth={2.4} /></div><div><strong>Uruimporta</strong><span>Gestión interna</span></div></div>
    <div className="login-heading"><div className="login-lock"><LockKeyhole size={20} /></div><h1>Iniciar sesión</h1><p>Elegí tu nombre e ingresá tu contraseña para continuar.</p></div>
    <label htmlFor="login-user">Tu nombre</label><select id="login-user" value={loginName} onChange={event => setLoginName(event.target.value)} required autoFocus>
      <option value="">Seleccioná tu nombre</option>{accounts.map(account => <option key={account.username} value={account.username}>{account.name}</option>)}
    </select>
    <label htmlFor="login-password">Contraseña</label><input id="login-password" type="password" autoComplete="current-password" value={loginPassword} onChange={event => setLoginPassword(event.target.value)} required />
    {loginError && <p className="login-error" role="alert">{loginError}</p>}
    <button className="primary login-submit" disabled={loginBusy}>{loginBusy ? "Ingresando…" : "Ingresar"}<ArrowRight size={17} /></button>
  </form></div>
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Layers3 size={25} strokeWidth={2.4} /></div>
        <div><strong>Uruimporta</strong><span>Gestión interna</span></div></div>
      <div className="side-label">ESPACIO DE TRABAJO</div>
      <nav aria-label="Navegación principal">
        {visibleMenu.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? "nav-link selected" : "nav-link"}
          onClick={() => { setPage(id); setFilter("") }}><Icon size={19} /><span>{label}</span></button>)}
      </nav>
      <div className="side-footer"><div className="footer-icon"><Building2 size={19} /></div><div><b>Uruimporta</b><span>Logística entre sucursales</span></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="crumb"><Building2 size={17} /><span>Operaciones</span><span className="slash">/</span><b>{activeMenu.label}</b></div>
        <div className="topbar-user"><span>{user.name}</span><button className="secondary logout-button" onClick={signOut}><LogOut size={15} />Salir</button>{state?.demo && <span className="demo-badge"><span />Datos de ejemplo</span>}</div></header>
      <main>
        {page === "consulta" && <>
          <div className="page-heading"><div className="eyebrow"><span />PEDIDOS ENTRE SUCURSALES</div>
            <h1>Consultar mercadería</h1><p>Ingresá un código para ver el artículo y su stock en cada sucursal.</p></div>
          <section className="search-panel">
            <div className="section-heading"><div className="step">01</div><div><h2>Buscar artículo</h2><p>Escribí o escaneá el código del producto.</p></div></div>
            <label className="input-label" htmlFor="code">Código del artículo</label>
            <div className="search-input"><Barcode size={22} /><input ref={input} id="code" autoComplete="off"
              placeholder="Ingresá el código del artículo" value={code} onChange={e => changeCode(e.target.value)} />
              {code && <button className="clear" aria-label="Borrar código" onClick={() => { changeCode(""); input.current?.focus() }}><X size={17} /></button>}
            </div>
            <div className="search-hint">{state?.demo ? <>Probá con el código <button onClick={() => { changeCode("10021"); input.current?.focus() }}>10021 <ArrowRight size={13} /></button></> : "La búsqueda se actualiza al ingresar el código."}</div>
          </section>
          <section className="product-panel" aria-live="polite">
            <ProductPhoto product={product} />
            <div className="product-info"><div className="mini-label">ARTÍCULO</div>
              <h2>{product?.description || (code.trim() && state ? "Código no encontrado" : "Esperando código")}</h2>
              <p>{product ? `Código ${product.code}` : code.trim() && state ? "Revisá el código o actualizá el inventario." : "La descripción aparecerá aquí al encontrar el producto."}</p></div>
            {product && <span className="found"><Check size={14} />Encontrado</span>}
          </section>
          <section className="stock-section">
            <div className="stock-heading"><div><div className="eyebrow small"><span />DISPONIBILIDAD</div><h2>Stock por sucursal</h2>
              <p>Seleccioná la sucursal a la que querés pedirle mercadería.</p></div>
              <div className="destination"><label htmlFor="destination">Tu sucursal</label><div className="select-wrap"><Store size={16} />
                <select id="destination" value={user.branch || destination} disabled>{BRANCHES.map(b => <option key={b}>{b}</option>)}</select><ChevronDown size={15} /></div></div>
            </div>
            <div className="stock-grid">{alternatives.map((branch, index) => <button key={branch}
              className={source === branch ? "stock-card chosen" : "stock-card"} disabled={!product || !Number.isSafeInteger(product.stock[branch]) || product.stock[branch] < 1}
              onClick={() => { setSource(branch); setQuantity(1) }} aria-pressed={source === branch}>
              <div className="stock-top"><span className={`store-icon tone-${index}`}><Store size={19} /></span>
                {source === branch && <span className="selected-check"><Check size={13} /></span>}</div>
              <strong>{branch}</strong><div className="stock-count"><b>{product?.stock[branch] ?? "—"}</b><span>unidades</span></div>
              <div className="card-bottom">{source === branch ? "Seleccionada" : product ? product.stock[branch] == null ? "Sin dato" : product.stock[branch] > 0 ? "Disponible" : "Sin stock" : "Sin consultar"}<ArrowRight size={14} /></div>
            </button>)}</div>
            {product && <p className="total-note">{total} unidades disponibles en las otras sucursales · {product.stock[destination] ?? "Sin dato"} en {destination}</p>}
          </section>
          <section className="order-panel"><div className="order-icon"><ClipboardList size={21} /></div>
            <div className="order-text"><h2>Preparar pedido</h2><p>{source ? `${source} → ${destination}` : "Elegí una sucursal con stock para continuar."}</p></div>
            <div className="order-controls"><div className="sector-control"><label htmlFor="sector">Sector de entrega</label>
              <select id="sector" value={sector} onChange={e => setSector(e.target.value)} required>
                <option value="">Seleccionar sector</option>{SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
              </select></div><label htmlFor="quantity">Cantidad</label><input id="quantity" type="number" min="1" max={source && product ? product.stock[source] : 1}
              value={quantity} disabled={!source} onChange={e => setQuantity(Number(e.target.value))} />
              <button className="primary" disabled={!validQuantity || busy} onClick={createOrder}>{busy ? "Guardando…" : "Registrar pedido"}<ArrowRight size={17} /></button></div>
          </section>
        </>}
        {page === "pedidos" && <>
          <div className="page-heading"><div className="eyebrow"><span />SEGUIMIENTO</div><h1>Pedidos</h1><p>Consultá los pedidos registrados entre sucursales.</p></div>
          <div className="tracking-toolbar"><button className="secondary" onClick={refreshOrders} disabled={busy}>Actualizar pedidos</button></div>
          <section className="list-panel">{state?.orders.length ? state.orders.map(order => {
            const status = order.status || ORDER_STATUSES[0]
            const StatusIcon = STATUS_ICONS[status] || Inbox
            const expanded = expandedOrder === order.id
            return <article className="tracking-order" key={order.id}>
              <div className="list-row"><div className="product-icon"><PackageCheck size={21} /></div><div className="row-content"><b>{order.id} · {order.description}</b>
                <p>{order.source} → {order.destination} · {order.quantity} unidades</p><p>Solicitado por: <b>{order.createdBy || "Sin registro"}</b> · Sector: {order.sector || "Sin especificar"}</p>
                <p><b>Recibido por:</b> {order.receivedBy || "Pendiente de confirmar"}</p><small>{formatDate.format(new Date(order.createdAt))} · Código {order.code}</small></div>
                <span className={`status-badge status-${ORDER_STATUSES.indexOf(status)}`}><StatusIcon size={16} />{status}</span></div>
              <div className="tracking-actions"><button className="secondary" aria-expanded={expanded} onClick={() => setExpandedOrder(expanded ? "" : order.id)}>
                {expanded ? "Ocultar seguimiento" : "Ver seguimiento"} <ArrowRight size={15} /></button></div>
              {expanded && <div className="tracking-detail">
                <div className="timeline">{ORDER_STATUSES.map((step, index) => {
                  const StepIcon = STATUS_ICONS[step]
                  const reached = index <= ORDER_STATUSES.indexOf(status)
                  const entry = [...(order.statusHistory || [])].reverse().find(h => h.status === step)
                  const at = entry?.at || (step === "Recibido" ? order.createdAt : null)
                  return <div className={reached ? "timeline-step reached" : "timeline-step"} key={step}>
                    <span className="timeline-dot"><StepIcon size={19} /></span>
                    <b>{step}</b>{at && <small>{formatDate.format(new Date(at))}</small>}
                  </div>
                })}</div>
              </div>}
            </article>
          }) : <div className="empty"><ClipboardList size={30} /><h2>Aún no hay pedidos</h2><p>Los pedidos que registres aparecerán aquí.</p>
            <button className="primary" onClick={() => setPage("consulta")}>Consultar mercadería <ArrowRight size={16} /></button></div>}</section>
        </>}
        {page === "deposito" && <>
          <div className="page-heading"><div className="eyebrow"><span />OPERACIONES DE DEPÓSITO</div>
            <h1>Preparación de pedidos</h1><p>Consultá los pedidos que debe despachar tu depósito y actualizá su avance.</p></div>
          <section className="search-panel warehouse-tools">
            <div className="destination"><label htmlFor="warehouse">Sucursal de depósito</label><div className="select-wrap"><Warehouse size={16} />
              <select id="warehouse" value={warehouse} onChange={e => setWarehouse(e.target.value)}>{BRANCHES.map(b => <option key={b}>{b}</option>)}</select><ChevronDown size={15} /></div></div>
            <label className="warehouse-toggle"><input type="checkbox" checked={showDelivered} onChange={e => setShowDelivered(e.target.checked)} />Mostrar entregados</label>
            <button className="secondary" onClick={refreshOrders} disabled={busy}>Actualizar pedidos</button>
            <div className="receiver-field"><label htmlFor="receiver">Nombre del recepcionista</label>
              <input id="receiver" value={receiverName} maxLength={100} placeholder="Ingresá tu nombre" onChange={e => setReceiverName(e.target.value)} /></div>
          </section>
          <section className="list-panel warehouse-list">
            {(() => {
              const orders = (state?.orders || []).filter(o => o.source === warehouse && (showDelivered || o.status !== "Entregado"))
              return orders.length ? orders.map(order => {
                const status = order.status || ORDER_STATUSES[0]
                const index = ORDER_STATUSES.indexOf(status)
                const StatusIcon = STATUS_ICONS[status] || Inbox
                const next = ORDER_STATUSES[index + 1]
                const nextLabel = { "En preparación": "Iniciar preparación", "En viaje": "Marcar en viaje", "Entregado": "Marcar entregado" }[next]
                return <article className="tracking-order" key={order.id}>
                  <div className="list-row"><div className="product-icon"><PackageOpen size={21} /></div>
                    <div className="row-content"><b>{order.id} · {order.description}</b>
                      <p>Destino: {order.destination} · Sector: {order.sector || "Sin especificar"}</p>
                      <p>Solicitado por: <b>{order.createdBy || "Sin registro"}</b></p>
                      <p><b>Recibido por:</b> {order.receivedBy || "Pendiente de confirmar"}</p>
                      {order.receivedAt && <small>Recepción confirmada {formatDate.format(new Date(order.receivedAt))}</small>}
                      <small>Código {order.code} · {order.quantity} unidades · {formatDate.format(new Date(order.createdAt))}</small></div>
                    <span className={`status-badge status-${index}`}><StatusIcon size={16} />{status}</span>
                  </div>
                  <div className="tracking-actions">{!order.receivedBy && status === "Recibido"
                    ? <button className="primary" disabled={busy || !receiverName.trim()} onClick={() => confirmReceipt(order.id)}>Confirmar recepción <Check size={16} /></button>
                    : next && <button className="primary" disabled={busy} onClick={() => changeStatus(order.id, next)}>
                      {nextLabel} <ArrowRight size={16} /></button>}</div>
                </article>
              }) : <div className="empty"><Warehouse size={30} /><h2>Sin pedidos para este depósito</h2>
                <p>Los pedidos enviados a {warehouse} aparecerán aquí.</p></div>
            })()}
          </section>
        </>}
        {page === "inventario" && <>
          <div className="page-heading"><div className="eyebrow"><span />CATÁLOGO</div><h1>Inventario</h1><p>Consultá los artículos e importá las existencias de las seis sucursales.</p></div>
          <section className="search-panel import-panel"><div className="section-heading"><div className="step"><FileUp size={19} /></div><div><h2>Actualizar inventario</h2><p>Importá el CSV de UruDB o la plantilla. Podés agregar una columna Foto URL con el enlace de cada imagen.</p></div></div>
            <div className="import-actions"><button className="secondary" onClick={downloadTemplate}><ArrowDownToLine size={16} />Descargar plantilla</button>
              <button className="primary" disabled={busy} onClick={() => file.current?.click()}><FileUp size={16} />Importar CSV</button>
              <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={e => importFile(e.target.files?.[0])} /></div></section>
          <section className="list-panel"><div className="table-tools"><h2>Artículos</h2><input placeholder="Buscar código o descripción" value={filter} onChange={e => { setFilter(e.target.value); setLimit(100) }} /></div>
            <div className="table-scroll"><table><thead><tr><th>Artículo</th>{BRANCHES.map(b => <th key={b}>{b}</th>)}</tr></thead>
              <tbody>{state?.products.filter(p => normalize(`${p.code} ${p.description}`).includes(normalize(filter))).slice(0, limit).map(p => <tr key={p.code}>
                <td><b>{p.description}</b><small>{p.code}</small></td>{BRANCHES.map(b => <td key={b}>{p.stock[b] ?? "—"}</td>)}</tr>)}</tbody></table></div>
            {state?.products.filter(p => normalize(`${p.code} ${p.description}`).includes(normalize(filter))).length > limit &&
              <div className="table-more"><button className="secondary" onClick={() => setLimit(n => n + 100)}>Mostrar más</button></div>}
          </section>
        </>}
        {page === "admin" && user.role === "admin" && <>
          <div className="page-heading"><div className="eyebrow"><span />GESTIÓN INTERNA</div>
            <h1>Usuarios</h1><p>Creá el acceso personal de cada funcionario. Su nombre aparecerá en el login y en sus pedidos.</p></div>
          <section className="search-panel user-create-panel">
            <div className="section-heading"><div className="step"><UserPlus size={19} /></div><div><h2>Crear usuario</h2><p>El funcionario elegirá este nombre al iniciar sesión.</p></div></div>
            <form className="user-create-form" onSubmit={addUser}>
              <div><label htmlFor="new-user-name">Nombre del funcionario</label><input id="new-user-name" value={newUserName} maxLength={100} onChange={event => setNewUserName(event.target.value)} placeholder="Nombre y apellido" required /></div>
              <div><label htmlFor="new-user-password">Contraseña inicial</label><input id="new-user-password" type="password" value={newUserPassword} minLength={8} onChange={event => setNewUserPassword(event.target.value)} placeholder="Mínimo 8 caracteres" required /></div>
              <div><label htmlFor="new-user-branch">Sucursal</label><select id="new-user-branch" value={newUserBranch} onChange={event => setNewUserBranch(event.target.value)}>{BRANCHES.map(branch => <option key={branch} value={branch}>{branch}</option>)}</select></div>
              <button className="primary" disabled={loginBusy}>Crear usuario <ArrowRight size={16} /></button>
            </form>
            {userNotice && <p className={userNotice.startsWith("Usuario creado") ? "user-success" : "login-error"} role="status">{userNotice}</p>}
          </section>
          <section className="list-panel admin-directory">
            <div className="table-tools"><div className="section-heading"><div className="step"><Users size={19} /></div>
              <div><h2>Usuarios habilitados</h2><p>{accounts.length} cuentas con acceso.</p></div></div></div>
            <div className="table-scroll"><table><thead><tr><th>Nombre</th><th>Sucursal</th><th>Acceso</th></tr></thead>
              <tbody>{accounts.map(account => <tr key={account.username}><td><b>{account.name}</b></td><td>{account.branch}</td>
                <td><span className="found">{account.role === "admin" ? "Administración" : "Funcionario"}</span></td></tr>)}</tbody></table></div>
          </section>
        </>}
        {!state && <p className="loading">Cargando inventario…</p>}
      </main>
    </div>
    {notice && <div className="toast" role="status">{notice}<button aria-label="Cerrar aviso" onClick={() => setNotice("")}><X size={16} /></button></div>}
  </div>
}

createRoot(document.getElementById("root")).render(<App />)
