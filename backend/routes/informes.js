const express = require('express');
const router = express.Router();
const prisma = require('../services/prismaClient');

const { authenticateToken, requireSameClientOrAdmin } = require('../middleware/auth');

/**
 * @swagger
 * /informes/report:
 *   get:
 *     summary: Generar informe fiscal por período
 *     tags: [Informes]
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
    if (req.user.role !== "admin") {
      if (!req.clientId) {
        return res.status(403).json({ error: "Client context missing" });
      }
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
 * /informes/export:
 *   get:
 *     summary: Exportar facturas a Excel (.xlsx)
 *     tags: [Informes]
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
    if (req.user.role !== "admin") {
      if (!req.clientId) {
        return res.status(403).json({ error: "Client context missing" });
      }
      where.clientId = req.clientId;
    }

    console.log("🧠 AUTH CONTEXT", {
      userId: req.user?.id,
      userRole: req.user?.role,
      clientId: req.clientId,
    });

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
    ];

    // Añadir filas
    invoices.forEach(inv => {
      sheet.addRow({
        proveedor: inv.proveedor || '',
        numeroFactura: inv.numeroFactura || '',
        fecha: inv.fecha ? format(new Date(inv.fecha), 'yyyy-MM-dd') : '',
        importeTotal: inv.importeTotal !== null ? Number(inv.importeTotal) : null,
        iva: inv.iva !== null ? Number(inv.iva) : null,
        moneda: inv.moneda || 'EUR',
        tipo: inv.tipo || 'gasto',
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

const PDFDocument = require('pdfkit');

/**
 * @swagger
 * /informes/export/modelo:
 *   get:
 *     summary: Generar modelo fiscal (303, 130 o 111)
 *     tags: [Informes]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: modelo
 *         required: true
 *         schema:
 *           type: string
 *           enum: [303, 130, 111]
 *         description: Modelo fiscal a generar
 *       - in: query
 *         name: from
 *         schema:
 *           type: string
 *           format: date
 *       - in: query
 *         name: to
 *         schema:
 *           type: string
 *           format: date
 *     responses:
 *       200:
 *         description: Archivo PDF del modelo fiscal
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 */
router.get('/export/modelo', authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const { modelo, from, to } = req.query;
    if (!modelo) return res.status(400).json({ error: 'Debe especificar un modelo (303, 130 o 111).' });

    const where = {};
    if (from && to) where.fecha = { gte: new Date(from), lte: new Date(to) };
    if (req.user.role !== "admin") {
      if (!req.clientId) {
        return res.status(403).json({ error: "Client context missing" });
      }
      where.clientId = req.clientId;
    }

    const invoices = await prisma.invoice.findMany({ where });

    if (!invoices.length) {
      return res.status(404).json({ message: 'No se encontraron facturas para generar el modelo.' });
    }

    // ===== CALCULOS SEGÚN MODELO =====
    let data = {};
    if (modelo === '303') {
      const ingresos = invoices.filter(i => i.tipo === 'ingreso');
      const gastos = invoices.filter(i => i.tipo === 'gasto');
      const baseIngresos = ingresos.reduce((s, f) => s + (Number(f.importeTotal) - Number(f.iva) || 0), 0);
      const baseGastos = gastos.reduce((s, f) => s + (Number(f.importeTotal) - Number(f.iva) || 0), 0);
      const ivaRepercutido = ingresos.reduce((s, f) => s + (Number(f.iva) || 0), 0);
      const ivaSoportado = gastos.reduce((s, f) => s + (Number(f.iva) || 0), 0);
      data = {
        modelo: '303 (IVA)',
        baseIngresos,
        baseGastos,
        ivaRepercutido,
        ivaSoportado,
        resultado: ivaRepercutido - ivaSoportado
      };
    } else if (modelo === '130') {
      const ingresos = invoices.filter(i => i.tipo === 'ingreso');
      const gastos = invoices.filter(i => i.tipo === 'gasto');
      const totalIngresos = ingresos.reduce((s, f) => s + (Number(f.importeTotal) || 0), 0);
      const totalGastos = gastos.reduce((s, f) => s + (Number(f.importeTotal) || 0), 0);
      const beneficio = totalIngresos - totalGastos;
      data = {
        modelo: '130 (IRPF)',
        totalIngresos,
        totalGastos,
        beneficio,
        irpf: beneficio > 0 ? beneficio * 0.20 : 0
      };
    } else if (modelo === '111') {
      const retenidas = invoices.filter(i => i.retencion && Number(i.retencion) > 0);
      const totalBase = retenidas.reduce((s, f) => s + (Number(f.importeTotal) || 0), 0);
      const totalRetenido = retenidas.reduce((s, f) => s + (Number(f.retencion) || 0), 0);
      data = {
        modelo: '111 (Retenciones)',
        totalBase,
        totalRetenido
      };
    } else {
      return res.status(400).json({ error: 'Modelo no reconocido.' });
    }

    // ===== GENERAR PDF =====
    res.setHeader('Content-Disposition', `attachment; filename="modelo_${modelo}_${from || ''}_${to || ''}.pdf"`);
    res.setHeader('Content-Type', 'application/pdf');

    const doc = new PDFDocument({ margin: 40 });
    doc.pipe(res);

    doc.fontSize(18).text(`Modelo ${data.modelo}`, { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`Periodo: ${from || '—'} a ${to || '—'}`);
    doc.moveDown(2);

    Object.entries(data).forEach(([key, val]) => {
      if (key !== 'modelo') doc.text(`${key}: ${val.toFixed(2)} €`);
    });

    doc.moveDown(2);
    doc.font('Helvetica-Bold').text('Este documento sirve como borrador del modelo fiscal.');
    doc.end();

  } catch (err) {
    console.error('❌ Error generando modelo fiscal:', err);
    res.status(500).json({ error: 'Error al generar el modelo fiscal.' });
  }
});

// =========================================================
// 📄 Generar guía explicativa para rellenar el Modelo 303
// =========================================================
/**
 * @swagger
 * /informes/export/guia-303:
 *   get:
 *     summary: Generar guía para rellenar el Modelo 303 (IVA Trimestral)
 *     tags: [Informes]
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
 *     responses:
 *       200:
 *         description: Guía en PDF con las instrucciones para rellenar el Modelo 303
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       404:
 *         description: No se encontraron facturas en el período
 */
router.get("/export/guia-303", authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({ error: "Parámetros 'from' y 'to' requeridos." });
    }

    const where = { fecha: { gte: new Date(from), lte: new Date(to) } };

    if (req.user.role !== "admin") {
      if (!req.clientId) {
        return res.status(403).json({ error: "Client context missing" });
      }
      where.clientId = req.clientId;
    }

    const invoices = await prisma.invoice.findMany({ where });
    if (!invoices.length) {
      return res.status(404).json({ message: "No se encontraron facturas en este período." });
    }

    const ingresos = invoices.filter(i => i.tipo === "ingreso");
    const gastos = invoices.filter(i => i.tipo === "gasto");
    const baseIngresos = ingresos.reduce((s, f) => s + ((Number(f.importeTotal) || 0) - (Number(f.iva) || 0)), 0);
    const baseGastos = gastos.reduce((s, f) => s + ((Number(f.importeTotal) || 0) - (Number(f.iva) || 0)), 0);
    const ivaRepercutido = ingresos.reduce((s, f) => s + (Number(f.iva) || 0), 0);
    const ivaSoportado = gastos.reduce((s, f) => s + (Number(f.iva) || 0), 0);
    const resultado = ivaRepercutido - ivaSoportado;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="guia_modelo_303_${from}_${to}.pdf"`);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);

    // 🔤 Usamos fuente estándar que soporta UTF-8 correctamente
    doc.font("Helvetica");

    // Título
    doc.fontSize(18)
      .text("Guía para rellenar el Modelo 303 – IVA Trimestral", { align: "center" })
      .moveDown(1.5);

    // Cabecera
    doc.fontSize(12)
      .text(`Periodo: ${from} a ${to}`)
      .text(`Cliente: ${req.user.email || "Desconocido"}`)
      .moveDown(1.5);

    // Resumen
    doc.font("Helvetica-Bold").text("Resumen del trimestre:", { underline: true });
    doc.moveDown(0.5);
    doc.font("Helvetica");
    doc.text(`• Base imponible ingresos: € ${baseIngresos.toFixed(2)}`);
    doc.text(`• IVA repercutido: € ${ivaRepercutido.toFixed(2)}`);
    doc.text(`• Base imponible gastos: € ${baseGastos.toFixed(2)}`);
    doc.text(`• IVA soportado: € ${ivaSoportado.toFixed(2)}`);
    doc.text(`• Resultado del trimestre: ${resultado < 0 ? " – € " + Math.abs(resultado).toFixed(2) + " (a devolver)" : "€ " + resultado.toFixed(2) + " (a ingresar)"}`);
    doc.moveDown(2);

    // Explicación de casillas
    doc.font("Helvetica-Bold").text("Cómo rellenar el Modelo 303:");
    doc.font("Helvetica").moveDown(0.5);
    doc.text(`Casilla 01: Base imponible operaciones interiores: € ${baseIngresos.toFixed(2)}`);
    doc.text(`Casilla 03: Cuota repercutida: € ${ivaRepercutido.toFixed(2)}`);
    doc.text(`Casilla 28: IVA soportado deducible: € ${ivaSoportado.toFixed(2)}`);
    doc.text(`Casilla 71: Resultado de la liquidación: ${resultado < 0 ? " – € " + Math.abs(resultado).toFixed(2) : "€ " + resultado.toFixed(2)}`);
    doc.moveDown(2);

    // Consejo y enlace
    doc.font("Helvetica-Bold").text("Consejo:");
    doc.font("Helvetica")
      .text("Guarda este PDF como referencia antes de presentar el modelo en la Sede Electrónica de la AEAT.")
      .moveDown(0.5)
      .fillColor("blue")
      .text("https://www.agenciatributaria.gob.es/", {
        link: "https://www.agenciatributaria.gob.es/",
        underline: true,
      })
      .fillColor("black")
      .moveDown(2);

    // Pie de página
    doc.fontSize(10).text("Emitido automáticamente por Factualix.", {
      align: "center",
    });

    doc.end();
  } catch (err) {
    console.error("❌ Error generando guía 303:", err);
    res.status(500).json({ error: "Error interno generando la guía 303." });
  }
});

// =========================================================
// 📄 Guía explicativa para rellenar el Modelo 130 – IRPF Autónomos
// =========================================================

/**
 * @swagger
 * /informes/export/guia-130:
 *   get:
 *     summary: Generar guía para rellenar el Modelo 130 (IRPF Autónomos)
 *     tags: [Informes]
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
 *     responses:
 *       200:
 *         description: Guía en PDF con las instrucciones para rellenar el Modelo 130
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       404:
 *         description: No se encontraron facturas en el período
 */
router.get("/export/guia-130", authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({ error: "Parámetros 'from' y 'to' requeridos." });
    }

    const where = { fecha: { gte: new Date(from), lte: new Date(to) } };
    if (req.user.role !== "admin") {
      if (!req.clientId) {
        return res.status(403).json({ error: "Client context missing" });
      }
      where.clientId = req.clientId;
    }

    const invoices = await prisma.invoice.findMany({ where });
    if (!invoices.length) {
      return res.status(404).json({ message: "No se encontraron facturas en este período." });
    }

    // Calcular totales
    const ingresos = invoices.filter(i => i.tipo === "ingreso");
    const gastos = invoices.filter(i => i.tipo === "gasto");
    const totalIngresos = ingresos.reduce((s, f) => s + (Number(f.importeTotal) || 0), 0);
    const totalGastos = gastos.reduce((s, f) => s + (Number(f.importeTotal) || 0), 0);
    const beneficio = totalIngresos - totalGastos;
    const irpf = beneficio > 0 ? beneficio * 0.20 : 0;

    // Generar PDF
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="guia_modelo_130_${from}_${to}.pdf"`);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.font("Helvetica");

    // Título
    doc.fontSize(18)
      .text("Guía para rellenar el Modelo 130 – IRPF Autónomos", { align: "center" })
      .moveDown(1.5);

    // Cabecera
    doc.fontSize(12)
      .text(`Periodo: ${from} a ${to}`)
      .text(`Cliente: ${req.user.email || "Desconocido"}`)
      .moveDown(1.5);

    // Resumen
    doc.font("Helvetica-Bold").text("Resumen del trimestre:", { underline: true });
    doc.moveDown(0.5);
    doc.font("Helvetica");
    doc.text(`• Total ingresos: € ${totalIngresos.toFixed(2)}`);
    doc.text(`• Total gastos deducibles: € ${totalGastos.toFixed(2)}`);
    doc.text(`• Beneficio neto: € ${beneficio.toFixed(2)}`);
    doc.text(`• IRPF estimado (20%): € ${irpf.toFixed(2)}`);
    doc.moveDown(2);

    // Explicación
    doc.font("Helvetica-Bold").text("Cómo rellenar el Modelo 130:");
    doc.font("Helvetica").moveDown(0.5);
    doc.text(`Casilla 01: Ingresos del trimestre (sin IVA) : € ${totalIngresos.toFixed(2)}`);
    doc.text(`Casilla 02: Gastos deducibles del trimestre : € ${totalGastos.toFixed(2)}`);
    doc.text(`Casilla 03: Diferencia (beneficio) : € ${beneficio.toFixed(2)}`);
    doc.text(`Casilla 07: Pago fraccionado (20% del beneficio) : € ${irpf.toFixed(2)}`);
    doc.moveDown(2);

    // Consejo
    doc.font("Helvetica-Bold").text("Consejo:");
    doc.font("Helvetica")
      .text("Este documento te ayuda a calcular las cifras para el Modelo 130. Revisa siempre la información en la Sede Electrónica de la AEAT antes de presentar el modelo.")
      .moveDown(0.5)
      .fillColor("blue")
      .text("https://www.agenciatributaria.gob.es/", {
        link: "https://www.agenciatributaria.gob.es/",
        underline: true,
      })
      .fillColor("black")
      .moveDown(2);

    // Pie
    doc.fontSize(10).text("Emitido automáticamente por Factualix.", { align: "center" });

    doc.end();
  } catch (err) {
    console.error("❌ Error generando guía 130:", err);
    res.status(500).json({ error: "Error interno generando la guía 130." });
  }
});


// =========================================================
// 📄 Guía explicativa para rellenar el Modelo 111 – Retenciones IRPF
// =========================================================

/**
 * @swagger
 * /informes/export/guia-111:
 *   get:
 *     summary: Generar guía para rellenar el Modelo 111 (Retenciones IRPF)
 *     tags: [Informes]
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
 *     responses:
 *       200:
 *         description: Guía en PDF con las instrucciones para rellenar el Modelo 111
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 *       404:
 *         description: No se encontraron facturas en el período
 */
router.get("/export/guia-111", authenticateToken, requireSameClientOrAdmin, async (req, res) => {
  try {
    const { from, to } = req.query;

    if (!from || !to) {
      return res.status(400).json({ error: "Parámetros 'from' y 'to' requeridos." });
    }

    const where = { fecha: { gte: new Date(from), lte: new Date(to) } };
    if (req.user.role !== "admin") {
      if (!req.clientId) {
        return res.status(403).json({ error: "Client context missing" });
      }
      where.clientId = req.clientId;
    }

    const invoices = await prisma.invoice.findMany({ where });
    if (!invoices.length) {
      return res.status(404).json({ message: "No se encontraron facturas en este período." });
    }

    // Calcular retenciones
    const retenidas = invoices.filter(i => i.retencion && Number(i.retencion) > 0);
    const totalBase = retenidas.reduce((s, f) => s + (Number(f.importeTotal) || 0), 0);
    const totalRetenido = retenidas.reduce((s, f) => s + (Number(f.retencion) || 0), 0);

    // Generar PDF
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="guia_modelo_111_${from}_${to}.pdf"`);

    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(res);
    doc.font("Helvetica");

    // Título
    doc.fontSize(18)
      .text("Guía para rellenar el Modelo 111 – Retenciones IRPF", { align: "center" })
      .moveDown(1.5);

    // Cabecera
    doc.fontSize(12)
      .text(`Periodo: ${from} a ${to}`)
      .text(`Cliente: ${req.user.email || "Desconocido"}`)
      .moveDown(1.5);

    // Resumen
    doc.font("Helvetica-Bold").text("Resumen del trimestre:", { underline: true });
    doc.moveDown(0.5);
    doc.font("Helvetica");
    doc.text(`• Total base sujeta a retención: € ${totalBase.toFixed(2)}`);
    doc.text(`• Total retenido a profesionales: € ${totalRetenido.toFixed(2)}`);
    doc.moveDown(2);

    // Explicación
    doc.font("Helvetica-Bold").text("Cómo rellenar el Modelo 111:");
    doc.font("Helvetica").moveDown(0.5);
    doc.text("Casilla 01: Número de perceptores (profesionales con retención).");
    doc.text(`Casilla 03: Base de retenciones practicadas : € ${totalBase.toFixed(2)}`);
    doc.text(`Casilla 04: Importe retenido : € ${totalRetenido.toFixed(2)}`);
    doc.text("Casilla 07: Resultado del ingreso : coincide con el importe retenido.");
    doc.moveDown(2);

    // Consejo
    doc.font("Helvetica-Bold").text("Consejo:");
    doc.font("Helvetica")
      .text("Esta guía te ayuda a conocer las cantidades retenidas a declarar en el Modelo 111. Verifica siempre la información antes de presentar el modelo.")
      .moveDown(0.5)
      .fillColor("blue")
      .text("https://www.agenciatributaria.gob.es/", {
        link: "https://www.agenciatributaria.gob.es/",
        underline: true,
      })
      .fillColor("black")
      .moveDown(2);

    // Pie
    doc.fontSize(10).text("Emitido automáticamente por Factualix.", { align: "center" });

    doc.end();
  } catch (err) {
    console.error("❌ Error generando guía 111:", err);
    res.status(500).json({ error: "Error interno generando la guía 111." });
  }
});

console.log("✅ Rutas de informes cargadas correctamente");
module.exports = router;