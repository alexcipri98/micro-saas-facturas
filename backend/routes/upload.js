/**
 * @fileoverview
 * Express router that handles PDF or image uploads and text extraction via AWS Textract.
 * After OCR, it uses an LLM (Llama 3 or OpenAI) to parse the invoice data semantically.
 */

const express = require('express');
const path = require('path');
const prisma = require('../services/prismaClient');
const upload = require('../middleware/uploadMiddleware');
const { processDocument } = require('../services/textractService');
const { parseInvoiceWithLLM } = require('../utils/llmParser');
const { saveInvoice } = require('../services/invoiceService.js')
const { authenticateToken, requireSameClientOrAdmin } = require('../middleware/auth');
const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Upload
 *   description: Carga y procesado de PDFs/imagenes
 */

/**
 * @swagger
 * /upload:
 *   post:
 *     summary: Subir y procesar un PDF o imagen
 *     tags: [Upload]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *               clientId:
 *                 type: string
 *               clientAlias:
 *                 type: string
 *     responses:
 *       200:
 *         description: Documento procesado y factura guardada
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 data:
 *                   $ref: '#/components/schemas/Invoice'
 */
router.post('/', upload.single('file'), async (req, res) => {
  const tipoFactura = req.body.tipoFactura || "gasto";

  if (!req.file) {
    return res.status(400).json({ message: 'No file received.' });
  }

  try {
    console.log(`📂 Processing file: ${req.file.originalname}`);

    // 🔍 Buscar cliente por email (enviado por la Lambda)
    const clientEmail = req.body.clientEmail?.toLowerCase();
    if (!clientEmail) {
      return res.status(400).json({ message: "Client email not provided in request." });
    }

    const client = await prisma.client.findUnique({
      where: { email: clientEmail },
    });

    if (!client) {
      console.warn(`❌ Cliente no encontrado para email '${clientEmail}'`);
      return res.status(400).json({ message: `Cliente no encontrado para email '${clientEmail}'` });
    }

    console.log(`📧 Upload received from client '${client.name}' (${client.email})`);

    const plan = client.plan || 'FREE_TRIAL';

    // ⚠️ 1️⃣ Verificar si el plan FREE_TRIAL está caducado
    if (plan === 'FREE_TRIAL' && client.trialEndsAt && new Date(client.trialEndsAt) < new Date()) {
      console.warn(`🚫 Cliente '${client.email}' tiene el FREE_TRIAL caducado (${client.trialEndsAt})`);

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
        message: 'Tu periodo de prueba gratuito ha finalizado. Amplía tu suscripción para seguir subiendo facturas.',
        plan,
        expiredAt: client.trialEndsAt,
      });
    }

    // Step 1️⃣ - Extraer texto con Textract
    const rawText = await processDocument(path.join(__dirname, '../uploads', req.file.filename));
    if (!rawText) throw new Error('Failed to extract text from document.');

    // Step 2️⃣ - Parsear con LLM
    const parsedData = await parseInvoiceWithLLM(rawText);

    // Step 3️⃣ - Guardar en BD
    const s3Url = `s3://${process.env.AWS_BUCKET}/uploads/${req.file.filename}`;
    const invoice = await saveInvoice(parsedData, client.alias, s3Url, rawText, tipoFactura);

    res.json({
      message: "✅ Invoice processed and saved successfully.",
      data: invoice,
    });

  } catch (err) {
    console.error("❌ Error in /upload:", err);
    res.status(500).json({ message: "Error processing document.", error: err.message });
  }
});

module.exports = router;