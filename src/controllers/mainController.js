const repository = require('../services/mysqlRepository');

const controller = {
	index: async (req, res) => {
		const products = (await repository.getProducts()).filter(product => product.name);
		const visitedProducts = products.filter(product => product.category === 'visited');
		const saleProducts = products.filter(product => product.category === 'in-sale');
		res.json({ visitedProducts, saleProducts });
	},

	search: async (req, res) => {
		const search = String(req.query.keywords || '').trim();
		const needle = search.toLocaleLowerCase('es-AR');
		const filteredProducts = (await repository.getProducts()).filter(product =>
			product.name && product.name.toLocaleLowerCase('es-AR').includes(needle)
		);
		res.json({ filteredProducts, search });
	},
};

module.exports = controller;
