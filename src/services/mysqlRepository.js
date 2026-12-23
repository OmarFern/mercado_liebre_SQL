const { pool } = require('./database');
const { CommerceError, purchaseCart } = require('./commerceService');

function toIsoString(value) {
  return value instanceof Date ? value.toISOString() : value;
}

function mapProduct(row) {
  return {
    id: Number(row.id),
    name: row.name,
    price: Number(row.price),
    discount: Number(row.discount),
    category: row.category,
    description: row.description,
    image: row.image,
    storeId: row.store_id,
    stock: Number(row.stock)
  };
}

function mapUser(row) {
  return {
    id: row.id,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.user_role,
    storeId: row.store_id,
    createdAt: toIsoString(row.created_at),
    ...(row.profile ? { profile: row.profile } : {}),
    ...(row.reset_token_hash ? { resetTokenHash: row.reset_token_hash } : {}),
    ...(row.reset_expires_at != null ? { resetExpiresAt: Number(row.reset_expires_at) } : {})
  };
}

function mapStore(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    address: row.address,
    latitude: row.latitude == null ? null : Number(row.latitude),
    longitude: row.longitude == null ? null : Number(row.longitude)
  };
}

function mapPurchaseItem(row) {
  return {
    productId: row.product_id == null ? null : Number(row.product_id),
    productName: row.product_name,
    image: row.image,
    storeId: row.store_id,
    listPrice: Number(row.list_price),
    unitPrice: Number(row.unit_price),
    discount: Number(row.discount),
    quantity: Number(row.quantity),
    total: Number(row.total)
  };
}

async function getProducts() {
  const [rows] = await pool.query('SELECT * FROM products ORDER BY id');
  return rows.map(mapProduct);
}

async function getProductById(id) {
  const [rows] = await pool.execute('SELECT * FROM products WHERE id = ?', [id]);
  return rows.length ? mapProduct(rows[0]) : null;
}

async function createProduct(product) {
  const [result] = await pool.execute(
    `INSERT INTO products (name, price, discount, category, description, image, store_id, stock)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [product.name, product.price, product.discount, product.category, product.description,
      product.image, product.storeId, product.stock]
  );
  return { ...product, id: result.insertId };
}

async function updateProduct(id, product) {
  await pool.execute(
    `UPDATE products SET name = ?, price = ?, discount = ?, category = ?, description = ?,
     image = ?, store_id = ?, stock = ? WHERE id = ?`,
    [product.name, product.price, product.discount, product.category, product.description,
      product.image, product.storeId, product.stock, id]
  );
  return getProductById(id);
}

async function updateProductStock(id, stock) {
  await pool.execute('UPDATE products SET stock = ? WHERE id = ?', [stock, id]);
  return getProductById(id);
}

async function deleteProduct(id) {
  const [result] = await pool.execute('DELETE FROM products WHERE id = ?', [id]);
  return result.affectedRows > 0;
}

async function getStores() {
  const [rows] = await pool.query('SELECT * FROM stores ORDER BY name');
  return rows.map(mapStore);
}

async function getStoreById(id) {
  const [rows] = await pool.execute('SELECT * FROM stores WHERE id = ?', [id]);
  return rows.length ? mapStore(rows[0]) : null;
}

async function createStore(store) {
  await pool.execute(
    `INSERT INTO stores (id, name, description, address, latitude, longitude)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [store.id, store.name, store.description, store.address, store.latitude, store.longitude]
  );
}

async function updateStore(id, store) {
  await pool.execute(
    `UPDATE stores SET name = ?, description = ?, address = ?, latitude = ?, longitude = ? WHERE id = ?`,
    [store.name, store.description, store.address, store.latitude, store.longitude, id]
  );
}

async function getUsers() {
  const [rows] = await pool.query('SELECT * FROM users ORDER BY email');
  return rows.map(mapUser);
}

async function getUserById(id) {
  const [rows] = await pool.execute('SELECT * FROM users WHERE id = ?', [id]);
  return rows.length ? mapUser(rows[0]) : null;
}

async function getUserByEmail(email) {
  const [rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
  return rows.length ? mapUser(rows[0]) : null;
}

async function getUserByRecoveryEmail(email) {
  const [rows] = await pool.execute(
    `SELECT * FROM users WHERE email = ? OR JSON_UNQUOTE(JSON_EXTRACT(profile, '$.recoveryEmail')) = ? LIMIT 1`,
    [email, email]
  );
  return rows.length ? mapUser(rows[0]) : null;
}

async function recoveryEmailInUse(email, exceptUserId) {
  const [rows] = await pool.execute(
    `SELECT id FROM users WHERE id <> ? AND
     (email = ? OR JSON_UNQUOTE(JSON_EXTRACT(profile, '$.recoveryEmail')) = ?) LIMIT 1`,
    [exceptUserId, email, email]
  );
  return rows.length > 0;
}

async function createUser(user) {
  await pool.execute(
    `INSERT INTO users (id, email, password_hash, user_role, store_id, created_at, profile)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [user.id, user.email, user.passwordHash, user.role, user.storeId,
      new Date(user.createdAt), user.profile ? JSON.stringify(user.profile) : null]
  );
}

async function updateUser(user) {
  await pool.execute(
    `UPDATE users SET email = ?, password_hash = ?, user_role = ?, store_id = ?, profile = ?,
     reset_token_hash = ?, reset_expires_at = ? WHERE id = ?`,
    [user.email, user.passwordHash, user.role, user.storeId,
      user.profile ? JSON.stringify(user.profile) : null, user.resetTokenHash || null,
      user.resetExpiresAt == null ? null : user.resetExpiresAt, user.id]
  );
}

async function updateUserRoleAndStore(id, role, storeId) {
  await pool.execute('UPDATE users SET user_role = ?, store_id = ? WHERE id = ?', [role, storeId, id]);
}

async function getPurchasesForUser(userId) {
  const [purchases] = await pool.execute(
    'SELECT * FROM purchases WHERE user_id = ? ORDER BY created_at DESC',
    [userId]
  );
  if (!purchases.length) return [];
  const ids = purchases.map(purchase => purchase.id);
  const placeholders = ids.map(() => '?').join(', ');
  const [items] = await pool.query(
    `SELECT * FROM purchase_items WHERE purchase_id IN (${placeholders}) ORDER BY id`,
    ids
  );
  const itemsByPurchase = new Map();
  items.forEach(item => {
    const current = itemsByPurchase.get(item.purchase_id) || [];
    current.push(mapPurchaseItem(item));
    itemsByPurchase.set(item.purchase_id, current);
  });
  return purchases.map(purchase => ({
    id: purchase.id,
    userId: purchase.user_id,
    total: Number(purchase.total),
    createdAt: toIsoString(purchase.created_at),
    items: itemsByPurchase.get(purchase.id) || []
  }));
}

async function getPurchaseForUser(id, userId) {
  const purchases = await getPurchasesForUser(userId);
  return purchases.find(purchase => purchase.id === id) || null;
}

async function createPurchase({ user, items, createdAt, id }) {
  if (!items.length) throw new CommerceError('El carrito está vacío.');
  const connection = await pool.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const requested = new Map();
    items.forEach(item => requested.set(Number(item.productId),
      (requested.get(Number(item.productId)) || 0) + Number(item.quantity)));
    const productIds = Array.from(requested.keys());
    const placeholders = productIds.map(() => '?').join(', ');
    const [rows] = await connection.query(
      `SELECT * FROM products WHERE id IN (${placeholders}) FOR UPDATE`,
      productIds
    );
    const products = rows.map(mapProduct);
    const purchase = purchaseCart({
      products,
      purchases: [],
      user,
      items: productIds.map(productId => ({ productId, quantity: requested.get(productId) })),
      now: Date.parse(createdAt)
    }).purchase;
    const purchaseId = id || purchase.id;
    for (const item of purchase.items) {
      const [result] = await connection.execute(
        'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
        [item.quantity, item.productId, item.quantity]
      );
      if (result.affectedRows !== 1) throw new CommerceError(`No hay stock suficiente de ${item.productName}.`);
    }
    await connection.execute(
      'INSERT INTO purchases (id, user_id, total, created_at) VALUES (?, ?, ?, ?)',
      [purchaseId, user.id, purchase.total, new Date(createdAt)]
    );
    for (const item of purchase.items) {
      await connection.execute(
        `INSERT INTO purchase_items
         (purchase_id, product_id, product_name, image, store_id, list_price, unit_price, discount, quantity, total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [purchaseId, item.productId, item.productName, item.image, item.storeId,
          item.listPrice, item.unitPrice, item.discount, item.quantity, item.total]
      );
    }
    await connection.commit();
    transactionStarted = false;
    return { ...purchase, id: purchaseId, userId: user.id, createdAt };
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

module.exports = {
  pool,
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  updateProductStock,
  deleteProduct,
  getStores,
  getStoreById,
  createStore,
  updateStore,
  getUsers,
  getUserById,
  getUserByEmail,
  getUserByRecoveryEmail,
  recoveryEmailInUse,
  createUser,
  updateUser,
  updateUserRoleAndStore,
  getPurchasesForUser,
  getPurchaseForUser,
  createPurchase
};
