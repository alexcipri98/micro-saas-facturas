const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');

const { authenticateToken, requireSameClientOrAdmin } = require('../middleware/auth');

/**
 * @swagger
 * tags:
 *   name: Invoices
 *   description: Gestión de facturas
 */

/**
 * @swagger
 * /api/invoices:
 *   get:
 *     summary: Listar facturas (opcionalmente por clientId)
 *     tags: [Invoices]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: clientId
 *         schema:
 *           type: integer
 *         description: Filtrar facturas por ID de cliente
 *     responses:
 *       200:
 *         description: Lista de facturas
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/Invoice'
 */
router.get('/', authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const invoices = await prisma.invoice.findMany({
      where: req.user.role === 'admin' ? {} : { clientId: req.clientId },
      orderBy: { createdAt: 'desc' }
    });
    res.json(invoices);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

/**
 * @swagger
 * /api/invoices/{id}:
 *   get:
 *     summary: Obtener factura por ID
 *     tags: [Invoices]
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
 *         description: Factura encontrada
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Invoice'
 *       404:
 *         description: Factura no encontrada
 */
router.get('/:id', authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
});

/**
 * @swagger
 * /api/invoices:
 *   post:
 *     summary: Crear una factura
 *     tags: [Invoices]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/Invoice'
 *     responses:
 *       201:
 *         description: Factura creada
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Invoice'
 *       400:
 *         description: Error de validación o cliente no encontrado
 */
router.post('/', express.json(), authenticateToken, async (req, res) => {
  const { clientId, proveedor, numeroFactura, fecha, importeTotal, iva, moneda, s3Url, extractedText, tipo } = req.body;
  try {
    const invoice = await prisma.invoice.create({
      data: {
        clientId: clientId ? parseInt(clientId, 10) : undefined,
        tipo: tipo || 'gasto', // 👈 Nuevo campo
        proveedor: proveedor || null,
        numeroFactura: numeroFactura || null,
        fecha: fecha ? new Date(fecha) : null,
        importeTotal: importeTotal !== undefined ? parseFloat(importeTotal) : null,
        iva: iva !== undefined ? parseFloat(iva) : null,
        moneda: moneda || 'EUR',
        s3Url: s3Url || null,
        extractedText: extractedText || null,
      },
    });
    res.status(201).json(invoice);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @swagger
 * /api/invoices/{id}:
 *   put:
 *     summary: Actualizar factura
 *     tags: [Invoices]
 *     security:
 *       - bearerAuth: []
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
 *             $ref: '#/components/schemas/Invoice'
 *     responses:
 *       200:
 *         description: Factura actualizada
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Invoice'
 *       400:
 *         description: Error de validación
 *       404:
 *         description: Factura no encontrada
 */
router.put('/:id', express.json(), authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const invoice = await prisma.invoice.update({ where: { id }, data: req.body });
    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @swagger
 * /api/invoices/{id}:
 *   delete:
 *     summary: Eliminar factura
 *     tags: [Invoices]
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
 *         description: Factura eliminada
 *       404:
 *         description: Factura no encontrada
 */
router.delete('/:id', authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    await prisma.invoice.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;