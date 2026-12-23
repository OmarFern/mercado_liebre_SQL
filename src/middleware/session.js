const crypto = require('crypto');
const { roleAtLeast } = require('../services/authService');

const sessions = new Map();
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET es obligatorio en producción.');
}
const secret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function sign(id) {
  return crypto.createHmac('sha256', secret).update(id).digest('hex');
}

function parseCookie(header, name) {
  const entry = (header || '').split(';').map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : '';
}

function appendCookie(res, cookie) {
  const current = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', current ? [].concat(current, cookie) : cookie);
}

function sessionMiddleware(req, res, next) {
  let token = parseCookie(req.headers.cookie, 'ml_session');
  let id = '';
  let session = null;
  if (token) {
    const separator = token.lastIndexOf('.');
    if (separator > 0) {
      id = token.slice(0, separator);
      const signature = token.slice(separator + 1);
      const expected = Buffer.from(sign(id));
      const received = Buffer.from(signature);
      if (expected.length === received.length && crypto.timingSafeEqual(expected, received)) {
        session = sessions.get(id);
        if (session && session.expiresAt <= Date.now()) {
          sessions.delete(id);
          session = null;
        }
      }
    }
  }
  if (!session) {
    id = crypto.randomBytes(24).toString('hex');
    session = { favorites: [], expiresAt: Date.now() + sessionLifetime };
    sessions.set(id, session);
    appendCookie(res, `ml_session=${encodeURIComponent(`${id}.${sign(id)}`)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetime / 1000}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  } else {
    session.expiresAt = Date.now() + sessionLifetime;
  }
  req.session = session;
  req.regenerateSession = () => {
    const cart = req.session.cart;
    sessions.delete(id);
    id = crypto.randomBytes(24).toString('hex');
    req.session = { favorites: [], expiresAt: Date.now() + sessionLifetime };
    if (cart) req.session.cart = cart;
    sessions.set(id, req.session);
    appendCookie(res, `ml_session=${encodeURIComponent(`${id}.${sign(id)}`)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetime / 1000}${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`);
  };
  res.locals.currentUser = session.user || null;
  res.locals.cartCount = (session.cart || []).reduce((total, item) => total + Number(item.quantity || 0), 0);
  next();
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ message: 'Iniciá sesión para continuar.' });
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user) return res.status(401).json({ message: 'Iniciá sesión para continuar.' });
    if (!roleAtLeast(req.session.user.role, role)) {
      return res.status(403).json({ message: 'Tu cuenta no tiene permisos para acceder a esta sección.' });
    }
    next();
  };
}

module.exports = { sessionMiddleware, requireAuth, requireRole };
