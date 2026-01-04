const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');

/**
 * @swagger
 * tags:
 *   name: Logs
 *   description: Registro de logs del frontend
 */

/**
 * @swagger
 * /logs/frontend:
 *   post:
 *     summary: Registrar un error del frontend
 *     description: |
 *       Endpoint interno para registrar errores JavaScript del frontend.
 *       Se utiliza para capturar errores globales, promesas rechazadas y fallos de red.
 *       **No requiere autenticación** y nunca devuelve errores críticos al cliente.
 *     tags: [Logs]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - message
 *             properties:
 *               level:
 *                 type: string
 *                 description: Nivel del log
 *                 enum: [error, warning, info]
 *                 example: error
 *               message:
 *                 type: string
 *                 description: Mensaje del error
 *                 example: "TypeError: Cannot read property 'foo' of undefined"
 *               stack:
 *                 type: string
 *                 description: Stack trace del error (si existe)
 *                 example: "TypeError at main.js:42:13"
 *               url:
 *                 type: string
 *                 description: URL donde ocurrió el error
 *                 example: "https://facturalix.com/dashboard.html"
 *               userAgent:
 *                 type: string
 *                 description: User-Agent del navegador
 *                 example: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"
 *               metadata:
 *                 type: object
 *                 description: Información adicional del contexto del error
 *                 example:
 *                   type: "unhandled_promise"
 *                   filename: "main.js"
 *                   lineno: 42
 *     responses:
 *       204:
 *         description: Log registrado correctamente (sin contenido)
 *       400:
 *         description: Payload inválido
 */
router.post("/frontend", async (req, res) => {
  try {
    const {
      level = "error",
      message,
      stack,
      url,
      userAgent,
      metadata,
    } = req.body;

    // ⛔ filtrar para no coger basura
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "Invalid log payload" });
    }

    await prisma.frontendLog.create({
      data: {
        level,
        message,
        stack,
        url,
        userAgent,
        metadata,
      },
    });

    // ⚠️ No devolver info sensible al frontend
    res.status(204).send();
  } catch (err) {
    // ❌ MUY IMPORTANTE: no romper nunca el frontend
    console.error("❌ Error saving frontend log:", err);
    res.status(204).send();
  }
});

module.exports = router;