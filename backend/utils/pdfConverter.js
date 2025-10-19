const { fromPath } = require("pdf2pic");
const path = require("path");
const fs = require("fs");
const os = require("os");

/**
 * Converts a PDF into temporary PNG images (one per page).
 * The caller is responsible for deleting them after use.
 *
 * @param {string} filePath - Path to the PDF file.
 * @returns {Promise<string[]>} Array of image paths.
 */
async function convertPDFToImages(filePath) {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pdf2pic-"));
  const baseName = path.basename(filePath, ".pdf");

  const convert = fromPath(filePath, {
    density: 200,
    savePath: tempDir,
    format: "png",
    saveFilename: baseName,
  });

  console.log("🔄 Converting PDF to temporary images...");
  const result = await convert.bulk(-1); // -1 = all pages
  const images = result.map((r) => r.path);

  console.log(`📄 Generated ${images.length} temporary images`);
  return images;
}

module.exports = { convertPDFToImages };