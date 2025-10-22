/**
 * Robust, multi-format invoice parser with confidence scoring.
 *
 * Extracts structured invoice data (supplier, invoice number, date, total, vat)
 * from OCR text. Designed to handle diverse invoice layouts (EU/US/ES formats).
 * 
 * Each field includes:
 *  - value: extracted data
 *  - confidence: 0–1 float (heuristic score)
 *  - snippet: text fragment where the match was found
 * 
 * Returns overall confidence and a "reviewSuggested" flag if low-confidence.
 */

const MONTHS = [
  'jan','feb','mar','apr','may','jun','jul','aug','sep','sept','oct','nov','dec',
  'enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'
];

// --- Normalization helpers ---

function normalizeText(raw) {
  return raw
    .replace(/\u00A0/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // remove accents
    .replace(/\r/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[ ]{2,}/g, ' ')
    .trim();
}

function toLines(text) {
  return text.split(/\n/).map(l => l.trim()).filter(Boolean);
}

function safeParseFloat(numStr) {
  if (!numStr) return null;
  let s = numStr.replace(/\s/g, '');
  if (s.indexOf('.') !== -1 && s.indexOf(',') !== -1) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.indexOf(',') !== -1 && s.indexOf('.') === -1) {
    s = s.replace(',', '.');
  }
  s = s.replace(/[^\d\.\-]/g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

function score(base = 0.1, boosts = []) {
  let s = base + boosts.reduce((a,b)=>a+b,0);
  return Math.min(1, Math.max(0, Math.round(s*100)/100));
}

function findNearNumber(lines, index, window = 2) {
  const candidates = [];
  for (let d = 0; d <= window; d++) {
    for (const dir of [-1, 1]) {
      const i = index + dir * d;
      if (i >= 0 && i < lines.length) {
        const nums = lines[i].match(/([0-9]+[.,\s]?[0-9]{0,3}[.,][0-9]{2,})/g) || [];
        for (const n of nums) candidates.push({ value: n, line: lines[i], distance: Math.abs(i - index) });
      }
    }
  }
  return candidates;
}

// --- Date parsing ---
function parseDateFromString(s) {
  if (!s) return null;
  s = s.trim();

  let m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (m) {
    let [_, d, mo, y] = m;
    if (y.length === 2) y = '20' + y;
    return `${y}-${mo.padStart(2,'0')}-${d.padStart(2,'0')}`;
  }

  m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (m) {
    let [_, y, mo, d] = m;
    return `${y}-${mo.padStart(2,'0')}-${d.padStart(2,'0')}`;
  }

  m = s.match(/^(\d{1,2})\s+([a-zA-ZñÑ]+)\s+(\d{2,4})$/i);
  if (m) {
    const [_, d, mon, y] = m;
    const monIndex = MONTHS.findIndex(x => mon.toLowerCase().startsWith(x));
    const month = (monIndex >= 0) ? String((monIndex % 12) + 1).padStart(2,'0') : '01';
    const year = y.length === 2 ? '20' + y : y;
    return `${year}-${month}-${d.padStart(2,'0')}`;
  }

  return s;
}

// --- Extraction logic per field ---

function extractSupplier(lines) {
  const keys = ['proveedor', 'vendor', 'supplier', 'empresa', 'arrendador', 'emisor', 'issued by'];
  for (let i=0;i<lines.length;i++){
    const ln = lines[i].toLowerCase();
    for (const k of keys) {
      if (ln.includes(k)) {
        const m = lines[i].match(new RegExp(k + '[:\\-\\s]*([A-Za-z0-9\\s\\.\\-&,]+)', 'i'));
        if (m && m[1]) return { value: m[1].trim(), confidence: score(0.3,[0.4]), snippet: lines[i] };
        if (i+1 < lines.length) return { value: lines[i+1].trim(), confidence: score(0.2,[0.35]), snippet: lines[i] + ' / ' + lines[i+1] };
      }
    }
  }
  const header = lines.slice(0,6).find(l => !/invoice|factura|fecha|total|iva|importe/i.test(l));
  return header ? { value: header.trim(), confidence: 0.3, snippet: header } : { value: null, confidence: 0, snippet: null };
}

function extractInvoiceNumber(lines, fullText) {
  const patterns = [
    /factura[\s\:\-]*n[oº\.\s]*([0-9\-\/\s]+)/i,
    /invoice[\s\:\-]*#?\.?\s*([0-9\-\/\s]+)/i,
    /no\.\s*([0-9]{2,})/i,
    /n[ºo]\s*([0-9]{2,})/i,
    /ref[:\s]*([A-Z0-9\-\/]{3,})/i
  ];
  for (const ln of lines) {
    for (const p of patterns) {
      const m = ln.match(p);
      if (m && m[1]) return { value: m[1].trim().replace(/\s+/g,' '), confidence: score(0.3,[0.4]), snippet: ln };
    }
  }
  return { value: null, confidence: 0, snippet: null };
}

function extractTotal(lines) {
  const patterns = [
    /total(?:\s+(?:factura|a\s+(?:ingresar|pagar)|general|amount))?[:\s-]*([0-9\.,\s]+)\s*(€|eur|euros)?/i,
    /(importe(?:\s+total)?|total\s+importe)[:\s-]*([0-9\.,\s]+)\s*(€|eur)?/i,
    /(amount\s+due|total\s+due)[:\s-]*([0-9\.,\s]+)\s*(\$|€)?/i,
  ];
  for (let i=lines.length-1;i>=0;i--) {
    const ln = lines[i];
    for (const p of patterns) {
      const m = ln.match(p);
      if (m) {
        const raw = (m[1] || m[2] || '').trim();
        const val = safeParseFloat(raw);
        if (val !== null) {
          const conf = score(0.3,[/€|\$|eur/i.test(ln)?0.4:0.1, i>lines.length*0.6?0.2:0]);
          return { value: val, confidence: conf, snippet: ln };
        }
      }
    }
  }
  // fallback: keyword search
  for (let i=0;i<lines.length;i++){
    if (/total|importe/i.test(lines[i])) {
      const cands = findNearNumber(lines, i, 3);
      if (cands.length) {
        const best = cands[0];
        const val = safeParseFloat(best.value);
        if (val !== null) return { value: val, confidence: score(0.2,[0.35]), snippet: best.line };
      }
    }
  }
  return { value: null, confidence: 0, snippet: null };
}

function extractVAT(lines) {
  for (const ln of lines) {
    const m = ln.match(/(iva|vat|tax)[^\d]{0,10}([0-9]{1,2})\s*%/i);
    if (m) return { value: parseInt(m[2]), confidence: score(0.3,[0.4]), snippet: ln };
  }
  return { value: null, confidence: 0, snippet: null };
}

function extractDate(lines) {
  const regexes = [
    /(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4})/,
    /(\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})/,
    new RegExp('(\\d{1,2}\\s+(?:' + MONTHS.join('|') + ')\\s+\\d{2,4})','i')
  ];
  for (const ln of lines) {
    for (const r of regexes) {
      const m = ln.match(r);
      if (m) return { value: parseDateFromString(m[1]), confidence: 0.6, snippet: ln };
    }
  }
  return { value: null, confidence: 0, snippet: null };
}

// --- Core logic ---

function parseInvoice(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    return { supplier:null, invoiceNumber:null, date:null, total:null, vat:null, overallConfidence:0, reviewSuggested:true };
  }

  const text = normalizeText(rawText);
  const lines = toLines(text);

  const supplier = extractSupplier(lines, text);
  const invoiceNumber = extractInvoiceNumber(lines, text);
  const date = extractDate(lines, text);
  const total = extractTotal(lines, text);
  const vat = extractVAT(lines, text);

  const fields = [supplier, invoiceNumber, date, total, vat];
  const confidences = fields.map(f => f.confidence || 0);
  const overall = confidences.reduce((a,b)=>a+b,0)/confidences.length;

  return {
    supplier,
    invoiceNumber,
    date,
    total,
    vat,
    overallConfidence: Math.round(overall*100)/100,
    reviewSuggested: overall < 0.6
  };
}

module.exports = { parseInvoice };