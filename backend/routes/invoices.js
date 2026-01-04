const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');
const { sendPlanLimitReachedEmail } = require('../services/emailService');

const { authenticateToken, requireSameClientOrAdmin } = require('../middleware/auth');

/**
 * @swagger
 * /invoices/{id}/download:
 *   get:
 *     summary: Obtener un enlace temporal (URL firmada) para descargar la factura desde S3
 *     tags: [Invoices]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - name: id
 *         in: path
 *         required: true
 *         schema:
 *           type: integer
 *         description: ID de la factura
 *     responses:
 *       200:
 *         description: URL firmada generada correctamente
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 url:
 *                   type: string
 *                   example: https://micro-saas-facturas.s3.eu-west-1.amazonaws.com/uploads/archivo.pdf
 *       404:
 *         description: Factura no encontrada
 *       500:
 *         description: Error generando el enlace
 */
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

// 🔹 Tabla de límites mensuales
const PLAN_LIMITS = {
  FREE_TRIAL: 20,
  BASIC: 50,
  PREMIUM: 200,
  UNLIMITED: Infinity,
};

// 🔹 Helper: verificar si el cliente alcanzó su límite mensual
async function checkInvoiceLimit(clientId) {
  const client = await prisma.client.findUnique({
    where: { id: clientId },
    select: { plan: true },
  });

  if (!client) throw new Error("Cliente no encontrado.");

  const limit = PLAN_LIMITS[client.plan] ?? 0;
  if (limit === Infinity) return { allowed: true };

  // Contar facturas del mes actual
  const startOfMonth = new Date();
  startOfMonth.setDate(1);
  startOfMonth.setHours(0, 0, 0, 0);

  const count = await prisma.invoice.count({
    where: {
      clientId,
      createdAt: { gte: startOfMonth },
    },
  });

  if (count >= limit) {
    return {
      allowed: false,
      plan: client.plan,
      current: count,
      limit,
    };
  }

  return { allowed: true, plan: client.plan, current: count, limit };
}

const s3 = new S3Client({
  region: 'eu-west-1',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

router.get('/:id/download', authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const invoiceId = parseInt(req.params.id, 10);
    if (isNaN(invoiceId)) return res.status(400).json({ error: 'ID inválido' });

    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice || !invoice.s3Url)
      return res.status(404).json({ error: 'Factura no encontrada o sin archivo asociado' });

    // Seguridad extra: evitar que un cliente descargue facturas ajenas
    if (req.user.role !== 'admin' && invoice.clientId !== req.clientId) {
      return res.status(403).json({ error: 'No autorizado para acceder a esta factura' });
    }

    // Extraemos bucket y key del campo s3Url
    const match = invoice.s3Url.match(
      /^https:\/\/([^.]+)\.s3\.[^.]+\.amazonaws\.com\/(.+)$/
    );
    if (!match) return res.status(400).json({ error: 'URL de S3 inválida' });

    const bucketName = match[1];
    const key = match[2];

    // Generamos una URL firmada (válida 2 minutos)
    const command = new GetObjectCommand({ Bucket: bucketName, Key: key });
    const signedUrl = await getSignedUrl(s3, command, { expiresIn: 120 });

    res.json({ url: signedUrl });
  } catch (err) {
    console.error('❌ Error generando URL firmada:', err);
    res.status(500).json({ error: 'Error generando enlace de descarga' });
  }
});

/**
 * @swagger
 * components:
 *   schemas:
 *     InvoiceReport:
 *       type: object
 *       properties:
 *         periodo:
 *           type: object
 *           properties:
 *             desde:
 *               type: string
 *               format: date
 *             hasta:
 *               type: string
 *               format: date
 *         tipo:
 *           type: string
 *           enum: [gasto, ingreso, todos]
 *         totalFacturas:
 *           type: integer
 *         totalImporte:
 *           type: number
 *           format: float
 *         totalIVA:
 *           type: number
 *           format: float
 *         balance:
 *           type: number
 *           format: float
 *         facturas:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/Invoice'
 */

/**
 * @swagger
 * tags:
 *   name: Invoices
 *   description: Gestión de facturas (gastos e ingresos)
 */

/**
 * @swagger
 * /invoices:
 *   get:
 *     summary: Listar facturas (opcionalmente por clientId)
 *     tags: [Invoices]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         schema:
 *           type: integer
 *         description: Filtrar facturas por ID de cliente
 *       - in: query
 *         name: tipo
 *         schema:
 *           type: string
 *           enum: [gasto, ingreso]
 *         description: Filtrar por tipo de factura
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
    // ✅ Si NO es admin, clientId es obligatorio
    if (req.user.role !== "admin") {
      if (!req.clientId) return res.status(403).json({ error: "Client context missing" });
    }

    const filters = {
      ...(req.user.role !== "admin" ? { clientId: req.clientId } : {}),
      ...(req.query.tipo ? { tipo: req.query.tipo } : {}),
    };

    if (req.query.tipo) {
      filters.tipo = req.query.tipo;
    }

    if (req.query.tipo) {
      filters.tipo = req.query.tipo;
    }

    const invoices = await prisma.invoice.findMany({
      where: filters,
      orderBy: { createdAt: 'desc' },
    });

    res.json(invoices);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

/**
 * @swagger
 * /invoices/{id}:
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
router.get("/:id", authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  const id = Number(req.params.id);

  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) return res.status(404).json({ error: "Invoice not found" });

  if (req.user.role !== "admin" && invoice.clientId !== req.clientId) {
    return res.status(403).json({ error: "No autorizado" });
  }

  res.json(invoice);
});

/**
 * @swagger
 * /invoices:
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
  try {
    const {
      clientId,
      proveedor,
      numeroFactura,
      fecha,
      importeTotal,
      iva,
      moneda,
      s3Url,
      extractedText,
      tipo,
    } = req.body;

    // 1️⃣ Resolver el cliente
    const resolvedClientId = req.clientId;
  
    if (!resolvedClientId) {
      return res.status(400).json({ error: 'clientId requerido.' });
    }

    const client = await prisma.client.findUnique({
      where: { id: resolvedClientId },
    });

    if (!client) {
      return res.status(400).json({ error: 'Cliente no encontrado.' });
    }

    const plan = client.plan || 'FREE_TRIAL';
    const limit = PLAN_LIMITS[plan] ?? 0;

    // ⚠️ 1. Verificar si el plan FREE_TRIAL está caducado
    if (plan === 'FREE_TRIAL' && client.trialEndsAt && new Date(client.trialEndsAt) < new Date()) {
      console.warn(`🚫 Cliente '${client.name || client.id}' tiene el FREE_TRIAL caducado (${client.trialEndsAt})`);

      try {
        await sendPlanLimitReachedEmail(
          client.email,
          client.name || client.alias || '',
          plan,
          0,
          0
        );
      } catch (mailErr) {
        console.error('❌ Error enviando aviso de trial expirado:', mailErr);
      }

      return res.status(403).json({
        error: 'TRIAL_EXPIRED',
        message:
          'Tu periodo de prueba gratuito ha finalizado. Amplía tu suscripción para seguir subiendo facturas.',
        plan,
        expiredAt: client.trialEndsAt,
      });
    }

    // 2️⃣ Si el plan es ilimitado, no comprobamos nada
    if (limit !== Infinity) {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

      const currentCount = await prisma.invoice.count({
        where: {
          clientId: client.id,
          createdAt: {
            gte: monthStart,
            lte: monthEnd,
          },
        },
      });

      // 3️⃣ Si ya está en o por encima del límite → no crear factura + email
      if (currentCount >= limit) {
        // Enviar correo de aviso (no bloqueante si falla)
        try {
          await sendPlanLimitReachedEmail(
            client.email,
            client.name || client.alias || '',
            plan,
            limit,
            currentCount
          );
        } catch (mailErr) {
          console.error('❌ Error enviando email de límite alcanzado:', mailErr);
        }

        return res.status(403).json({
          error: 'PLAN_LIMIT_REACHED',
          message:
            'Has alcanzado el límite de facturas de tu plan. Amplía tu suscripción para seguir subiendo facturas.',
          plan,
          limit,
          currentCount,
        });
      }
    }

    // 4️⃣ Si no ha llegado al límite → crear factura normalmente
    const invoice = await prisma.invoice.create({
      data: {
        clientId: resolvedClientId,
        tipo: tipo === 'ingreso' ? 'ingreso' : 'gasto',
        proveedor: proveedor || null,
        numeroFactura: numeroFactura || null,
        fecha: fecha ? new Date(fecha) : null,
        importeTotal:
          importeTotal !== undefined ? parseFloat(importeTotal) : null,
        iva: iva !== undefined ? parseFloat(iva) : null,
        moneda: moneda || 'EUR',
        s3Url: s3Url || null,
        extractedText: extractedText || null,
      },
    });

    res.status(201).json(invoice);
  } catch (err) {
    console.error('❌ Error al crear factura:', err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @swagger
 * /invoices/{id}:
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
    const data = {
      ...req.body,
      tipo: req.body.tipo === 'ingreso' ? 'ingreso' : 'gasto',
    };

    const invoice = await prisma.invoice.update({ where: { id }, data });
    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @swagger
 * /invoices/{id}:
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