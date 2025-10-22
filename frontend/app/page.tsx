'use client';
import { useState } from 'react';
import axios from 'axios';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [invoiceData, setInvoiceData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      setLoading(true);
      setMessage('');
      setInvoiceData(null);

      const res = await axios.post('http://192.168.1.204:3001/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setMessage(res.data.message);
      if (res.data.data) setInvoiceData(res.data.data);
    } catch (err) {
      setMessage('❌ Error uploading or processing the file');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">📄 Upload Invoice PDF</h1>

      <form onSubmit={handleSubmit} className="mb-6">
        <input
          type="file"
          accept="application/pdf"
          onChange={e => e.target.files && setFile(e.target.files[0])}
          className="border p-2 rounded w-full"
        />
        <button
          type="submit"
          disabled={loading}
          className="mt-3 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
        >
          {loading ? 'Processing...' : 'Upload & Analyze'}
        </button>
      </form>

      {message && <p className="mb-4 text-gray-700">{message}</p>}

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
            <p>Esta información ha sido extraída automáticamente del PDF.</p>
          </div>
        </div>
      )}

      {!invoiceData && !loading && (
        <p className="text-gray-500 text-center mt-6">Upload a PDF invoice to analyze its contents.</p>
      )}
    </div>
  );
}