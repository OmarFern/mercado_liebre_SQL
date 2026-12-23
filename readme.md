# Mercado Liebre — guía del proyecto

Aplicación educativa de comercio electrónico construida con React, Vite, Express y MySQL. Incluye catálogo/CRUD, cuentas, favoritos, compra simulada, roles de tienda, inventario y páginas de ayuda.

## Requisitos y ejecución

- Node.js 16 o posterior, npm y MySQL 8.
- Instalar: `npm install`
- Configurar `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD` y `MYSQL_DATABASE` para conectarse a la base MySQL.
- Ejemplo de creación en MySQL: `CREATE DATABASE mercado_liebre CHARACTER SET utf8mb4;`
- Pruebas: `npm test`
- Desarrollo (React + API): `npm run dev`; abrir `http://localhost:5173`.
- Compilar React: `npm run build`.
- Producción: `npm start` (sirve el build React compilado desde Express).
- API local predeterminada: `http://localhost:3012` (se puede cambiar con `PORT`).

## Funcionalidades

- Listado, detalle, búsqueda, alta, edición y baja de productos. Las acciones de gestión requieren rol `seller` o superior.
- Ofertas, tiendas oficiales, preguntas frecuentes y mapa de sucursales (OpenStreetMap). Los administradores pueden agregar sucursales y actualizar sus direcciones y coordenadas desde `/admin/users`.
- Registro con validación de email y contraseña (10–128 caracteres, mayúscula, minúscula y número); después de crear la cuenta se puede completar el perfil con DNI, email de recuperación, teléfono y domicilio. La suscripción a ofertas requiere consentimiento explícito.
- Inicio y cierre de sesión; limitación básica de 10 intentos fallidos por IP cada 15 minutos.
- Recuperación con enlace de un solo uso, válido por una hora. En desarrollo el enlace se muestra en pantalla porque no hay proveedor de email. En producción no se emite el enlace y se debe integrar un proveedor de correo.
- Favoritos disponibles sin cuenta mientras dure la sesión.
- El carrito conserva productos durante la sesión, permite cambiar cantidades y quitar artículos; al confirmar requiere iniciar sesión y descuenta del stock todas las unidades del pedido.
- Cada compra permite descargar un PDF demostrativo marcado como no fiscal; no reemplaza una factura electrónica autorizada por ARCA. El botón de email abre el cliente de correo predeterminado con el destinatario precargado; se debe adjuntar el PDF descargado.
- Jerarquía de roles: `customer` < `seller` < `supervisor` < `admin`. Supervisores y administradores pueden actualizar stock; el inventario ordinario queda limitado a la tienda asignada. Admin puede gestionar roles y agregar tiendas.
- Los productos y usuarios se asocian a `storeId`, de modo que el catálogo puede ampliarse con nuevas tiendas desde la administración.

## Primer administrador

Crear la cuenta administrativa al iniciar el servidor con variables de entorno (no guardarlas en el repositorio).

PowerShell:

```powershell
$env:MYSQL_HOST="127.0.0.1"
$env:MYSQL_PORT="3306"
$env:MYSQL_USER="root"
$env:MYSQL_PASSWORD="tu-clave"
$env:MYSQL_DATABASE="mercado_liebre"
$env:BOOTSTRAP_ADMIN_EMAIL="admin@ejemplo.com"
$env:BOOTSTRAP_ADMIN_PASSWORD="Usar-Una-Clave-Larga-2026"
$env:SESSION_SECRET="generar-un-secreto-aleatorio-largo"
npm startnode -e "console.log(require('crypto').randomByt
```

La base debe existir antes de iniciar el servidor. Al arrancar, `schema.sql` crea las tablas, una tienda predeterminada y productos de muestra para que el catálogo se vea en una base nueva. Los productos se insertan con IDs fijos sin sobrescribir registros existentes.

La cuenta administrativa se crea solo si ese email no existe ya. Registrar usuarios desde la pantalla pública crea cuentas `customer`; el administrador asigna el resto de roles en `/admin/users`.

Para producción, configurar `NODE_ENV=production` y un `SESSION_SECRET` aleatorio y privado. En ese entorno la cookie de sesión usa `Secure`. Las sesiones siguen en memoria; MySQL almacena usuarios, productos, tiendas y compras. La confirmación de compra descuenta el stock y guarda la orden dentro de una transacción.

## Despliegue en Render

El archivo `render.yaml` define el servicio web, los comandos de instalación/compilación e inicio, y una comprobación de salud en `/healthz`. Al crear o sincronizar el Blueprint, Render genera `SESSION_SECRET` y solicita las variables `MYSQL_*`.

Render no proporciona una base MySQL administrada para este servicio: antes de desplegar, crear una base MySQL 8 accesible desde Render y cargar sus credenciales en las variables de entorno. La aplicación crea las tablas y los datos iniciales al arrancar. También se pueden configurar `BOOTSTRAP_ADMIN_EMAIL` y `BOOTSTRAP_ADMIN_PASSWORD` para crear el primer administrador.

El plan gratuito puede suspenderse cuando está inactivo. Las sesiones están en memoria y las imágenes subidas con Multer se guardan en el disco local del servicio; ambas pueden perderse al reiniciar o desplegar. Para una demo, usar las imágenes iniciales; para conservar subidas, configurar almacenamiento persistente o un servicio de objetos.

## Rutas principales

| Ruta React | Uso |
| --- | --- |
| `/` | Inicio |
| `/products` y `/products/detail/:id` | Catálogo y detalle |
| `/offers` | Ofertas |
| `/official-stores` | Tiendas oficiales |
| `/location` | Mapa de las sucursales cargadas |
| `/help` | Preguntas frecuentes |
| `/favorites` | Favoritos de la sesión |
| `/cart` | Carrito de compra y confirmación de pedido |
| `/auth/register`, `/auth/login` | Cuenta e ingreso |
| `/auth/profile` | Completar o actualizar datos de perfil |
| `/auth/forgot-password` | Recuperación de acceso |
| `/purchases` | Historial y comprobantes PDF (requiere ingreso) |
| `/inventory` | Stock según rol y tienda |
| `/admin/users` | Administración de roles/tiendas (admin) |

Los datos y acciones del servidor están disponibles bajo `/api`; las rutas del navegador son atendidas por React.

## Diagramas PlantUML

- [UML de arquitectura](./diagrama%20UML.puml)
- [Secuencia de confirmación de compra](./diagrama%20de%20seguencia.puml)

## Arquitectura y principios

- `client/src/`: interfaz React y rutas del navegador.
- `routes/`: endpoints JSON bajo `/api`, métodos HTTP y middleware de autorización.
- `controllers/`: coordinación HTTP y respuestas JSON.
- `services/`: reglas de contraseña/roles y operaciones de comercio, separadas de Express.
- `data/`: esquema y copia de respaldo SQL; `services/mysqlRepository.js`: acceso a MySQL.
- Las funciones de negocio de `commerceService.js` se prueban independientemente de MySQL.

## Pruebas y TDD

Las pruebas unitarias corren con `npm test`. La prueba HTTP integral necesita una base MySQL de pruebas vacía ya creada, configurada con `MYSQL_TEST_DATABASE` (el nombre debe terminar en `_test`); el test elimina y vuelve a cargar las tablas de esa base. Por ejemplo, creá `mercado_liebre_test` y definí en PowerShell `$env:MYSQL_TEST_DATABASE="mercado_liebre_test"` antes de ejecutar `npm test`. Sin esa variable, la prueba HTTP se omite y lo informa. Usá credenciales con permisos sobre esa base y nunca configures la base real como base de pruebas.

## Estructura relevante

```text
src/
  controllers/
  data/
  middleware/
  routes/
  services/
  tests/
client/
  src/
vite.config.js
public/
  css/
  images/
```
