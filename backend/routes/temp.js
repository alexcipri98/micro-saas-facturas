const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');

const { authenticateToken, requireSameClientOrAdmin } = require('../middleware/auth');

/**
 * @swagger
 * /api/invoices/report:
 *   get:
 *     summary: Generar informe fiscal por período
 *     tags: [Invoices]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: from
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: Fecha inicial del período (YYYY-MM-DD)
 *       - in: query
 *         name: to
 *         required: true
 *         schema:
 *           type: string
 *           format: date
 *         description: Fecha final del período (YYYY-MM-DD)
 *       - in: query
 *         name: tipo
 *         schema:
 *           type: string
 *           enum: [gasto, ingreso]
 *         description: Tipo de facturas a incluir (opcional)
 *     responses:
 *       200:
 *         description: Informe fiscal del período
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/InvoiceReport'
 *       400:
 *         description: Parámetros inválidos o faltantes
 *       401:
 *         description: No autenticado
 *       403:
 *         description: No autorizado para ver estos datos
 */
router.get('/report', authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const { from, to, tipo } = req.query;

    if (!from || !to) {
      return res.status(400).json({ 
        error: 'Los parámetros "from" y "to" son obligatorios (formato: YYYY-MM-DD).' 
      });
    }

    // Construir where clause basado en permisos y filtros
    const where = {
      fecha: { 
        gte: new Date(from), 
        lte: new Date(to) 
      },
      ...(tipo ? { tipo } : {}),
    };

    // Si no es admin, solo ve sus facturas
    if (req.user.role !== 'admin') {
      where.clientId = req.clientId;
    }

    const invoices = await prisma.invoice.findMany({ 
      where,
      orderBy: { fecha: 'asc' }
    });

    // Calcular totales usando Decimal.js para precisión
    const totalImporte = invoices.reduce((acc, f) => acc + (Number(f.importeTotal) || 0), 0);
    const totalIVA = invoices.reduce((acc, f) => acc + (Number(f.iva) || 0), 0);
    const balance = tipo === 'ingreso' ? totalImporte : -totalImporte;

    res.json({
      periodo: { desde: from, hasta: to },
      tipo: tipo || 'todos',
      totalFacturas: invoices.length,
      totalImporte: Number(totalImporte.toFixed(2)),
      totalIVA: Number(totalIVA.toFixed(2)),
      balance: Number(balance.toFixed(2)),
      facturas: invoices,
    });

  } catch (err) {
    console.error('❌ Error generando informe fiscal:', err);
    
    // Si es error de fecha inválida, devolver 400
    if (err instanceof Date && isNaN(err)) {
      return res.status(400).json({ 
        error: 'Formato de fecha inválido. Use YYYY-MM-DD.' 
      });
    }
    
    res.status(500).json({ 
      error: 'Error interno generando el informe fiscal.' 
    });
  }
});

const ExcelJS = require('exceljs');
const { format } = require('date-fns');

/**
 * @swagger
 * /api/invoices/export:
 *   get:
 *     summary: Exportar facturas a Excel (.xlsx)
 *     tags: [Invoices]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: from
 *         schema:
 *           type: string
 *           format: date
 *         description: Fecha inicial del rango (YYYY-MM-DD)
 *       - in: query
 *         name: to
 *         schema:
 *           type: string
 *           format: date
 *         description: Fecha final del rango (YYYY-MM-DD)
 *       - in: query
 *         name: tipo
 *         schema:
 *           type: string
 *           enum: [gasto, ingreso]
 *         description: Filtrar por tipo de factura (opcional)
 *     responses:
 *       200:
 *         description: Archivo Excel con las facturas del período
 *         content:
 *           application/vnd.openxmlformats-officedocument.spreadsheetml.sheet:
 *             schema:
 *               type: string
 *               format: binary
 *       400:
 *         description: Parámetros inválidos o error al generar el Excel
 */
router.get('/export', authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const { from, to, tipo } = req.query;

    // Construimos filtro base
    const where = {};
    if (from && to) {
      where.fecha = { gte: new Date(from), lte: new Date(to) };
    }
    if (tipo) where.tipo = tipo;
    if (req.user.role !== 'admin') {
      where.clientId = req.clientId;
    }

    const invoices = await prisma.invoice.findMany({
      where,
      orderBy: { fecha: 'asc' },
    });

    if (!invoices.length) {
      return res.status(404).json({ message: 'No se encontraron facturas para exportar.' });
    }

    // Crear libro Excel
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Facturas');

    // Definir columnas
    sheet.columns = [
      { header: 'Proveedor', key: 'proveedor', width: 25 },
      { header: 'Número', key: 'numeroFactura', width: 20 },
      { header: 'Fecha', key: 'fecha', width: 15 },
      { header: 'Importe Total', key: 'importeTotal', width: 15 },
      { header: 'IVA', key: 'iva', width: 10 },
      { header: 'Moneda', key: 'moneda', width: 10 },
      { header: 'Tipo', key: 'tipo', width: 10 },
      { header: 'Cliente ID', key: 'clientId', width: 12 },
    ];

    // Añadir filas
    invoices.forEach(inv => {
      sheet.addRow({
        proveedor: inv.proveedor || '',
        numeroFactura: inv.numeroFactura || '',
        fecha: inv.fecha ? format(new Date(inv.fecha), 'yyyy-MM-dd') : '',
        importeTotal: inv.importeTotal || '',
        iva: inv.iva || '',
        moneda: inv.moneda || 'EUR',
        tipo: inv.tipo || 'gasto',
        clientId: inv.clientId || '',
      });
    });

    // Estilo de encabezados
    sheet.getRow(1).font = { bold: true };

    // Generar buffer y devolver archivo
    const buffer = await workbook.xlsx.writeBuffer();
    const fileName = `facturas_${from || 'inicio'}_${to || 'fin'}.xlsx`;

    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('❌ Error exportando facturas a Excel:', err);
    res.status(500).json({ error: 'Error al generar el archivo Excel.' });
  }
});

module.exports = router;