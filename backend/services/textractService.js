/**
 * @fileoverview
 * Service that handles text extraction from PDF files using AWS Textract.
 * It supports both direct PDF analysis and a fallback mechanism that converts
 * unsupported PDFs into images before processing.
 */

const AWS = require('aws-sdk');
const fs = require('fs');
const path = require('path');
const { convertPDFToImages } = require('../utils/pdfConverter');

// AWS configuration
AWS.config.update({ region: process.env.AWS_REGION });
const textract = new AWS.Textract();
const s3 = new AWS.S3();

/**
 * Uploads a file to an S3 bucket.
 * @param {string} filePath - The path of the local file to upload.
 * @returns {Promise<string>} The S3 key of the uploaded file.
 */
async function uploadToS3(filePath) {
  const key = 'uploads/' + path.basename(filePath);
  await s3.upload({
    Bucket: process.env.AWS_BUCKET,
    Key: key,
    Body: fs.readFileSync(filePath),
  }).promise();
  console.log(`✅ Uploaded to S3: s3://${process.env.AWS_BUCKET}/${key}`);
  return key;
}

/**
 * Processes a document (PDF or image) using AWS Textract.
 * @param {object} params - Textract document parameters.
 * @returns {Promise<string>} Extracted text content.
 */
async function processWithTextract(params) {
  const data = await textract.detectDocumentText(params).promise();
  return data.Blocks
    .filter(b => b.BlockType === 'LINE')
    .map(b => b.Text)
    .join('\n');
}

/**
 * Processes a PDF file by first attempting to extract text directly.
 * If the document is not supported, it converts the PDF into images
 * and retries the extraction on each page.
 * @param {string} filePath - Path to the PDF file.
 * @returns {Promise<string|null>} Extracted text or null if processing fails.
 */
async function processPDF(filePath) {
  try {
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
    if (err.code === 'UnsupportedDocumentException') {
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
        try {
          fs.unlinkSync(img);
        } catch (e) {
          console.warn(`⚠️ Could not delete temp image: ${img}`, e.message);
        }
      }
      try {
        fs.rmdirSync(path.dirname(images[0]));
      } catch (e) {
        console.warn(`⚠️ Could not remove temp dir:`, e.message);
      }

      console.log('✅ Text extracted from converted PDF');
      return finalText.trim();
    }

    console.error('❌ Error processing PDF:', err);
    return null;
  }
}

module.exports = { processPDF };