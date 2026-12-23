const assert = require('node:assert/strict');
const {
  hashPassword,
  verifyPassword,
  validateRegistration,
  roleAtLeast,
  createResetToken,
  consumeResetToken
} = require('../services/authService');
const {
  calculatePrice,
  toggleFavorite,
  purchaseProduct,
  addCartItem,
  updateCartItem,
  removeCartItem,
  cartItemsFor,
  purchaseCart,
  visibleInventoryFor
} = require('../services/commerceService');

const cases = [];
const test = (name, callback) => cases.push({ name, callback });

test('password hashing verifies only the original password', () => {
  const hash = hashPassword('CorrectHorseBattery9!');
  assert.notEqual(hash, 'CorrectHorseBattery9!');
  assert.equal(verifyPassword('CorrectHorseBattery9!', hash), true);
  assert.equal(verifyPassword('wrong-password', hash), false);
});

test('registration validation checks email, password strength, and confirmation', () => {
  assert.equal(validateRegistration({
    email: 'person@example.com',
    password: 'StrongPass9!',
    confirmPassword: 'StrongPass9!'
  }).length, 0);
  assert.ok(validateRegistration({
    email: 'not-an-email',
    password: 'short',
    confirmPassword: 'different'
  }).length >= 3);
});

test('role hierarchy grants supervisors inventory access but not admin access', () => {
  assert.equal(roleAtLeast('supervisor', 'seller'), true);
  assert.equal(roleAtLeast('seller', 'supervisor'), false);
});

test('password reset tokens can be consumed only once and expire', () => {
  const now = 100000;
  const reset = createResetToken(now);
  assert.equal(consumeResetToken(reset, reset.token, now + 1), true);
  assert.equal(consumeResetToken({ ...reset, used: true }, reset.token, now + 1), false);
  assert.equal(consumeResetToken(reset, reset.token, now + 3600001), false);
  assert.equal(consumeResetToken({}, reset.token, now + 1), false);
});

test('discounts are calculated as a percentage of price', () => {
  assert.equal(calculatePrice(1000, 15), 850);
  assert.equal(calculatePrice(1000, 0), 1000);
});

test('favorites toggle on and off without requiring an account', () => {
  assert.deepEqual(toggleFavorite([], 8), [8]);
  assert.deepEqual(toggleFavorite([8, 9], 8), [9]);
});

test('purchase requires stock and decrements it exactly once', () => {
  const products = [{ id: 8, name: 'Producto', price: 100, discount: 10, stock: 2, storeId: 'store-1' }];
  const user = { id: 'user-1', role: 'customer' };
  const result = purchaseProduct({ products, purchases: [], user, productId: 8, now: 1000 });
  assert.equal(result.products[0].stock, 1);
  assert.equal(result.purchase.total, 90);
  assert.throws(() => purchaseProduct({
    products: [{ ...products[0], stock: 0 }],
    purchases: [],
    user,
    productId: 8,
    now: 1001
  }), /stock/i);
});

test('cart tracks quantities and confirms all items as one order', () => {
  const products = [
    { id: 8, name: 'Producto A', price: 100, discount: 10, stock: 5, image: 'a.jpg', storeId: 'store-1' },
    { id: 9, name: 'Producto B', price: 50, stock: 2, image: 'b.jpg', storeId: 'store-2' }
  ];
  let cart = addCartItem({ cart: [], products, productId: 8, quantity: 1 });
  cart = addCartItem({ cart, products, productId: 8, quantity: 1 });
  cart = addCartItem({ cart, products, productId: 9 });
  cart = updateCartItem({ cart, products, productId: 8, quantity: 2 });
  assert.equal(cartItemsFor(products, cart)[0].total, 180);
  assert.throws(() => updateCartItem({ cart, products, productId: 8, quantity: 6 }), /unidades disponibles/i);

  const result = purchaseCart({
    products,
    purchases: [],
    user: { id: 'buyer-1' },
    items: cart,
    now: 1000
  });
  assert.equal(result.purchase.items.length, 2);
  assert.equal(result.purchase.total, 230);
  assert.equal(result.products[0].stock, 3);
  assert.equal(result.products[1].stock, 1);
  assert.equal(removeCartItem(cart, 9).length, 1);
});

test('inventory visibility is limited to the assigned store for non-admin roles', () => {
  const products = [
    { id: 1, storeId: 'store-1', stock: 5 },
    { id: 2, storeId: 'store-2', stock: 7 }
  ];
  assert.deepEqual(visibleInventoryFor(products, { role: 'supervisor', storeId: 'store-1' }), [products[0]]);
  assert.equal(visibleInventoryFor(products, { role: 'admin' }).length, 2);
});

let failures = 0;
for (const { name, callback } of cases) {
  try {
    callback();
    console.log(`OK ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${name}`);
    console.error(error);
  }
}

if (failures) process.exitCode = 1;
else console.log(`\n${cases.length} tests passed`);
