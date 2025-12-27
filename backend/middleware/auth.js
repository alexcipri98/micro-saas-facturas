const jwt = require('jsonwebtoken');
const prisma = require('../services/prismaClient');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

/**
 * Middleware para verificar el token JWT
 */
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token requerido' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Token inválido' });
    console.log("✅ [authenticateToken] Token decodificado:", user);
    req.user = user;
    next(); // 👈 OBLIGATORIO para pasar a requireSameClientOrAdmin
  });
}

/**
 * Middleware para permitir solo admin
 */
function requireAdmin(req, res, next) {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ error: 'Solo administradores pueden realizar esta acción' });
}

/**
 * Middleware para restringir acceso a los datos de su propio cliente
 */
function requireSameClientOrAdmin(req, res, next) {
  console.log("➡️ [requireSameClientOrAdmin] req.user:", req.user);

  if (!req || !req.user) {
    console.error('❌ req.user es undefined dentro de requireSameClientOrAdmin');
    return res.status(500).json({ error: 'Middleware mal configurado' });
  }

  const user = req.user; // 👈 sin desestructurar

  if (user.role === 'admin') return next();

  if (!user.clientId) {
    return res.status(403).json({ error: 'Usuario sin cliente asignado' });
  }

  const clientIdFromRequest = parseInt(
    req.params?.clientId || req.query?.clientId || req.body?.clientId || '',
    10
  );

  if (clientIdFromRequest && clientIdFromRequest !== user.clientId) {
    return res.status(403).json({ error: 'Acceso no autorizado a este cliente' });
  }

  req.clientId = user.clientId;
  next();
}

module.exports = { authenticateToken, requireAdmin, requireSameClientOrAdmin };