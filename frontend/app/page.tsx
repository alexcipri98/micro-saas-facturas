'use client';
import { useState } from 'react';
import axios from 'axios';

export default function Home() {
  const [file, setFile] = useState<File | null>(null);
  const [message, setMessage] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    try {
      setLoading(true);
      setMessage('');
      setText('');

      const res = await axios.post('http://localhost:3001/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setMessage(res.data.message);
      if (res.data.text) setText(res.data.text);
    } catch (err) {
      setMessage('❌ Error uploading or processing the file');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold mb-4">📄 Upload Invoice PDF</h1>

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
          className="mt-3 px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
        >
          {loading ? 'Processing...' : 'Upload & Analyze'}
        </button>
      </form>

      {message && <p className="mb-4 text-gray-700">{message}</p>}

      {text && (
        <div className="bg-gray-100 p-4 rounded shadow max-h-[400px] overflow-y-auto whitespace-pre-wrap">
          {text}
        </div>
      )}
    </div>
  );
}