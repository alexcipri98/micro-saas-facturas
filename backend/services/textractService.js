/**
 * @fileoverview
 * Service that handles text extraction from PDF and image files using AWS Textract (SDK v3).
 * It supports direct PDF or image analysis and a fallback mechanism that converts
 * unsupported PDFs into images before processing.
 */

const fs = require('fs');
const path = require('path');
const { convertPDFToImages } = require('../utils/pdfConverter');

// 🧩 AWS SDK v3 imports
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { TextractClient, DetectDocumentTextCommand } = require('@aws-sdk/client-textract');

// AWS clients configuration
const s3 = new S3Client({ region: process.env.AWS_REGION });
const textract = new TextractClient({ region: process.env.AWS_REGION });

/**
 * Uploads a file to an S3 bucket.
 * @param {string} filePath - The path of the local file to upload.
 * @returns {Promise<string>} The S3 key of the uploaded file.
 */
async function uploadToS3(filePath) {
  const key = 'uploads/' + path.basename(filePath);
  const uploadParams = {
    Bucket: process.env.AWS_BUCKET,
    Key: key,
    Body: fs.readFileSync(filePath),
  };

  await s3.send(new PutObjectCommand(uploadParams));
  console.log(`✅ Uploaded to S3: s3://${process.env.AWS_BUCKET}/${key}`);
  return key;
}

/**
 * Processes a document (PDF or image) using AWS Textract.
 * @param {object} params - Textract document parameters.
 * @returns {Promise<string>} Extracted text content.
 */
async function processWithTextract(params) {
  const command = new DetectDocumentTextCommand(params);
  const data = await textract.send(command);

  return data.Blocks
    .filter(b => b.BlockType === 'LINE')
    .map(b => b.Text)
    .join('\n');
}

/**
 * Processes any supported document (PDF or image).
 * - For images: runs Textract directly on bytes.
 * - For PDFs: runs Textract via S3 and falls back to image conversion if needed.
 * @param {string} filePath - Path to the uploaded file.
 * @returns {Promise<string|null>} Extracted text or null if processing fails.
 */
async function processDocument(filePath) {
  const ext = path.extname(filePath).toLowerCase();

  try {
    // 🖼 IMAGE HANDLING (JPG, PNG)
    if (['.jpg', '.jpeg', '.png'].includes(ext)) {
      console.log('🖼 Detected image file, processing directly with Textract...');
      const bytes = fs.readFileSync(filePath);
      const params = { Document: { Bytes: bytes } };
      const text = await processWithTextract(params);
      console.log('✅ Text extracted directly from image');
      return text;
    }

    // 📄 PDF HANDLING
    console.log('📄 Detected PDF file');
    const fileBytes = fs.readFileSync(filePath);
    console.log('File size:', fileBytes.length);

    // 1️⃣ Upload file to S3
    const key = await uploadToS3(filePath);

    // 2️⃣ Try to extract text directly from PDF
    const params = {
      Document: {
        S3Object: {
          Bucket: process.env.AWS_BUCKET,
          Name: key,
        },
      },
    };

    const text = await processWithTextract(params);
    console.log('✅ Text extracted directly from PDF');
    return text;

  } catch (err) {
    // 3️⃣ Fallback: reconvert PDF to images if needed
    if (err.name === 'UnsupportedDocumentException' || err.name === 'InvalidPdfException') {
      console.warn('⚠️ Unsupported PDF detected, converting to images...');
      const images = await convertPDFToImages(filePath);

      let finalText = '';
      for (const img of images) {
        console.log(`🔍 Processing ${img}`);
        const bytes = fs.readFileSync(img);
        const paramsImg = { Document: { Bytes: bytes } };
        const text = await processWithTextract(paramsImg);
        finalText += text + '\n--- Next Page ---\n';
      }

      // 🧹 Clean up temporary images
      for (const img of images) {
        try { fs.unlinkSync(img); } 
        catch (e) { console.warn(`⚠️ Could not delete temp image: ${img}`, e.message); }
      }
      try { fs.rmdirSync(path.dirname(images[0])); } 
      catch (e) { console.warn(`⚠️ Could not remove temp dir:`, e.message); }

      console.log('✅ Text extracted from converted PDF');
      return finalText.trim();
    }

    console.error('❌ Error processing document:', err);
    return null;
  }
}

module.exports = { processDocument };