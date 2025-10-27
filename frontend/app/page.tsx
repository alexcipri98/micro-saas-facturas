'use client';
import { useState } from 'react';
import axios from 'axios';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [clientEmail, setClientEmail] = useState('');
  const [message, setMessage] = useState('');
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://54.75.248.10:3001/upload';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setMessage('⚠️ Selecciona un archivo.');
    if (!clientEmail) return setMessage('⚠️ Introduce el email del cliente.');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('clientEmail', clientEmail);

    try {
      setLoading(true);
      setMessage('');
      setInvoiceData(null);

      const res = await axios.post(BACKEND_URL, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setMessage(res.data.message || '✅ Factura procesada correctamente');
      if (res.data.data) setInvoiceData(res.data.data);
    } catch (err: any) {
      console.error(err);
      setMessage(`❌ Error: ${err.response?.data?.error || 'Error al procesar la factura'}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">📄 Facturalix — Analizar factura</h1>

      <form onSubmit={handleSubmit} className="space-y-4 mb-6">
        <div>
          <label className="block font-medium text-gray-700 mb-1">📧 Email del cliente</label>
          <input
            type="email"
            value={clientEmail}
            onChange={(e) => setClientEmail(e.target.value.trim())}
            placeholder="Ej: facturas@inbound.facturalix.com"
            className="border p-2 rounded w-full"
          />
        </div>

        <div>
          <label className="block font-medium text-gray-700 mb-1">📎 Archivo PDF o imagen</label>
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            onChange={(e) => e.target.files && setFile(e.target.files[0])}
            className="border p-2 rounded w-full"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-3 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 w-full"
        >
          {loading ? 'Procesando...' : 'Subir y analizar'}
        </button>
      </form>

      {message && (
        <p className={`mb-4 text-center ${message.startsWith('❌') ? 'text-red-600' : 'text-gray-700'}`}>
          {message}
        </p>
      )}

      {invoiceData && (
        <div className="bg-white border rounded-lg shadow-md p-6 mt-4">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">
            🧾 Detalles extraídos de la factura
          </h2>
          <div className="grid grid-cols-2 gap-y-2 text-gray-700">
            <p><strong>📦 Proveedor:</strong></p>
            <p>{invoiceData.proveedor || '—'}</p>

            <p><strong>🧾 Nº de factura:</strong></p>
            <p>{invoiceData.numeroFactura || '—'}</p>

            <p><strong>📅 Fecha:</strong></p>
            <p>{invoiceData.fecha || '—'}</p>

            <p><strong>💰 Total:</strong></p>
            <p>{invoiceData.importeTotal ? `${Number(invoiceData.importeTotal).toFixed(2)} €` : '—'}</p>

            <p><strong>💸 IVA:</strong></p>
            <p>{invoiceData.iva ? `${invoiceData.iva}%` : '—'}</p>

            <p><strong>💱 Moneda:</strong></p>
            <p>{invoiceData.moneda || 'EUR'}</p>
          </div>

          <div className="mt-6 text-sm text-gray-500 border-t pt-3">
            <p>Esta información ha sido extraída automáticamente mediante OCR y Llama 3.</p>
          </div>
        </div>
      )}

      {!invoiceData && !loading && (
        <p className="text-gray-500 text-center mt-6">
          Sube una factura PDF o imagen para analizar su contenido.
        </p>
      )}
    </div>
  );
}