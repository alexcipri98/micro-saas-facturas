/**
 * @fileoverview
 * Parses OCR text from invoices using Groq (Llama 3.1 70B).
 * Returns structured JSON with Spanish invoice details.
 */

const Groq = require("groq-sdk");

const MODEL = process.env.LLM_MODEL || "llama-3.1-8b-instant";
const API_KEY = process.env.GROQ_API_KEY;

if (!API_KEY) throw new Error("❌ Missing GROQ_API_KEY in .env");

const client = new Groq({ apiKey: API_KEY });

async function parseInvoiceWithLLM(rawText) {
  const prompt = `
Extrae la información de la siguiente factura en formato JSON estricto.

{
  "proveedor": "",
  "numeroFactura": "",
  "fecha": "",
  "importeTotal": "",
  "iva": "",
  "moneda": ""
}

Reglas:
- SOLO devuelve JSON válido (sin markdown, sin texto adicional)
- Campos vacíos si no se detectan
- Formato de fecha: YYYY-MM-DD si es posible
- Importe con punto decimal (no coma)
- Moneda: EUR si aparece símbolo € o es factura española

Texto OCR:
"""${rawText}"""
`;

  try {
    const chat = await client.chat.completions.create({
      model: MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.1,
      response_format: { type: "json_object" }
    });

    const responseText = chat.choices[0].message.content.trim();
    console.log("📤 Raw LLM Response:", responseText);

    return JSON.parse(responseText);

  } catch (err) {
    console.error("❌ LLM parsing error:", err.message);
    return {
      proveedor: "",
      numeroFactura: "",
      fecha: "",
      importeTotal: "",
      iva: "",
      moneda: "EUR",
    };
  }
}

module.exports = { parseInvoiceWithLLM };