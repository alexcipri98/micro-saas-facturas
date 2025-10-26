// services/invoiceService.js
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * Guarda una factura procesada en la base de datos.
 * @param {Object} data - JSON parseado por Llama3 (proveedor, numeroFactura, fecha, importeTotal, iva, moneda)
 * @param {String} clientAlias - El alias del cliente (ej. "cliente1")
 * @param {String} s3Url - URL del archivo original en S3
 * @param {String} rawText - Texto OCR extraído por Textract
 */
export async function saveInvoice(data, clientAlias, s3Url, rawText) {
  try {
    const client = await prisma.client.findUnique({
      where: { alias: clientAlias },
    });

    if (!client) {
      console.error(`❌ Client not found for alias: ${clientAlias}`);
      throw new Error(`Client not found for alias: ${clientAlias}`);
    }

    const invoice = await prisma.invoice.create({
      data: {
        clientId: client.id,
        proveedor: data.proveedor || null,
        numeroFactura: data.numeroFactura || null,
        fecha: data.fecha ? new Date(data.fecha) : null,
        importeTotal: data.importeTotal ? parseFloat(data.importeTotal) : null,
        iva: data.iva ? parseFloat(data.iva) : null,
        moneda: data.moneda || "EUR",
        s3Url,
        extractedText: rawText,
      },
    });

    console.log(`✅ Factura guardada con ID ${invoice.id} para cliente ${clientAlias}`);
    return invoice;

  } catch (err) {
    console.error("❌ Error al guardar la factura:", err);
    throw err;
  } finally {
    await prisma.$disconnect();
  }
}