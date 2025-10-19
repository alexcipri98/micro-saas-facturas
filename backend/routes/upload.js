/**
 * @fileoverview
 * Express router that handles PDF upload and text extraction using AWS Textract.
 * Validates file input, stores temporarily, and returns the extracted text.
 */

const express = require('express');
const path = require('path');
const upload = require('../middleware/uploadMiddleware');
const { processPDF } = require('../services/textractService');

const router = express.Router();

/**
 * @route POST /upload
 * @desc Uploads a PDF file, processes it through AWS Textract,
 *       and returns the extracted text as JSON.
 */
router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'File not received.' });
  }

  const filePath = path.join(__dirname, '../uploads', req.file.filename);
  const text = await processPDF(filePath);

  if (text) {
    res.json({ message: 'PDF processed successfully.', text });
  } else {
    res.status(500).json({ message: 'Error processing the PDF.' });
  }
});

module.exports = router;