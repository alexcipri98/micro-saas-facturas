const AWS = require('aws-sdk');
const fs = require('fs');

AWS.config.update({ region: process.env.AWS_REGION });
const textract = new AWS.Textract();

async function procesarPDF(filePath) {
  const fileBytes = fs.readFileSync(filePath);

  const params = {
    Document: { Bytes: fileBytes },
  };

  try {
    const data = await textract.detectDocumentText(params).promise();

    const texto = data.Blocks
      .filter(b => b.BlockType === 'LINE')
      .map(b => b.Text)
      .join('\n');

    console.log('Texto extraído del PDF:\n', texto);
    return texto;
  } catch (err) {
    console.error('Error procesando PDF:', err);
    return null;
  }
}

module.exports = { procesarPDF };