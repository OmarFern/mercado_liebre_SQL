// ************ Require's ************
const express = require('express');
const path = require('path');
const fs = require('fs');
const { sessionMiddleware } = require('./middleware/session');
const adminController = require('./controllers/adminController');
const { initializeDatabase } = require('./services/database');

// ************ express() - (don't touch) ************
const app = express();

// ************ Middlewares - (don't touch) ************
app.use(express.static(path.join(__dirname, '../public')));  // Necesario para los archivos estáticos en el folder /public
app.use(express.urlencoded({ extended: false })); // Para poder leer el body
app.use(express.json()); // Para poder leer el body
app.use(sessionMiddleware);
app.get('/healthz', (req, res) => res.status(200).json({ status: 'ok' }));

// ************ Route System require and use() - (don't touch) ************
const mainRouter = require('./routes/main'); // Rutas main
const productsRouter = require('./routes/products'); // Rutas /products
const accountsRouter = require('./routes/accounts');
const marketplaceRouter = require('./routes/marketplace');
const adminRouter = require('./routes/admin');

app.locals.databaseReady = initializeDatabase().then(() => adminController.bootstrapAdmin());
app.use('/api', mainRouter);
app.use('/api/auth', accountsRouter);
app.use('/api', marketplaceRouter);
app.use('/api/admin', adminRouter);
app.use('/api/products', productsRouter);
app.use('/api', (req, res) => res.status(404).json({ message: 'Recurso API no encontrado.' }));
app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).json({ message: 'Error interno del servidor.' });
});

const clientBuildPath = path.join(__dirname, '../dist');
app.use(express.static(clientBuildPath));
app.get('*', (req, res) => {
  const clientIndex = path.join(clientBuildPath, 'index.html');
  if (!fs.existsSync(clientIndex)) {
    return res.status(503).send('La aplicación React no está compilada. Ejecutá npm run build.');
  }
  res.sendFile(clientIndex);
});

// ************ Set the server to listen - (don't touch) ************
if (require.main === module) {
  const port = Number(process.env.PORT || 3012);
  app.locals.databaseReady.then(() => {
    app.listen(port, () => console.log(`Servidor funcionando en http://localhost:${port}`));
  }).catch(error => {
    console.error('No se pudo iniciar la aplicación:', error);
    process.exitCode = 1;
  });
}

module.exports = app;