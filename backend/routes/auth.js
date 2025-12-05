const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../services/prismaClient');
const { authenticateToken, requireAdmin } = require('../middleware/auth');
const crypto = require("crypto");
const { sendPasswordResetEmail } = require("../services/emailService");

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'supersecret';

/**
 * @swagger
 * tags:
 *   name: Auth
 *   description: Autenticación (login/registro)
 */

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Iniciar sesión
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Token y datos del usuario
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 token:
 *                   type: string
 *                 user:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: integer
 *                     email:
 *                       type: string
 *                     role:
 *                       type: string
 *                     clientId:
 *                       type: integer
 */
router.post('/login', express.json(), async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email y contraseña requeridos' });

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(401).json({ error: 'Credenciales inválidas' });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Credenciales inválidas' });

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, clientId: user.clientId },
      JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: { id: user.id, email: user.email, role: user.role, clientId: user.clientId },
    });
  } catch (err) {
    console.error('❌ Error en login:', err);
    res.status(500).json({ error: 'Error en login' });
  }
});

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Registrar un nuevo usuario (solo admin)
 *     tags: [Auth]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *               role:
 *                 type: string
 *               clientId:
 *                 type: integer
 *     responses:
 *       201:
 *         description: Usuario creado
 *       400:
 *         description: Email ya registrado o datos inválidos
 */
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
        clientId: clientId || null,
      },
    });

    res.status(201).json({
      id: user.id,
      email: user.email,
      role: user.role,
      clientId: user.clientId,
    });
  } catch (err) {
    console.error('❌ Error en registro:', err);
    res.status(500).json({ error: 'Error en registro' });
  }
});

/**
 * @swagger
 * /api/auth/forgot-password:
 *   post:
 *     summary: Enviar enlace para restablecer la contraseña
 *     description: Envía un correo electrónico al usuario con un enlace temporal para restablecer su contraseña. El enlace caduca en 30 minutos.
 *     tags: [Auth]
 */
router.post("/forgot-password", express.json(), async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "El email es obligatorio." });

  try {
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(404).json({ error: "No existe usuario con ese email." });

    const token = crypto.randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + 1000 * 60 * 30); // 30 min

    await prisma.passwordReset.create({
      data: { token, userId: user.id, expiresAt },
    });

    const FRONTEND_BASE_URL = process.env.FRONTEND_BASE_URL || "http://127.0.0.1:5500/public";
    const link = `${FRONTEND_BASE_URL}/restablecer.html?token=${token}`;

    await sendPasswordResetEmail(email, link);

    res.json({ message: "Correo de recuperación enviado." });
  } catch (err) {
    console.error("❌ Error en forgot-password:", err);
    res.status(500).json({ error: "Error interno al generar el enlace de recuperación." });
  }
});

/**
 * @swagger
 * /api/auth/reset-password:
 *   post:
 *     summary: Restablecer la contraseña del usuario
 *     description: Permite actualizar la contraseña de un usuario a partir de un token de recuperación válido y no caducado.
 *     tags: [Auth]
 */
router.post('/reset-password', express.json(), async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) return res.status(400).json({ error: 'Datos incompletos.' });

  try {
    const record = await prisma.passwordReset.findUnique({ where: { token } });
    if (!record || record.expiresAt < new Date()) {
      return res.status(400).json({ error: 'Token inválido o caducado.' });
    }

    const hashed = await bcrypt.hash(password, 10);
    await prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash: hashed },
    });

    await prisma.passwordReset.delete({ where: { token } });

    res.json({ message: 'Contraseña actualizada correctamente.' });
  } catch (err) {
    console.error('❌ Error al restablecer contraseña:', err);
    res.status(500).json({ error: 'Error interno al restablecer la contraseña.' });
  }
});

module.exports = router;