const express = require('express');
const path = require('path');
const upload = require('../middleware/uploadMiddleware');
const { procesarPDF } = require('../services/textractService');

const router = express.Router();

router.post('/', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'Archivo no recibido' });

  const filePath = path.join(__dirname, '../uploads', req.file.filename);
  const texto = await procesarPDF(filePath);

  if (texto) {
    res.json({ message: 'PDF procesado correctamente', texto });
  } else {
    res.status(500).json({ message: 'Error al procesar el PDF' });
  }
});

module.exports = router;