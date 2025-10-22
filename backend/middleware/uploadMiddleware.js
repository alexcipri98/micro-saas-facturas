/**
 * @fileoverview
 * Middleware for handling PDF file uploads using Multer.
 * Files are stored locally under `/uploads` with a unique timestamped name.
 */

const multer = require('multer');
const fs = require('fs');
const path = require('path');

// Define uploads directory (create if it doesn't exist)
const UPLOADS_DIR = path.join(__dirname, '../uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);

/**
 * Configure Multer storage engine.
 * Files are saved with a unique timestamp prefix to avoid name collisions.
 */
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${file.originalname}`;
    cb(null, uniqueName);
  },
});

/**
 * Configure Multer instance with:
 *  - Storage location and naming logic.
 *  - PDF-only file filter.
 *  - File size limit (10 MB).
 */
const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const allowedExts = ['.pdf', '.jpg', '.jpeg', '.png'];
    if (!allowedExts.includes(path.extname(file.originalname).toLowerCase())) {
      return cb(new Error('Only PDF, JPG or PNG files are allowed.'));
    }
    cb(null, true);
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

module.exports = upload;