const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');

const { authenticateToken } = require('../middleware/auth');

/**
 * @api {get} /api/invoices List all invoices
 * @apiDescription Retrieves a list of all invoices, optionally filtered by clientId
 * @apiQuery {Number} [clientId] Optional client ID to filter invoices
 * @apiExample {curl} Example usage - All invoices:
 *     curl http://localhost:3001/api/invoices
 * @apiExample {curl} Example usage - Filter by client:
 *     curl http://localhost:3001/api/invoices?clientId=1
 * @apiSuccess {Object[]} invoices List of invoices
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 200 OK
 *     [
 *       {
 *         "id": 1,
 *         "clientId": 1,
 *         "proveedor": "Proveedor X",
 *         "numeroFactura": "F-123",
 *         "fecha": "2025-10-29T00:00:00.000Z",
 *         "importeTotal": "1234.56",
 *         "iva": "21.00",
 *         "moneda": "EUR",
 *         "s3Url": "https://s3.../file.pdf",
 *         "extractedText": "Texto OCR...",
 *         "createdAt": "2025-10-29T10:00:00.000Z"
 *       }
 *     ]
 */
router.get('/', authenticateToken, async (req, res) => {
  const { clientId } = req.query;
  const where = clientId ? { clientId: parseInt(clientId, 10) } : undefined;
  try {
    const invoices = await prisma.invoice.findMany({ where, orderBy: { createdAt: 'desc' } });
    res.json(invoices);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

/**
 * @api {get} /api/invoices/:id Get invoice by ID
 * @apiDescription Retrieve a single invoice by its ID
 * @apiParam {Number} id Invoice's unique ID
 * @apiExample {curl} Example usage:
 *     curl http://localhost:3001/api/invoices/1
 * @apiSuccess {Object} invoice Invoice's data
 * @apiError {Object} 404 Invoice not found
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 200 OK
 *     {
 *       "id": 1,
 *       "clientId": 1,
 *       "proveedor": "Proveedor X",
 *       "numeroFactura": "F-123",
 *       "fecha": "2025-10-29T00:00:00.000Z",
 *       "importeTotal": "1234.56",
 *       "iva": "21.00",
 *       "moneda": "EUR",
 *       "s3Url": "https://s3.../file.pdf",
 *       "extractedText": "Texto OCR...",
 *       "createdAt": "2025-10-29T10:00:00.000Z"
 *     }
 */
router.get('/:id', authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const invoice = await prisma.invoice.findUnique({ where: { id } });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
});

/**
 * @api {post} /api/invoices Create new invoice
 * @apiDescription Create a new invoice in the database
 * @apiBody {Number} clientId ID of the client this invoice belongs to
 * @apiBody {String} [proveedor] Provider/vendor name
 * @apiBody {String} [numeroFactura] Invoice number
 * @apiBody {String} [fecha] Invoice date (ISO format)
 * @apiBody {Number} [importeTotal] Total amount
 * @apiBody {Number} [iva] VAT percentage
 * @apiBody {String} [moneda="EUR"] Currency code
 * @apiBody {String} [s3Url] URL to the invoice PDF in S3
 * @apiBody {String} [extractedText] Raw text extracted from the invoice
 * @apiExample {curl} Example usage:
 *     curl -X POST http://localhost:3001/api/invoices \
 *       -H "Content-Type: application/json" \
 *       -d '{
 *         "clientId": 1,
 *         "proveedor": "Proveedor X",
 *         "numeroFactura": "F-123",
 *         "fecha": "2025-10-29",
 *         "importeTotal": 1234.56,
 *         "iva": 21,
 *         "moneda": "EUR",
 *         "s3Url": "https://s3.../file.pdf",
 *         "extractedText": "Texto OCR..."
 *       }'
 * @apiSuccess {Object} invoice Created invoice data
 * @apiError {Object} 400 Validation error or client not found
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 201 Created
 *     {
 *       "id": 1,
 *       "clientId": 1,
 *       "proveedor": "Proveedor X",
 *       "numeroFactura": "F-123",
 *       "fecha": "2025-10-29T00:00:00.000Z",
 *       "importeTotal": "1234.56",
 *       "iva": "21.00",
 *       "moneda": "EUR",
 *       "s3Url": "https://s3.../file.pdf",
 *       "extractedText": "Texto OCR...",
 *       "createdAt": "2025-10-29T10:00:00.000Z"
 *     }
 */
router.post('/', express.json(), authenticateToken, async (req, res) => {
  const { clientId, proveedor, numeroFactura, fecha, importeTotal, iva, moneda, s3Url, extractedText } = req.body;
  try {
    const invoice = await prisma.invoice.create({
      data: {
        clientId: clientId ? parseInt(clientId, 10) : undefined,
        proveedor: proveedor || null,
        numeroFactura: numeroFactura || null,
        fecha: fecha ? new Date(fecha) : null,
        importeTotal: importeTotal !== undefined ? parseFloat(importeTotal) : null,
        iva: iva !== undefined ? parseFloat(iva) : null,
        moneda: moneda || 'EUR',
        s3Url: s3Url || null,
        extractedText: extractedText || null,
      },
    });
    res.status(201).json(invoice);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @api {put} /api/invoices/:id Update invoice
 * @apiDescription Update an existing invoice's information
 * @apiParam {Number} id Invoice's unique ID
 * @apiBody {Number} [clientId] ID of the client this invoice belongs to
 * @apiBody {String} [proveedor] Provider/vendor name
 * @apiBody {String} [numeroFactura] Invoice number
 * @apiBody {String} [fecha] Invoice date (ISO format)
 * @apiBody {Number} [importeTotal] Total amount
 * @apiBody {Number} [iva] VAT percentage
 * @apiBody {String} [moneda] Currency code
 * @apiBody {String} [s3Url] URL to the invoice PDF in S3
 * @apiBody {String} [extractedText] Raw text extracted from the invoice
 * @apiExample {curl} Example usage:
 *     curl -X PUT http://localhost:3001/api/invoices/1 \
 *       -H "Content-Type: application/json" \
 *       -d '{
 *         "importeTotal": 1500.00,
 *         "iva": 21,
 *         "proveedor": "Proveedor X Updated"
 *       }'
 * @apiSuccess {Object} invoice Updated invoice data
 * @apiError {Object} 400 Validation error or client not found
 * @apiError {Object} 404 Invoice not found
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 200 OK
 *     {
 *       "id": 1,
 *       "clientId": 1,
 *       "proveedor": "Proveedor X Updated",
 *       "numeroFactura": "F-123",
 *       "fecha": "2025-10-29T00:00:00.000Z",
 *       "importeTotal": "1500.00",
 *       "iva": "21.00",
 *       "moneda": "EUR",
 *       "s3Url": "https://s3.../file.pdf",
 *       "extractedText": "Texto OCR...",
 *       "createdAt": "2025-10-29T10:00:00.000Z"
 *     }
 */
router.put('/:id', express.json(), authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    const invoice = await prisma.invoice.update({ where: { id }, data: req.body });
    res.json(invoice);
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

/**
 * @api {delete} /api/invoices/:id Delete invoice
 * @apiDescription Delete an invoice from the database
 * @apiParam {Number} id Invoice's unique ID
 * @apiExample {curl} Example usage:
 *     curl -X DELETE http://localhost:3001/api/invoices/1
 * @apiSuccess {null} null No content
 * @apiError {Object} 404 Invoice not found
 * @apiSuccessExample {json} Success-Response:
 *     HTTP/1.1 204 No Content
 */
router.delete('/:id', authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  try {
    await prisma.invoice.delete({ where: { id } });
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
