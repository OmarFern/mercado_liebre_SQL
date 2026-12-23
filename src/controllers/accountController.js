const crypto = require('crypto');
const repository = require('../services/mysqlRepository');
const {
  hashPassword,
  verifyPassword,
  validateRegistration,
  createResetToken,
  consumeResetToken
} = require('../services/authService');

const loginAttempts = new Map();
const maxAttempts = 10;
const attemptWindow = 15 * 60 * 1000;

function safeUser(user) {
  return { id: user.id, email: user.email, role: user.role, storeId: user.storeId || 'store-1' };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function profileFor(user) {
  return user.profile || {};
}

const controller = {
  register: async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const errors = validateRegistration(req.body);
    if (await repository.getUserByEmail(email)) errors.push('Ya existe una cuenta con ese correo.');
    if (errors.length) return res.status(400).json({ errors });

    const user = {
      id: crypto.randomUUID(),
      email,
      passwordHash: hashPassword(req.body.password),
      role: 'customer',
      storeId: 'store-1',
      createdAt: new Date().toISOString()
    };
    try {
      await repository.createUser(user);
    } catch (error) {
      if (error.code !== 'ER_DUP_ENTRY') throw error;
      return res.status(400).json({ errors: ['Ya existe una cuenta con ese correo.'] });
    }
    req.regenerateSession();
    req.session.user = safeUser(user);
    return res.status(201).json({ user: req.session.user });
  },

  profile: async (req, res) => {
    const user = await repository.getUserById(req.session.user.id);
    if (!user) return res.sendStatus(404);
    res.json({ profile: profileFor(user) });
  },

  updateProfile: async (req, res) => {
    const user = await repository.getUserById(req.session.user.id);
    if (!user) return res.sendStatus(404);
    if (req.body.action === 'skip') return res.json({ skipped: true });

    const fullName = String(req.body.fullName || '').trim();
    const rawDni = String(req.body.dni || '').trim();
    const dni = rawDni.replace(/\D/g, '');
    const recoveryEmail = normalizeEmail(req.body.recoveryEmail);
    const phone = String(req.body.phone || '').trim();
    const address = String(req.body.address || '').trim();
    const receiveOffers = req.body.receiveOffers === true || req.body.receiveOffers === 'on';
    const errors = [];

    if (fullName.length > 120) errors.push('El nombre no puede superar los 120 caracteres.');
    if (rawDni && !/^\d{7,8}$/.test(dni)) errors.push('El DNI debe tener 7 u 8 números.');
    if (recoveryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
      errors.push('Ingresá un correo de recuperación válido.');
    }
    if (recoveryEmail && await repository.recoveryEmailInUse(recoveryEmail, user.id)) {
      errors.push('Ese correo de recuperación ya está asociado a otra cuenta.');
    }
    if (phone && !/^[+0-9().\s-]{7,30}$/.test(phone)) {
      errors.push('Ingresá un teléfono válido (de 7 a 30 caracteres).');
    }
    if (address.length > 200) errors.push('La ubicación/domicilio no puede superar los 200 caracteres.');
    if (errors.length) return res.status(400).json({ errors });

    const profile = { fullName, dni, recoveryEmail, phone, address, receiveOffers };
    if (receiveOffers) profile.offersConsentAt = new Date().toISOString();
    user.profile = profile;
    await repository.updateUser(user);
    res.json({ profile });
  },

  login: async (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const recentAttempts = (loginAttempts.get(ip) || []).filter(timestamp => Date.now() - timestamp < attemptWindow);
    if (recentAttempts.length >= maxAttempts) {
      loginAttempts.set(ip, recentAttempts);
      return res.status(429).json({ errors: ['Demasiados intentos. Esperá unos minutos e intentá nuevamente.'] });
    }

    const email = normalizeEmail(req.body.email);
    const user = await repository.getUserByEmail(email);
    if (!user || !verifyPassword(String(req.body.password || ''), user.passwordHash)) {
      recentAttempts.push(Date.now());
      loginAttempts.set(ip, recentAttempts);
      return res.status(401).json({ errors: ['Correo o contraseña incorrectos.'] });
    }

    loginAttempts.delete(ip);
    req.regenerateSession();
    req.session.user = safeUser(user);
    res.json({ user: req.session.user });
  },

  logout: (req, res) => {
    req.session.cart = [];
    req.regenerateSession();
    res.json({ ok: true });
  },

  forgot: async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const user = await repository.getUserByRecoveryEmail(email);
    let resetLink = '';
    if (user) {
      const reset = createResetToken();
      user.resetTokenHash = reset.tokenHash;
      user.resetExpiresAt = reset.expiresAt;
      await repository.updateUser(user);
      if (process.env.NODE_ENV !== 'production') {
        resetLink = `/auth/reset?token=${encodeURIComponent(reset.token)}`;
      }
    }
    res.json({
      notice: 'Si el correo está registrado, recibirás instrucciones para recuperar tu cuenta.',
      resetLink
    });
  },

  reset: async (req, res) => {
    const users = await repository.getUsers();
    const token = String(req.body.token || '');
    const user = users.find(item => consumeResetToken({
      tokenHash: item.resetTokenHash,
      expiresAt: item.resetExpiresAt
    }, token));
    const errors = validateRegistration({
      email: user ? user.email : '',
      password: req.body.password,
      confirmPassword: req.body.confirmPassword
    }).filter(error => !error.startsWith('Ingresá un correo'));
    if (!user) errors.unshift('El enlace no es válido o venció. Solicitá uno nuevo.');
    if (errors.length) return res.status(400).json({ errors });

    user.passwordHash = hashPassword(req.body.password);
    delete user.resetTokenHash;
    delete user.resetExpiresAt;
    await repository.updateUser(user);
    res.json({ updated: true });
  }
};

module.exports = controller;
