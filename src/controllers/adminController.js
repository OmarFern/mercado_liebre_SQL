const crypto = require('crypto');
const repository = require('../services/mysqlRepository');
const { hashPassword, validateRegistration } = require('../services/authService');

const validRoles = ['customer', 'seller', 'supervisor', 'admin'];

function getStoreCoordinates(body) {
  const rawLatitude = body.latitude == null ? '' : String(body.latitude).trim();
  const rawLongitude = body.longitude == null ? '' : String(body.longitude).trim();
  const latitude = Number(rawLatitude);
  const longitude = Number(rawLongitude);
  if (!rawLatitude || !rawLongitude ||
      !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return null;
  }
  return { latitude, longitude };
}

async function bootstrapAdmin() {
  const email = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !password || await repository.getUserByEmail(email)) return;
  const errors = validateRegistration({ email, password, confirmPassword: password });
  if (errors.length) throw new Error(`Credenciales iniciales inválidas: ${errors.join(' ')}`);
  await repository.createUser({
    id: crypto.randomUUID(),
    email,
    passwordHash: hashPassword(password),
    role: 'admin',
    storeId: 'store-1',
    createdAt: new Date().toISOString()
  });
}

async function listUsers(req, res) {
  const [stores, users] = await Promise.all([repository.getStores(), repository.getUsers()]);
  res.json({
    users: users.map(user => ({
      id: user.id,
      email: user.email,
      role: user.role,
      storeId: user.storeId
    })),
    stores,
    roles: validRoles
  });
}

async function updateUser(req, res) {
  const user = await repository.getUserById(req.params.id);
  const store = await repository.getStoreById(req.body.storeId);
  if (!user || !validRoles.includes(req.body.role) || !store) {
    return res.status(400).json({ message: 'El usuario, el rol o la tienda seleccionada no son válidos.' });
  }
  await repository.updateUserRoleAndStore(user.id, req.body.role, req.body.storeId);
  res.json({ updated: true });
}

async function createStore(req, res) {
  const name = String(req.body.name || '').trim();
  const address = String(req.body.address || '').trim();
  const description = String(req.body.description || '').trim();
  const coordinates = getStoreCoordinates(req.body);
  if (!name || !address || !description || !coordinates) {
    return res.status(400).json({
      message: 'Completá el nombre, la dirección, la descripción y coordenadas válidas (latitud de -90 a 90 y longitud de -180 a 180).'
    });
  }
  const stores = await repository.getStores();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tienda';
  let id = slug;
  let suffix = 2;
  while (stores.some(store => store.id === id)) id = `${slug}-${suffix++}`;
  const store = { id, name, address, description, ...coordinates };
  await repository.createStore(store);
  res.status(201).json({ store });
}

async function updateStore(req, res) {
  const name = String(req.body.name || '').trim();
  const address = String(req.body.address || '').trim();
  const description = String(req.body.description || '').trim();
  const coordinates = getStoreCoordinates(req.body);
  const store = await repository.getStoreById(req.params.id);
  if (!store || !name || !address || !description || !coordinates) {
    return res.status(400).json({
      message: 'Verificá que la sucursal exista y completá todos los campos con coordenadas válidas (latitud de -90 a 90 y longitud de -180 a 180).'
    });
  }
  const updatedStore = { ...store, name, address, description, ...coordinates };
  await repository.updateStore(store.id, updatedStore);
  res.json({ store: updatedStore });
}

module.exports = { bootstrapAdmin, listUsers, updateUser, createStore, updateStore };
