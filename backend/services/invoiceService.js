// services/invoiceService.js
const prisma = require('./prismaClient');
const { sendPlanLimitReachedEmail } = require('./emailService');

// 🔹 Definición de límites de facturas por plan
const PLAN_LIMITS = {
  FREE_TRIAL: 30,   // Por ejemplo: 30 facturas/mes en periodo gratuito
  BASIC: 100,
  PREMIUM: 500,
  UNLIMITED: Infinity,
};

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
    // 1️⃣ Buscar el cliente
    const client = await prisma.client.findUnique({
      where: { alias: clientAlias },
    });

    if (!client) {
      console.error(`❌ Client not found for alias: ${clientAlias}`);
      throw new Error(`Client not found for alias: ${clientAlias}`);
    }

    // 2️⃣ Verificar límite de plan
    const plan = client.plan || 'FREE_TRIAL';
    const limit = PLAN_LIMITS[plan] ?? 0;

    if (limit !== Infinity) {
      const now = new Date();
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

      const currentCount = await prisma.invoice.count({
        where: {
          clientId: client.id,
          createdAt: { gte: monthStart, lte: monthEnd },
        },
      });

      if (currentCount >= limit) {
        console.warn(
          `🚫 Cliente '${clientAlias}' (${plan}) ha alcanzado su límite de ${limit} facturas.`
        );

        // Enviar correo de aviso
        try {
          await sendPlanLimitReachedEmail(
            client.email,
            client.name || client.alias || '',
            plan,
            limit,
            currentCount
          );
        } catch (mailErr) {
          console.error('❌ Error enviando email de límite alcanzado:', mailErr);
        }

        // Lanzar error para que el backend devuelva 403
        const err = new Error('PLAN_LIMIT_REACHED');
        err.statusCode = 403;
        err.details = {
          plan,
          limit,
          currentCount,
          message:
            'Has alcanzado el límite de facturas de tu plan. Amplía tu suscripción para seguir subiendo facturas.',
        };
        throw err;
      }
    }

    // 3️⃣ Sanitizar números (por si vienen con comas o texto)
    const sanitizeNumber = (val) => {
      if (val === undefined || val === null) return null;
      if (typeof val === 'number') return val;
      const cleaned = String(val).replace(/,/g, '').trim();
      const n = parseFloat(cleaned);
      return Number.isNaN(n) ? null : n;
    };

    // 4️⃣ Validar tipo de factura
    if (!['gasto', 'ingreso'].includes(tipoFactura)) {
      console.warn(`⚠️ Tipo de factura inválido: ${tipoFactura}, usando 'gasto' por defecto`);
      tipoFactura = 'gasto';
    }

    // 5️⃣ Convertir s3://... en https://...
    let httpsUrl = s3Url;
    if (s3Url && s3Url.startsWith('s3://')) {
      const match = s3Url.match(/^s3:\/\/([^/]+)\/(.+)$/);
      if (match) {
        const bucket = match[1];
        const key = match[2];
        httpsUrl = `https://${bucket}.s3.eu-west-1.amazonaws.com/${key}`;
      }
    }

    // 6️⃣ Crear factura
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
        s3Url: httpsUrl,
        extractedText: rawText,
      },
    });

    console.log(`✅ Factura guardada con ID ${invoice.id} para cliente ${clientAlias}`);
    return invoice;

  } catch (err) {
    console.error("❌ Error in /upload:", err);

    if (err.statusCode === 403 && err.details?.message) {
      return res.status(403).json(err.details);
    }

    res.status(500).json({ message: "Error processing document.", error: err.message });
  }
}

module.exports = { saveInvoice };