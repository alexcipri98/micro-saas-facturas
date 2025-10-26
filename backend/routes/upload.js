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

const router = express.Router();

/**
 * @route POST /upload
 * @desc Uploads a PDF or image, extracts text with AWS Textract,
 *       then parses the text with an LLM to return structured data.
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

    // Step 3️⃣ - Send back structured and raw text
    res.json({
      message: '✅ Invoice processed successfully.',
      data: parsedData,
      rawText
    });

  } catch (err) {
    console.error('❌ Error in /upload:', err);
    res.status(500).json({ message: 'Error processing the document.', error: err.message });
  }
});

module.exports = router;