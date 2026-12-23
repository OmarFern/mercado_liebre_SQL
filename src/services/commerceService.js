const { roleAtLeast } = require('./authService');

class CommerceError extends Error {}

function calculatePrice(price, discount = 0) {
  return Math.round(Number(price) * (100 - Number(discount || 0))) / 100;
}

function toggleFavorite(favorites, productId) {
  const id = Number(productId);
  return favorites.includes(id) ? favorites.filter(favoriteId => favoriteId !== id) : [...favorites, id];
}

function purchaseProduct({ products, purchases, user, productId, now = Date.now() }) {
  const productIndex = products.findIndex(product => Number(product.id) === Number(productId));
  if (productIndex === -1) throw new CommerceError('Producto no encontrado.');
  const product = products[productIndex];
  if (Number(product.stock || 0) < 1) throw new CommerceError('No hay stock disponible para este producto.');

  const updatedProducts = products.map((item, index) =>
    index === productIndex ? { ...item, stock: Number(item.stock) - 1 } : item
  );
  const purchase = {
    id: `${now}-${user.id}`,
    userId: user.id,
    storeId: product.storeId || 'store-1',
    productId: product.id,
    productName: product.name,
    unitPrice: Number(product.price),
    discount: Number(product.discount || 0),
    quantity: 1,
    total: calculatePrice(product.price, product.discount),
    createdAt: new Date(now).toISOString()
  };
  return { products: updatedProducts, purchases: [...purchases, purchase], purchase };
}

function addCartItem({ cart, products, productId, quantity = 1 }) {
  const id = Number(productId);
  const amount = Number(quantity);
  const product = products.find(item => Number(item.id) === id);
  if (!product) throw new CommerceError('Producto no encontrado.');
  if (!Number.isInteger(amount) || amount < 1) throw new CommerceError('La cantidad debe ser un entero mayor que cero.');
  const existing = cart.find(item => Number(item.productId) === id);
  const newQuantity = amount + Number(existing ? existing.quantity : 0);
  const stock = Number(product.stock || 0);
  if (newQuantity > stock) throw new CommerceError(`Solo hay ${stock} unidades disponibles de ${product.name}.`);

  const cartItem = {
    productId: id,
    quantity: newQuantity,
    productName: product.name,
    image: product.image || 'default-image.png'
  };
  return existing
    ? cart.map(item => Number(item.productId) === id ? cartItem : item)
    : [...cart, cartItem];
}

function updateCartItem({ cart, products, productId, quantity }) {
  const id = Number(productId);
  const amount = Number(quantity);
  const product = products.find(item => Number(item.id) === id);
  if (!product || !cart.some(item => Number(item.productId) === id)) {
    throw new CommerceError('El producto ya no está en el carrito.');
  }
  if (!Number.isInteger(amount) || amount < 1) throw new CommerceError('La cantidad debe ser un entero mayor que cero.');
  if (amount > Number(product.stock || 0)) {
    throw new CommerceError(`Solo hay ${Number(product.stock || 0)} unidades disponibles de ${product.name}.`);
  }
  return cart.map(item => Number(item.productId) === id
    ? { ...item, quantity: amount, productName: product.name, image: product.image || 'default-image.png' }
    : item
  );
}

function removeCartItem(cart, productId) {
  const id = Number(productId);
  return cart.filter(item => Number(item.productId) !== id);
}

function cartItemsFor(products, cart) {
  return cart.map(item => {
    const product = products.find(candidate => Number(candidate.id) === Number(item.productId));
    const quantity = Number(item.quantity);
    const unitPrice = product ? calculatePrice(product.price, product.discount) : 0;
    const stock = product ? Number(product.stock || 0) : 0;
    return {
      productId: Number(item.productId),
      productName: product ? product.name : item.productName || 'Producto no disponible',
      image: product ? product.image || 'default-image.png' : item.image || 'default-image.png',
      quantity,
      unitPrice,
      total: unitPrice * (Number.isInteger(quantity) && quantity > 0 ? quantity : 0),
      stock,
      available: Boolean(product) && Number.isInteger(quantity) && quantity > 0 && quantity <= stock
    };
  });
}

function purchaseCart({ products, purchases, user, items, now = Date.now() }) {
  if (!items.length) throw new CommerceError('El carrito está vacío.');
  const requested = new Map();
  items.forEach(item => {
    const productId = Number(item.productId);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new CommerceError('Revisá las cantidades antes de confirmar la compra.');
    }
    requested.set(productId, (requested.get(productId) || 0) + quantity);
  });

  const orderItems = Array.from(requested, ([productId, quantity]) => {
    const product = products.find(item => Number(item.id) === productId);
    if (!product) throw new CommerceError('Uno de los productos del carrito ya no está disponible.');
    if (quantity > Number(product.stock || 0)) {
      throw new CommerceError(`No hay stock suficiente de ${product.name}.`);
    }
    return {
      productId: product.id,
      productName: product.name,
      image: product.image || 'default-image.png',
      storeId: product.storeId || 'store-1',
      listPrice: Number(product.price),
      unitPrice: calculatePrice(product.price, product.discount),
      discount: Number(product.discount || 0),
      quantity,
      total: calculatePrice(product.price, product.discount) * quantity
    };
  });

  const quantitiesByProduct = new Map(orderItems.map(item => [Number(item.productId), item.quantity]));
  const updatedProducts = products.map(product => {
    const quantity = quantitiesByProduct.get(Number(product.id));
    return quantity ? { ...product, stock: Number(product.stock || 0) - quantity } : product;
  });
  const purchase = {
    id: `${now}-${user.id}`,
    userId: user.id,
    items: orderItems,
    total: orderItems.reduce((sum, item) => sum + item.total, 0),
    createdAt: new Date(now).toISOString()
  };
  return { products: updatedProducts, purchases: [...purchases, purchase], purchase };
}

function visibleInventoryFor(products, user) {
  if (!user || !roleAtLeast(user.role, 'seller')) return [];
  if (user.role === 'admin') return products;
  return products.filter(product => (product.storeId || 'store-1') === user.storeId);
}

module.exports = {
  calculatePrice,
  toggleFavorite,
  purchaseProduct,
  addCartItem,
  updateCartItem,
  removeCartItem,
  cartItemsFor,
  purchaseCart,
  visibleInventoryFor,
  CommerceError
};
