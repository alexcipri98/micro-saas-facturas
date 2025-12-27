const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');
const {
  authenticateToken,
  requireAdmin,
  requireSameClientOrAdmin,
} = require("../middleware/auth");
/**
 * @swagger
 * tags:
 *   name: Clients
 *   description: Gestión de clientes
 */

/**
 * @swagger
 * /clients:
 *   get:
 *     summary: Listar todos los clientes
 *     tags: [Clients]
 *     responses:
 *       200:
 *         description: Lista de clientes
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Client'
 */
router.get('/', authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const clients = await prisma.client.findMany({
      where: req.user.role === 'admin' ? {} : { id: req.clientId }
    });
    res.json(clients);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});

/**
 * @swagger
 * /clients/{id}:
 *   get:
 *     summary: Obtener cliente por ID
 *     tags: [Clients]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Cliente encontrado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Client'
 *       404:
 *         description: Cliente no encontrado
 */
router.get('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const client = await prisma.client.findUnique({ where: { id } });
    if (!client) return res.status(404).json({ error: 'Client not found' });
    res.json(client);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch client' });
  }
});

/**
 * @swagger
 * /clients:
 *   post:
 *     summary: Crear un cliente
 *     tags: [Clients]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *               alias:
 *                 type: string
 *               domain:
 *                 type: string
 *     responses:
 *       201:
 *         description: Cliente creado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Client'
 *       400:
 *         description: Error de validación o email/alias duplicado
 */
router.post('/', express.json(), async (req, res) => {
  const { name, email, alias, domain } = req.body;
  try {
    const client = await prisma.client.create({ data: { name, email, alias, domain } });
    res.status(201).json(client);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @swagger
 * /clients/{id}:
 *   put:
 *     summary: Actualizar cliente
 *     tags: [Clients]
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *               alias:
 *                 type: string
 *               domain:
 *                 type: string
 *     responses:
 *       200:
 *         description: Cliente actualizado
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Client'
 *       400:
 *         description: Error de validación
 *       404:
 *         description: Cliente no encontrado
 */
router.put('/:id', express.json(), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const client = await prisma.client.update({ where: { id }, data: req.body });
    res.json(client);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @swagger
 * /clients/{id}/close:
 *   post:
 *     summary: Cerrar cuenta (cancelar suscripción)
 *     description: >
 *       Cancela la cuenta del cliente.  
 *       Se detienen los cobros y el usuario no podrá acceder,
 *       pero los datos se conservan.
 *     tags: [Clients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Cuenta cerrada correctamente
 *       403:
 *         description: No autorizado
 *       404:
 *         description: Cliente no encontrado
 */
router.post("/:id/close", authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  const id = Number(req.params.id);

  try {
    await prisma.client.update({
      where: { id },
      data: {
        subscriptionStatus: "CANCELED",
        canceledAt: new Date(),
      },
    });

    res.json({ message: "Cuenta cerrada correctamente" });
  } catch (err) {
    console.error("❌ Error cerrando cuenta:", err);
    res.status(500).json({ error: "No se pudo cerrar la cuenta" });
  }
});

/**
 * @swagger
 * /clients/{id}:
 *   delete:
 *     summary: Eliminar cliente definitivamente
 *     description: >
 *       Elimina de forma permanente la cuenta del cliente.
 *       Acción irreversible (GDPR).
 *     tags: [Clients]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       204:
 *         description: Cliente eliminado definitivamente
 *       403:
 *         description: No autorizado
 *       404:
 *         description: Cliente no encontrado
 */
router.delete("/:id", authenticateToken, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);

  try {
    await prisma.client.update({
      where: { id },
      data: {
        subscriptionStatus: "CANCELED",
        canceledAt: new Date(),
        deletedAt: new Date(),
      },
    });

    res.status(204).end();
  } catch (err) {
    console.error("❌ Error eliminando cliente:", err);
    res.status(500).json({ error: "No se pudo eliminar el cliente" });
  }
});

module.exports = router;
