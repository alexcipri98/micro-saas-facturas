/**
 * @fileoverview
 * Express router that handles PDF or image uploads and text extraction via AWS Textract.
 * After OCR, it uses an LLM (Llama 3 or OpenAI) to parse the invoice data semantically.
 * The original file is uploaded to AWS S3 and removed from local storage.
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const prisma = require('../services/prismaClient');
const upload = require('../middleware/uploadMiddleware');
const { processDocument } = require('../services/textractService');
const { parseInvoiceWithLLM } = require('../utils/llmParser');
const { saveInvoice } = require('../services/invoiceService');
const { uploadFileToS3 } = require('../services/s3Service');
const { authenticateToken, requireSameClientOrAdmin } = require('../middleware/auth');
const { lambdaAuth } = require('../middleware/lambdaAuth');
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
 *               clientEmail:
 *                 type: string
 *               tipoFactura:
 *                 type: string
 *                 enum: [ingreso, gasto]
 *     responses:
 *       200:
 *         description: Documento procesado y factura guardada
 */
router.post(
  '/',
  authenticateToken,
  requireSameClientOrAdmin,
  lambdaAuth,
  upload.single('file'),
  async (req, res) => {
    const tipoFactura = req.body.tipoFactura || 'gasto';

    if (!req.file) {
      return res.status(400).json({ message: 'No file received.' });
    }

    try {
      console.log(`📂 Processing file: ${req.file.originalname}`);

      // 📧 Email del cliente
      const clientEmail = req.body.clientEmail?.toLowerCase();
      if (!clientEmail) {
        return res.status(400).json({
          message: 'Client email not provided in request.',
        });
      }

      // 🔍 Buscar cliente
      const client = await prisma.client.findUnique({
        where: { email: clientEmail },
      });

      if (!client || client.deletedAt) {
        return res.status(403).json({
          message: 'Cliente no encontrado o cuenta cerrada.',
        });
      }

      console.log(`🏢 Cliente: ${client.name} (${client.email})`);

      // ⛔ Verificar trial
      if (
        client.plan === 'FREE_TRIAL' &&
        client.trialEndsAt &&
        new Date(client.trialEndsAt) < new Date()
      ) {
        return res.status(403).json({
          error: 'TRIAL_EXPIRED',
          message:
            'Tu periodo de prueba ha finalizado. Actualiza tu plan para seguir subiendo facturas.',
          expiredAt: client.trialEndsAt,
        });
      }

      const localFilePath = path.join(
        __dirname,
        '../uploads',
        req.file.filename
      );

      // 1️⃣ OCR con Textract
      const rawText = await processDocument(localFilePath);
      if (!rawText) {
        throw new Error('Failed to extract text from document.');
      }

      // 2️⃣ Parseo con LLM
      const parsedData = await parseInvoiceWithLLM(rawText);

      // 3️⃣ Subir archivo a S3
      const s3Url = await uploadFileToS3({
        filePath: localFilePath,
        fileName: req.file.filename,
        mimeType: req.file.mimetype,
      });

      // 4️⃣ Guardar factura en BD
      const invoice = await saveInvoice(
        parsedData,
        client.alias,
        s3Url,
        rawText,
        tipoFactura
      );

      // 🧹 Eliminar archivo local
      fs.unlinkSync(localFilePath);

      res.json({
        message: '✅ Invoice processed and saved successfully.',
        data: invoice,
      });
    } catch (err) {
      console.error('❌ Error in /upload:', err);

      // Limpieza por seguridad
      if (req.file) {
        const filePath = path.join(
          __dirname,
          '../uploads',
          req.file.filename
        );
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }

      res.status(500).json({
        message: 'Error processing document.',
        error: err.message,
      });
    }
  }
);

module.exports = router;