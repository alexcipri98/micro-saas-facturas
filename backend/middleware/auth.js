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
    req.user = user;
    next();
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
  const { user } = req;

  // Si es admin → acceso completo
  if (user.role === 'admin') return next();

  // Si no tiene clientId asignado → no puede acceder
  if (!user.clientId) {
    return res.status(403).json({ error: 'Usuario sin cliente asignado' });
  }

  // Buscar clientId en la request
  const clientIdFromRequest = parseInt(
    req.params.clientId || req.query.clientId || req.body.clientId,
    10
  );

  // Si la petición hace referencia a otro clientId → prohibido
  if (clientIdFromRequest && clientIdFromRequest !== user.clientId) {
    return res.status(403).json({ error: 'Acceso no autorizado a este cliente' });
  }

  // Guardar clientId en req para usar en las consultas
  req.clientId = user.clientId;
  next();
}

module.exports = { authenticateToken, requireAdmin, requireSameClientOrAdmin };