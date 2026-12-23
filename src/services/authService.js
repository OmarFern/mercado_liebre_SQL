const crypto = require('crypto');

const roles = ['customer', 'seller', 'supervisor', 'admin'];

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPassword(password, encoded) {
  if (typeof encoded !== 'string') return false;
  const [algorithm, salt, storedHash] = encoded.split('$');
  if (algorithm !== 'scrypt' || !salt || !storedHash) return false;
  const actualHash = crypto.scryptSync(password, salt, 64);
  const expectedHash = Buffer.from(storedHash, 'hex');
  return actualHash.length === expectedHash.length && crypto.timingSafeEqual(actualHash, expectedHash);
}

function validateRegistration({ email, password, confirmPassword }) {
  const errors = [];
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    errors.push('Ingresá un correo electrónico válido.');
  }
  if (typeof password !== 'string' || password.length < 10 || password.length > 128 ||
      !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/[0-9]/.test(password)) {
    errors.push('La contraseña debe tener entre 10 y 128 caracteres, e incluir mayúscula, minúscula y número.');
  }
  if (password !== confirmPassword) errors.push('Las contraseñas no coinciden.');
  return errors;
}

function roleAtLeast(role, requiredRole) {
  return roles.indexOf(role) >= roles.indexOf(requiredRole) && roles.includes(role) && roles.includes(requiredRole);
}

function createResetToken(now = Date.now()) {
  const token = crypto.randomBytes(32).toString('hex');
  return {
    token,
    tokenHash: crypto.createHash('sha256').update(token).digest('hex'),
    expiresAt: now + 60 * 60 * 1000,
    used: false
  };
}

function consumeResetToken(reset, token, now = Date.now()) {
  if (!reset || reset.used || !token || typeof reset.tokenHash !== 'string' ||
      !Number.isFinite(reset.expiresAt) || now > reset.expiresAt) return false;
  const candidate = crypto.createHash('sha256').update(token).digest();
  const expected = Buffer.from(reset.tokenHash, 'hex');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

module.exports = {
  hashPassword,
  verifyPassword,
  validateRegistration,
  roleAtLeast,
  createResetToken,
  consumeResetToken
};
