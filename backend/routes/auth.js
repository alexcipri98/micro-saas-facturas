const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../services/prismaClient');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

/**
 * @api {post} /api/auth/login Iniciar sesión (login)
 * @apiDescription Autentica a un usuario y devuelve un JWT para usar en las siguientes peticiones protegidas.
 * @apiBody {String} email Email del usuario
 * @apiBody {String} password Contraseña del usuario
 * @apiExample {curl} Ejemplo de uso:
 *     curl -X POST http://localhost:3001/api/auth/login \
 *       -H "Content-Type: application/json" \
 *       -d '{
 *         "email": "usuario@ejemplo.com",
 *         "password": "tu_contraseña"
 *       }'
 * @apiSuccess {String} token JWT válido para autenticación
 * @apiSuccess {Object} user Datos del usuario autenticado (id, email, role, clientId)
 * @apiError {Object} 401 Credenciales inválidas
 * @apiSuccessExample {json} Respuesta exitosa:
 *     HTTP/1.1 200 OK
 *     {
 *       "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6...",
 *       "user": {
 *         "id": 1,
 *         "email": "usuario@ejemplo.com",
 *         "role": "admin",
 *         "clientId": null
 *       }
 *     }
 */
// Login endpoint
router.post('/login', express.json(), async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email y contraseña requeridos' });
  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(401).json({ error: 'Credenciales inválidas' });
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Credenciales inválidas' });
    // Generar token
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role, clientId: user.clientId }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, email: user.email, role: user.role, clientId: user.clientId } });
  } catch (err) {
    res.status(500).json({ error: 'Error en login' });
  }
});

// Registro de usuario (solo admin)
router.post('/register', express.json(), authenticateToken, requireAdmin, async (req, res) => {
  const { email, password, role, clientId } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email y contraseña requeridos' });
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(400).json({ error: 'El email ya está registrado' });
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        role: role || 'user',
        clientId: clientId || null
      }
    });
    res.status(201).json({ id: user.id, email: user.email, role: user.role, clientId: user.clientId });
  } catch (err) {
    res.status(500).json({ error: 'Error en registro' });
  }
});

module.exports = router;
