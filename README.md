# Pedidos entre sucursales

Aplicación React y Vite para consultar mercadería y registrar pedidos entre sucursales.

## Uso

1. Elegí la sucursal solicitante. Por defecto se muestra Hocquart.
2. Ingresá el código del artículo. La descripción y los cinco botones de las otras sucursales se actualizan al encontrarlo.
3. Elegí una sucursal, seleccioná el sector de entrega, indicá la cantidad y registrá el pedido.
   Los sectores disponibles son Pedidos, Envíos Montevideo, Encomiendas, Salon y Mercado Libre.
4. Consultá los registros en **Pedidos**. Abrí **Ver seguimiento** para ver el avance. Usá **Actualizar pedidos** para consultar los cambios de otras sucursales.
5. En **Depósito**, elegí la sucursal que despacha y avanzá los pedidos por los estados Recibido, En preparación, En viaje y Entregado.

Cada funcionario entra con su propio usuario y contraseña. El nombre configurado en su cuenta queda guardado en cada pedido como **Solicitado por**. Las cuentas se configuran en `LOGIN_USERS` como se indica más abajo.

El código **10021** sirve para probar la aplicación con datos de ejemplo.

## Inventario

En **Inventario**, importá directamente el CSV de UruDB con las columnas `Articulo`, `Cod.` y `Stock Hocquart`, `Stock Gral Flores`, `Stock Propios`, `Stock Ruta`, `Stock Cooper` y `Stock Maldonado`. Las columnas adicionales se ignoran.

También podés descargar la plantilla e importar un CSV con estas columnas:

```csv
SKU,DESCRIPCION,Hocquart,Gral Flores,Propios,Ruta,Maldonado,Cooper
10021,Taladro percutor 13 mm,12,30,50,18,24,9
```

Para mostrar una foto en la consulta, agregá la columna opcional **Foto URL** con una dirección HTTP o HTTPS que abra directamente la imagen. El navegador debe poder acceder a ella. Después importá el CSV actualizado desde **Inventario**.

La importación reemplaza el catálogo completo y conserva los pedidos. Los códigos se conservan como texto, incluidos los ceros iniciales. Las cantidades pueden ser enteros negativos. Las celdas vacías se muestran como sin dato y no permiten registrar un pedido desde esa sucursal.

El stock mostrado corresponde al último inventario importado. Registrar un pedido guarda la solicitud y no descuenta existencias ni reserva mercadería. La actualización del stock debe realizarse al procesar el movimiento en el sistema de inventario.

## Desarrollo local

Requiere Node.js 22 o superior.

```bash
npm install
npm run dev
```

Abrí la dirección que muestra Vite. Los datos locales se guardan en `.data/pedidos.json`. También podés ejecutar `npm test` y `npm run build`.

### Cuentas de acceso

Copiá `.env.example` a `.env` y configurá `LOGIN_USERS` con al menos una cuenta administradora y su sucursal. Después, desde **Administración**, creá las cuentas de los funcionarios, asignándoles una sucursal; cada uno elegirá su nombre en el login y usará su contraseña individual. Los pedidos quedan asociados a la sucursal asignada.

```env
LOGIN_USERS=[{"username":"admin","password":"clave-de-administracion","name":"Administrador","role":"admin","branch":"Hocquart"}]
AUTH_SECRET=una-clave-larga-aleatoria
```

En desarrollo local, si no configurás esas variables, queda habilitada la cuenta de prueba `admin` / `admin123`. En Vercel configurá `LOGIN_USERS` y `AUTH_SECRET` en las variables de entorno; allí no hay cuentas de prueba. Las cuentas nuevas se guardan en `.data/usuarios.json` localmente o en PostgreSQL al desplegar. Las contraseñas se guardan cifradas con hash. La sesión vence a las 12 horas.

## Git y Vercel

1. Subí esta carpeta a un repositorio Git.
2. Creá una base PostgreSQL compartida, por ejemplo en Neon.
3. Importá el repositorio en Vercel. Si la carpeta está dentro de un repositorio mayor, elegí `uruimporta-pedidos` como directorio raíz.
4. Configurá la variable de entorno `DATABASE_URL` con la conexión de PostgreSQL y desplegá el proyecto.

Vercel compila la interfaz con Vite y ejecuta `api/app.js` como función. La tabla se crea al iniciar el uso. Sin `DATABASE_URL`, la versión desplegada no puede cargar ni guardar datos.

Esta primera versión no incluye cuentas de usuario ni permisos por sucursal. Está pensada para probar el flujo. Antes de utilizar información real, definí el acceso para los usuarios de la empresa.
