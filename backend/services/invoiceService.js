// services/invoiceService.js
const prisma = require('./prismaClient');

/**
 * Guarda una factura procesada en la base de datos.
 * @param {Object} data - JSON parseado por Llama3 (proveedor, numeroFactura, fecha, importeTotal, iva, moneda)
 * @param {String} clientAlias - El alias del cliente (ej. "cliente1")
 * @param {String} s3Url - URL del archivo original en S3
 * @param {String} rawText - Texto OCR extraído por Textract
 * @param {('gasto'|'ingreso')} [tipoFactura='gasto'] - Tipo de factura, inferido del asunto del email en la Lambda
 *    - 'gasto': factura recibida (compra)
 *    - 'ingreso': factura emitida (venta)
 */
async function saveInvoice(data, clientAlias, s3Url, rawText, tipoFactura = 'gasto') {
  try {
    const client = await prisma.client.findUnique({
      where: { alias: clientAlias },
    });

    if (!client) {
      console.error(`❌ Client not found for alias: ${clientAlias}`);
      throw new Error(`Client not found for alias: ${clientAlias}`);
    }

    // sanitize numeric strings (remove thousands separators like commas)
    const sanitizeNumber = (val) => {
      if (val === undefined || val === null) return null;
      if (typeof val === 'number') return val;
      const cleaned = String(val).replace(/,/g, '').trim();
      const n = parseFloat(cleaned);
      return Number.isNaN(n) ? null : n;
    };

    // Validar tipo de factura
    if (!['gasto', 'ingreso'].includes(tipoFactura)) {
      console.warn(`⚠️ Tipo de factura inválido: ${tipoFactura}, usando 'gasto' por defecto`);
      tipoFactura = 'gasto';
    }

    // 🔧 Convertir s3://... en https://...
    let httpsUrl = s3Url;
    if (s3Url && s3Url.startsWith('s3://')) {
      // Extraemos bucket y key
      const match = s3Url.match(/^s3:\/\/([^/]+)\/(.+)$/);
      if (match) {
        const bucket = match[1];
        const key = match[2];
        // Asumimos región eu-west-1 (ajústala si usas otra)
        httpsUrl = `https://${bucket}.s3.eu-west-1.amazonaws.com/${key}`;
      }
    }

    const invoice = await prisma.invoice.create({
      data: {
        clientId: client.id,
        tipo: tipoFactura,
        proveedor: data.proveedor || null,
        numeroFactura: data.numeroFactura || null,
        fecha: data.fecha ? new Date(data.fecha) : null,
        importeTotal: sanitizeNumber(data.importeTotal),
        iva: sanitizeNumber(data.iva),
        moneda: data.moneda || 'EUR',
        s3Url: httpsUrl, // ✅ guardamos la versión HTTPS
        extractedText: rawText,
      },
    });

    console.log(`✅ Factura guardada con ID ${invoice.id} para cliente ${clientAlias}`);
    return invoice;

  } catch (err) {
    console.error('❌ Error al guardar la factura:', err);
    throw err;
  }
}

module.exports = { saveInvoice };