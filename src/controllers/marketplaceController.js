const crypto = require('crypto');
const repository = require('../services/mysqlRepository');
const generateReceiptPdf = require('../services/receiptPdfService');
const {
  toggleFavorite,
  addCartItem,
  updateCartItem,
  removeCartItem,
  cartItemsFor,
  visibleInventoryFor,
  CommerceError
} = require('../services/commerceService');

async function storesWithMapLinks() {
  return (await repository.getStores()).map(store => {
    const latitude = Number(store.latitude);
    const longitude = Number(store.longitude);
    const hasCoordinates = store.latitude != null && String(store.latitude).trim() !== '' &&
      store.longitude != null && String(store.longitude).trim() !== '' &&
      Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
      Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
    if (!hasCoordinates) return { ...store, mapUrl: '', externalMapUrl: '' };
    const bbox = [
      (longitude - 0.007).toFixed(6),
      (latitude - 0.005).toFixed(6),
      (longitude + 0.007).toFixed(6),
      (latitude + 0.005).toFixed(6)
    ].join(',');
    const mapQuery = new URLSearchParams({
      bbox,
      layer: 'mapnik',
      marker: `${latitude},${longitude}`
    });
    return {
      ...store,
      mapUrl: `https://www.openstreetmap.org/export/embed.html?${mapQuery}`,
      externalMapUrl: `https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=16/${latitude}/${longitude}`
    };
  });
}

async function products() {
  return (await repository.getProducts())
    .filter(product => product.name && Number.isFinite(Number(product.price)))
    .map(product => ({
      ...product,
      storeId: product.storeId || 'store-1',
      stock: Number.isInteger(Number(product.stock)) ? Number(product.stock) : 0
    }));
}

async function renderCart(req, res, status = 200, error = '', notice = '') {
  res.set('Cache-Control', 'no-store');
  const items = cartItemsFor(await products(), req.session.cart || []);
  res.status(status).json({
    items,
    total: items.reduce((sum, item) => sum + item.total, 0),
    error,
    notice
  });
}

const controller = {
  offers: async (req, res) => {
    const saleProducts = (await products()).filter(product =>
      product.category === 'in-sale' && Number(product.discount) > 0
    );
    res.json({ products: saleProducts });
  },

  stores: async (req, res) => res.json({ stores: await storesWithMapLinks() }),

  help: (req, res) => res.json({ ok: true }),

  location: async (req, res) => res.json({ stores: await storesWithMapLinks() }),

  favorites: async (req, res) => {
    const ids = req.session.favorites || [];
    res.json({ products: (await products()).filter(product => ids.includes(Number(product.id))) });
  },

  toggleFavorite: async (req, res) => {
    const id = Number(req.params.id);
    if (!(await products()).some(product => Number(product.id) === id)) return res.sendStatus(404);
    req.session.favorites = toggleFavorite(req.session.favorites || [], id);
    res.json({ favorites: req.session.favorites });
  },

  cart: async (req, res) => renderCart(req, res),

  addCartItem: async (req, res) => {
    const currentProducts = await products();
    try {
      req.session.cart = addCartItem({
        cart: req.session.cart || [],
        products: currentProducts,
        productId: req.params.id,
        quantity: req.body.quantity || 1
      });
      return renderCart(req, res, 200, '', 'Producto agregado al carrito.');
    } catch (error) {
      if (!(error instanceof CommerceError)) throw error;
      return renderCart(req, res, 409, error.message);
    }
  },

  updateCartItem: async (req, res) => {
    const currentProducts = await products();
    try {
      req.session.cart = updateCartItem({
        cart: req.session.cart || [],
        products: currentProducts,
        productId: req.params.id,
        quantity: req.body.quantity
      });
      return renderCart(req, res);
    } catch (error) {
      if (!(error instanceof CommerceError)) throw error;
      return renderCart(req, res, 409, error.message);
    }
  },

  removeCartItem: async (req, res) => {
    req.session.cart = removeCartItem(req.session.cart || [], req.params.id);
    await renderCart(req, res);
  },

  checkout: async (req, res) => {
    try {
      const createdAt = new Date().toISOString();
      await repository.createPurchase({
        user: req.session.user,
        items: req.session.cart || [],
        createdAt,
        id: `${Date.now()}-${req.session.user.id}-${crypto.randomUUID()}`
      });
      req.session.cart = [];
      res.json({ ok: true });
    } catch (error) {
      if (!(error instanceof CommerceError)) throw error;
      await renderCart(req, res, 409, error.message);
    }
  },

  purchases: async (req, res) => {
    const currentProducts = await repository.getProducts();
    const userPurchases = await repository.getPurchasesForUser(req.session.user.id);
    res.json({
      purchases: userPurchases.map(purchase => ({
        ...purchase,
        items: purchase.items.map(item => {
          const product = currentProducts.find(candidate => Number(candidate.id) === Number(item.productId));
          return {
            ...item,
            productName: item.productName || product && product.name || 'Producto',
            image: item.image || product && product.image || 'default-image.png',
            quantity: Number(item.quantity) || 1,
            total: Number(item.total != null ? item.total : purchase.total)
          };
        })
      }))
    });
  },

  downloadReceipt: async (req, res, next) => {
    const purchase = await repository.getPurchaseForUser(req.params.id, req.session.user.id);
    if (!purchase) return res.sendStatus(404);

    try {
      const user = await repository.getUserById(req.session.user.id) || req.session.user;
      const stores = await repository.getStores();
      const pdf = await generateReceiptPdf({ purchase, user, stores });
      const safeId = String(purchase.id).replace(/[^a-zA-Z0-9_-]/g, '');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="comprobante-${safeId}.pdf"`);
      res.send(pdf);
    } catch (error) {
      next(error);
    }
  },

  inventory: async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const inventory = visibleInventoryFor(await products(), req.session.user);
    const updatedProduct = inventory.find(product => Number(product.id) === Number(req.query.updated));
    res.json({
      products: inventory,
      notice: updatedProduct
        ? `Stock actualizado: ${updatedProduct.name} ahora tiene ${updatedProduct.stock} unidades.`
        : ''
    });
  },

  updateStock: async (req, res) => {
    const inventory = visibleInventoryFor(await products(), req.session.user);
    const id = Number(req.params.id);
    const rawStock = req.body.stock == null ? '' : String(req.body.stock).trim();
    const stock = Number(rawStock);
    if (!inventory.some(product => Number(product.id) === id) || !rawStock || !Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({
        message: 'Verificá que el producto pertenezca a tu tienda y que el stock sea un número entero no negativo.'
      });
    }
    const product = await repository.updateProductStock(id, stock);
    res.json({ updated: true, product });
  }
};

module.exports = controller;
