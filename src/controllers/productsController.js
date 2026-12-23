const repository = require('../services/mysqlRepository');

function normalizeProduct(product) {
	return {
		...product,
		storeId: product.storeId || 'store-1',
		stock: Number.isInteger(Number(product.stock)) ? Number(product.stock) : 0
	};
}

function canManageProduct(req, product) {
	return req.session.user.role === 'admin' ||
		(product.storeId || 'store-1') === req.session.user.storeId;
}

const controller = {
	index: async (req, res) => {
		res.set('Cache-Control', 'no-store');
		res.json({ products: (await repository.getProducts()).filter(product => product.name) });
	},

	detail: async (req, res) => {
		res.set('Cache-Control', 'no-store');
		const product = await repository.getProductById(req.params.id);
		if (!product) return res.sendStatus(404);
		res.json({ product });
	},

	store: async (req, res) => {
		const name = String(req.body.name || '').trim();
		const price = Number(req.body.price);
		const discount = Number(req.body.discount || 0);
		if (!name || !Number.isFinite(price) || price <= 0 || !Number.isFinite(discount) || discount < 0 || discount > 100) {
			return res.status(400).json({ message: 'Completá un nombre, un precio positivo y un descuento entre 0 y 100.' });
		}
		const product = normalizeProduct({
			name,
			price,
			discount,
			category: req.body.category === 'visited' ? 'visited' : 'in-sale',
			description: String(req.body.description || '').trim(),
			image: req.file ? req.file.filename : 'default-image.png',
			storeId: req.session.user.storeId,
			stock: Math.max(0, Number.parseInt(req.body.stock, 10) || 0)
		});
		const createdProduct = await repository.createProduct(product);
		res.status(201).json({ product: createdProduct });
	},

	edit: async (req, res) => {
		const product = await repository.getProductById(req.params.id);
		if (!product) return res.sendStatus(404);
		if (!canManageProduct(req, product)) return res.sendStatus(403);
		res.json({ product });
	},

	update: async (req, res) => {
		const id = req.params.id;
		const existingProduct = await repository.getProductById(id);
		if (!existingProduct) return res.sendStatus(404);
		if (!canManageProduct(req, existingProduct)) return res.sendStatus(403);
		const price = req.body.price === undefined || req.body.price === '' ? existingProduct.price : Number(req.body.price);
		const discount = req.body.discount === undefined || req.body.discount === '' ? existingProduct.discount : Number(req.body.discount);
		if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(discount) || discount < 0 || discount > 100) {
			return res.status(400).json({ message: 'El precio debe ser positivo y el descuento debe estar entre 0 y 100.' });
		}
		const product = normalizeProduct({
			...existingProduct,
			name: String(req.body.name || existingProduct.name).trim(),
			price,
			discount,
			category: req.body.category || existingProduct.category,
			description: String(req.body.description || existingProduct.description),
			image: req.file ? req.file.filename : existingProduct.image
		});
		const updatedProduct = await repository.updateProduct(id, product);
		res.json({ product: updatedProduct });
	},

	destroy: async (req, res) => {
		const product = await repository.getProductById(req.params.id);
		if (!product) return res.sendStatus(404);
		if (!canManageProduct(req, product)) return res.sendStatus(403);
		await repository.deleteProduct(req.params.id);
		res.json({ deleted: true });
	}
};

module.exports = controller;
