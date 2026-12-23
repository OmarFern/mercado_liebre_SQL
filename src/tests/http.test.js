const assert = require('node:assert/strict');
const http = require('http');

const testDatabase = process.env.MYSQL_TEST_DATABASE;
if (!testDatabase) {
  console.log('SKIP HTTP flow: configurá MYSQL_TEST_DATABASE con una base MySQL de pruebas.');
  process.exit(0);
}
if (!/_test$/i.test(testDatabase)) {
  throw new Error('MYSQL_TEST_DATABASE debe ser una base aislada cuyo nombre termine en _test.');
}
if (testDatabase === process.env.MYSQL_DATABASE) {
  throw new Error('MYSQL_TEST_DATABASE no puede ser la misma base configurada en MYSQL_DATABASE.');
}

const originalEnvironment = {
  nodeEnv: process.env.NODE_ENV,
  mysqlDatabase: process.env.MYSQL_DATABASE,
  adminEmail: process.env.BOOTSTRAP_ADMIN_EMAIL,
  adminPassword: process.env.BOOTSTRAP_ADMIN_PASSWORD
};
process.env.MYSQL_DATABASE = testDatabase;

async function resetTestDatabase() {
  const { pool, initializeDatabase } = require('../services/database');
  await initializeDatabase();
  await pool.query('DELETE FROM purchase_items');
  await pool.query('DELETE FROM purchases');
  await pool.query('DELETE FROM products');
  await pool.query('DELETE FROM users');
  await pool.query('DELETE FROM stores');
  await pool.execute(
    `INSERT INTO stores (id, name, description, address, latitude, longitude)
     VALUES ('store-1', 'Mercado Liebre', 'Tienda de pruebas', 'Buenos Aires', -34.5957, -58.3757)`
  );
  await pool.execute(
    `INSERT INTO products
     (id, name, price, discount, category, description, image, store_id, stock)
     VALUES
     (2, 'Macbook Pro 2022', 500, 3, 'in-sale', 'Producto de prueba', 'img-macbook-pro-2019.jpg', 'store-1', 9),
     (3, 'Samsung Galaxy S10', 72999, 25, 'in-sale', 'Producto de prueba', 'img-samsung-galaxy-s10.jpg', 'store-1', 10)`
  );
}

function request(port, route, method = 'GET', body = '', cookie = '') {
  return new Promise((resolve, reject) => {
    const requestOptions = { hostname: '127.0.0.1', port, path: route, method, headers: {} };
    if (cookie) requestOptions.headers.Cookie = cookie;
    if (body) {
      if (body instanceof URLSearchParams) {
        body = body.toString();
        requestOptions.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      } else if (typeof body !== 'string') {
        body = JSON.stringify(body);
        requestOptions.headers['Content-Type'] = 'application/json';
      } else {
        requestOptions.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      }
      requestOptions.headers['Content-Length'] = Buffer.byteLength(body);
    }
    const req = http.request(requestOptions, res => {
      let responseBody = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { responseBody += chunk; });
      res.on('end', () => resolve({
        status: res.statusCode,
        headers: res.headers,
        body: responseBody
      }));
    });
    req.on('error', reject);
    req.end(body);
  });
}

function json(response) {
  assert.match(response.headers['content-type'] || '', /application\/json/);
  return JSON.parse(response.body);
}

function sessionCookie(response) {
  assert.ok(response.headers['set-cookie'], 'session response should set a cookie');
  const cookies = response.headers['set-cookie'];
  return cookies[cookies.length - 1].split(';')[0];
}

async function run() {
  let server;
  try {
    await resetTestDatabase();
    process.env.NODE_ENV = 'test';
    process.env.BOOTSTRAP_ADMIN_EMAIL = `admin-${Date.now()}@example.com`;
    process.env.BOOTSTRAP_ADMIN_PASSWORD = 'StrongAdminPass9!';
    const app = require('../app');
    const repository = require('../services/mysqlRepository');
    await app.locals.databaseReady;
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const port = server.address().port;

    const health = json(await request(port, '/healthz'));
    assert.deepEqual(health, { status: 'ok' });

    const sessionResponse = await request(port, '/api/session');
    assert.equal(sessionResponse.status, 200);
    let cookie = sessionCookie(sessionResponse);
    assert.deepEqual(json(sessionResponse).favorites, []);

    const spaPage = await request(port, '/auth/login');
    assert.equal(spaPage.status, 200);
    assert.match(spaPage.body, /id="root"/);
    assert.equal((await request(port, '/api/admin/users', 'GET', '', cookie)).status, 401);
    assert.equal((await request(port, '/api/purchases/example/receipt.pdf', 'GET', '', cookie)).status, 401);

    const home = json(await request(port, '/api/'));
    assert.ok(Array.isArray(home.visitedProducts));
    assert.ok(Array.isArray(home.saleProducts));
    assert.ok(home.visitedProducts.length > 0);
    assert.ok(home.saleProducts.length > 0);
    const favoriteResponse = await request(port, '/api/favorites/2', 'POST', '', cookie);
    assert.deepEqual(json(favoriteResponse).favorites, [2]);
    const favorites = json(await request(port, '/api/favorites', 'GET', '', cookie));
    assert.ok(favorites.products.some(product => Number(product.id) === 2));

    const guestCartAdd = await request(port, '/api/cart/items/2', 'POST', { quantity: 1 }, cookie);
    assert.equal(guestCartAdd.status, 200);
    assert.equal(json(guestCartAdd).items[0].productName, 'Macbook Pro 2022');
    assert.equal((await request(port, '/api/cart/checkout', 'POST', '', cookie)).status, 401);

    const email = `test-${Date.now()}@example.com`;
    const registered = await request(port, '/api/auth/register', 'POST', {
      email,
      password: 'StrongPass9!',
      confirmPassword: 'StrongPass9!'
    }, cookie);
    assert.equal(registered.status, 201);
    assert.equal(json(registered).user.email, email);
    cookie = sessionCookie(registered);

    assert.deepEqual(json(await request(port, '/api/auth/profile', 'GET', '', cookie)).profile, {});
    const recoveryEmail = `recovery-${Date.now()}@example.com`;
    const profileSaved = await request(port, '/api/auth/profile', 'PUT', {
      fullName: 'Cliente de prueba',
      dni: '30123456',
      recoveryEmail,
      phone: '+54 11 1234-5678',
      address: 'Calle Falsa 123, Buenos Aires',
      receiveOffers: true
    }, cookie);
    assert.equal(profileSaved.status, 200);

    const addedSecondProduct = await request(port, '/api/cart/items/3', 'POST', { quantity: 1 }, cookie);
    assert.equal(json(addedSecondProduct).items.length, 2);
    const quantityUpdated = await request(port, '/api/cart/items/2/update', 'POST', { quantity: 2 }, cookie);
    assert.equal(json(quantityUpdated).items.find(item => item.productId === 2).quantity, 2);
    const secondProductRemoved = await request(port, '/api/cart/items/3/remove', 'POST', '', cookie);
    assert.equal(json(secondProductRemoved).items.length, 1);
    await request(port, '/api/cart/items/3', 'POST', { quantity: 1 }, cookie);
    const reviewedCart = json(await request(port, '/api/cart', 'GET', '', cookie));
    assert.equal(reviewedCart.items.length, 2);
    assert.equal(reviewedCart.items.find(item => item.productId === 2).quantity, 2);
    assert.ok(reviewedCart.total > 0);

    const bought = await request(port, '/api/cart/checkout', 'POST', '', cookie);
    assert.equal(bought.status, 200);
    const purchases = json(await request(port, '/api/purchases', 'GET', '', cookie)).purchases;
    assert.equal(purchases.length, 1);
    assert.equal(purchases[0].items.length, 2);
    assert.equal(purchases[0].items.find(item => item.productId === 2).quantity, 2);
    assert.equal(purchases[0].items.find(item => item.productId === 2).image, 'img-macbook-pro-2019.jpg');
    const receipt = await request(port, `/api/purchases/${encodeURIComponent(purchases[0].id)}/receipt.pdf`, 'GET', '', cookie);
    assert.equal(receipt.status, 200);
    assert.match(receipt.headers['content-type'], /application\/pdf/);
    assert.match(receipt.headers['content-disposition'], /attachment; filename="comprobante-/);
    assert.equal(receipt.body.slice(0, 5), '%PDF-');

    const resetRequest = await request(port, '/api/auth/forgot-password', 'POST', { email: recoveryEmail }, cookie);
    assert.equal(resetRequest.status, 200);
    const resetLink = json(resetRequest).resetLink;
    assert.ok(resetLink, 'development mode should return the one-time reset link');
    const resetToken = new URL(resetLink, 'http://localhost').searchParams.get('token');
    const reset = await request(port, '/api/auth/reset', 'POST', {
      token: resetToken,
      password: 'UpdatedPass9!',
      confirmPassword: 'UpdatedPass9!'
    }, cookie);
    assert.equal(reset.status, 200);
    const login = await request(port, '/api/auth/login', 'POST', {
      email,
      password: 'UpdatedPass9!'
    }, cookie);
    assert.equal(login.status, 200);
    cookie = sessionCookie(login);

    const adminLogin = await request(port, '/api/auth/login', 'POST', {
      email: process.env.BOOTSTRAP_ADMIN_EMAIL,
      password: process.env.BOOTSTRAP_ADMIN_PASSWORD
    });
    assert.equal(adminLogin.status, 200);
    let adminCookie = sessionCookie(adminLogin);
    const adminUsers = await request(port, '/api/admin/users', 'GET', '', adminCookie);
    assert.equal(adminUsers.status, 200);
    assert.ok(json(adminUsers).users.some(user => user.email === email));
    const createdProduct = await request(port, '/api/products', 'POST', {
      name: 'Producto React de prueba',
      price: '1200',
      discount: '10',
      category: 'visited',
      description: 'Producto de prueba de la API',
      stock: '3'
    }, adminCookie);
    assert.equal(createdProduct.status, 201);
    const createdProductId = json(createdProduct).product.id;
    assert.equal(json(await request(port, `/api/products/${createdProductId}`)).product.name, 'Producto React de prueba');
    const updatedProduct = await request(port, `/api/products/${createdProductId}`, 'PUT', {
      name: 'Producto React actualizado',
      price: '1500',
      discount: '5',
      category: 'in-sale',
      description: 'Producto actualizado por la API'
    }, adminCookie);
    assert.equal(json(updatedProduct).product.name, 'Producto React actualizado');
    assert.equal((await request(port, `/api/products/${createdProductId}`, 'DELETE', '', adminCookie)).status, 200);

    const invalidStore = await request(port, '/api/admin/stores', 'POST', {
      name: 'Ubicación inválida',
      address: 'Buenos Aires',
      description: 'Coordenadas fuera de rango',
      latitude: '100',
      longitude: '25'
    }, adminCookie);
    assert.equal(invalidStore.status, 400);

    const store = await request(port, '/api/admin/stores', 'POST', {
      name: 'Tienda Prueba',
      address: 'Buenos Aires',
      description: 'Tienda creada por la prueba HTTP',
      latitude: '-34.6037',
      longitude: '-58.3816'
    }, adminCookie);
    assert.equal(store.status, 201);
    const storeId = json(store).store.id;
    const stores = json(await request(port, '/api/official-stores')).stores;
    assert.ok(stores.some(item => item.name === 'Tienda Prueba'));
    const location = json(await request(port, '/api/location')).stores.find(item => item.id === storeId);
    assert.match(location.mapUrl, /openstreetmap\.org/);
    assert.match(location.externalMapUrl, /-34\.6037/);

    const updatedStore = await request(port, `/api/admin/stores/${storeId}`, 'POST', {
      name: 'Sucursal Actualizada',
      address: 'Córdoba 123, Buenos Aires',
      description: 'Ubicación modificada desde administración',
      latitude: '-31.4201',
      longitude: '-64.1888'
    }, adminCookie);
    assert.equal(updatedStore.status, 200);
    assert.equal(json(updatedStore).store.name, 'Sucursal Actualizada');

    const customer = await repository.getUserByEmail(email);
    assert.equal(customer.profile.fullName, 'Cliente de prueba');
    assert.equal(customer.profile.dni, '30123456');
    const assigned = await request(port, `/api/admin/users/${customer.id}`, 'POST', {
      role: 'supervisor',
      storeId: 'store-1'
    }, adminCookie);
    assert.equal(assigned.status, 200);

    await request(port, '/api/auth/logout', 'POST', '', cookie);
    const supervisorLogin = await request(port, '/api/auth/login', 'POST', {
      email,
      password: 'UpdatedPass9!'
    });
    assert.equal(supervisorLogin.status, 200);
    cookie = sessionCookie(supervisorLogin);
    const inventory = await request(port, '/api/inventory', 'GET', '', cookie);
    assert.equal(inventory.status, 200);
    assert.equal(inventory.headers['cache-control'], 'no-store');
    assert.ok(json(inventory).products.some(product => product.name === 'Macbook Pro 2022' && product.stock === 7));
    assert.equal((await request(port, '/api/admin/users', 'GET', '', cookie)).status, 403);

    const emptyStock = await request(port, '/api/inventory/2', 'POST', { stock: '' }, cookie);
    assert.equal(emptyStock.status, 400);
    const stockUpdate = await request(port, '/api/inventory/2', 'POST', { stock: '5' }, cookie);
    assert.equal(stockUpdate.status, 200);
    assert.equal(json(stockUpdate).product.stock, 5);
    assert.equal(json(await request(port, '/api/products/2')).product.stock, 5);
    console.log('OK HTTP flow: React SPA fallback, MySQL auth, commerce, admin, stores and inventory');
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await require('../services/database').closeDatabase();
    if (originalEnvironment.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalEnvironment.nodeEnv;
    if (originalEnvironment.mysqlDatabase === undefined) delete process.env.MYSQL_DATABASE;
    else process.env.MYSQL_DATABASE = originalEnvironment.mysqlDatabase;
    if (originalEnvironment.adminEmail === undefined) delete process.env.BOOTSTRAP_ADMIN_EMAIL;
    else process.env.BOOTSTRAP_ADMIN_EMAIL = originalEnvironment.adminEmail;
    if (originalEnvironment.adminPassword === undefined) delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
    else process.env.BOOTSTRAP_ADMIN_PASSWORD = originalEnvironment.adminPassword;
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
