/**
 * @fileoverview
 * Express router that handles PDF or image uploads and text extraction via AWS Textract.
 * After OCR, it uses an LLM (Llama 3 or OpenAI) to parse the invoice data semantically.
 */

const express = require('express');
const path = require('path');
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
  const clientId = req.body.clientId || 'desconocido';
  console.log(`📩 Procesando factura para cliente: ${clientId}`);
  if (!req.file) {
    return res.status(400).json({ message: 'No file received.' });
  }

  const filePath = path.join(__dirname, '../uploads', req.file.filename);

  try {
    console.log(`📂 Processing file: ${req.file.originalname}`);

    // Step 1️⃣ - Extract raw text using AWS Textract
    const rawText = await processDocument(filePath);
    if (!rawText) {
      throw new Error('Failed to extract text from document.');
    }

    // Step 2️⃣ - Parse structured invoice data using LLM
    const parsedData = await parseInvoiceWithLLM(rawText);

    // Paso 3️⃣ - Determinar el alias del cliente desde el email
    const clientAlias = req.body.clientAlias || "facturas"; // ⚙️ Ajusta según tu lógica

    // Paso 4️⃣ - Guardar factura en la base de datos
    const s3Url = `s3://${process.env.AWS_BUCKET}/uploads/${req.file.filename}`;
    const invoice = await saveInvoice(parsedData, clientAlias, s3Url, rawText);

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