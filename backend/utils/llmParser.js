/**
 * @fileoverview
 * Utility that parses OCR text from invoices in Spanish or European formats
 * using an LLM (Llama 3 via Ollama or OpenAI). Returns structured JSON fields.
 *
 * Environment variables:
 *   LLM_PROVIDER=ollama | openai
 *   OLLAMA_HOST=http://localhost:11434
 *   OPENAI_API_KEY=your_openai_key
 */

const axios = require("axios");
const OpenAI = require("openai");

const PROVIDER = process.env.LLM_PROVIDER || "ollama";
const OLLAMA_HOST = process.env.OLLAMA_HOST || "http://localhost:11434";
const OPENAI_API_KEY = process.env.OPENAI_API_KEY || "";

/**
 * Parses invoice text (usually in Spanish) into structured JSON fields.
 * Supports supplier, invoice number, date, total, VAT, and currency.
 *
 * @param {string} rawText - Text extracted by Textract.
 * @returns {Promise<object>} Structured invoice data.
 */
async function parseInvoiceWithLLM(rawText) {
  const prompt = `
Eres un asistente experto en facturas españolas y europeas.
Tu tarea es leer el siguiente texto extraído por OCR (en español o parcialmente desordenado)
y devolver **únicamente** un JSON con estos campos:

{
  "proveedor": "",       // nombre o empresa emisora
  "numeroFactura": "",   // número o código de factura
  "fecha": "",           // formato ISO o DD/MM/YYYY
  "importeTotal": "",    // cantidad total sin símbolo €
  "iva": "",             // porcentaje numérico, sin símbolo %
  "moneda": ""           // EUR, USD, etc.
}

Normas:
- No añadas texto fuera del JSON.
- Si un dato no aparece, deja la cadena vacía.
- Reconoce formatos españoles: "IVA", "Total", "Factura nº", "Proveedor", etc.
- Las cantidades deben usar punto decimal (no coma).
- Si ves varias monedas o totales, elige el más probable según contexto.

IMPORTANTE:
- Devuelve SOLO un JSON válido.
- NO incluyas texto adicional, explicaciones ni comentarios.
- No uses // ni #.

Texto OCR:
"""${rawText}"""
`;

  try {
    let content = "";

    if (PROVIDER === "ollama") {
      console.log("🦙 Using Llama 3 (Ollama) for Spanish invoice parsing...");
      const response = await axios.post(`${OLLAMA_HOST}/api/generate`, {
        model: "llama3",
        prompt,
        stream: false,
      });
      content = response.data.response;
    } else if (PROVIDER === "openai") {
      console.log("🤖 Using OpenAI GPT model for Spanish invoice parsing...");
      const client = new OpenAI({ apiKey: OPENAI_API_KEY });
      const response = await client.chat.completions.create({
        model: "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.2,
      });
      content = response.choices[0].message.content;
    }

    console.log("📤 Raw LLM response:\n", content);

    // 🧹 Limpieza avanzada del texto devuelto por el modelo
    let clean = content
      .trim()
      .replace(/```json|```/gi, "")        // eliminar bloques markdown
      .replace(/\/\/.*$/gm, "")            // eliminar comentarios tipo //
      .replace(/#.*$/gm, "")               // eliminar comentarios tipo #
      .replace(/^.*?\{/, "{")              // recortar antes de la primera llave
      .replace(/\}[^}]*$/, "}");           // recortar después de la última llave

    const match = clean.match(/\{[\s\S]*\}/);
    const jsonPart = match ? match[0] : "{}";

    const parsed = JSON.parse(jsonPart);

    return {
      proveedor: parsed.proveedor || "",
      numeroFactura: parsed.numeroFactura || "",
      fecha: parsed.fecha || "",
      importeTotal: parsed.importeTotal || "",
      iva: parsed.iva || "",
      moneda: parsed.moneda || "EUR",
    };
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