# 🧾 PDF Invoice Management Micro-SaaS

This project is a **Micro-SaaS** that allows users to upload invoice PDFs and automatically extract key information such as **date**, **amount**, **supplier**, and **VAT**.  
It integrates **AWS Textract** for OCR, **S3** for file storage, and **Llama 3 (Ollama)** or **OpenAI GPT** for intelligent invoice parsing.

---

## 🗂 Project Structure
micro-saas-invoices/
├─ frontend/             # Next.js app with React and TailwindCSS
├─ backend/
│   ├─ index.js                # Server entry point
│   ├─ routes/
│   │   └─ upload.js           # PDF & image upload routes
│   ├─ services/
│   │   └─ textractService.js  # AWS Textract integration (OCR)
│   ├─ middleware/
│   │   └─ uploadMiddleware.js # Multer configuration
│   ├─ utils/
│   │   ├─ pdfConverter.js     # PDF → image conversion utilities
│   │   └─ llmParser.js        # Uses Llama 3 or GPT to extract structured data
│   ├─ uploads/                # Temporary PDF storage
│   ├─ .env
│   └─ package.json
├─ infra/                # Optional: infrastructure scripts (Terraform, etc.)
├─ .gitignore
└─ README.md

---

## ⚙️ Technologies Used

### **Frontend**
- Next.js 14  
- React + TypeScript  
- TailwindCSS  

### **Backend**
- Node.js + Express  
- AWS SDK v3  
- Multer for file uploads  
- Jest + Supertest for testing  
- Llama 3 (via Ollama) or OpenAI for invoice parsing

### **Cloud Services**
- AWS Textract (OCR text extraction)  
- AWS S3 (PDF & image storage)

---

## 🚀 Setup & Execution

### 🧩 Backend

1. Navigate to the backend directory:
   ```bash
   cd backend

2. Install dependencies:
   npm install

3.	Create a .env file with your AWS credentials:
AWS_ACCESS_KEY_ID=YOUR_ACCESS_KEY
AWS_SECRET_ACCESS_KEY=YOUR_SECRET_KEY
AWS_REGION=eu-west-1
AWS_BUCKET=your-s3-bucket-name

# LLM configuration
LLM_PROVIDER=ollama      # or "openai"
OLLAMA_HOST=http://localhost:11434
OPENAI_API_KEY=your_openai_key_if_used

4.	Run the backend server:
    node index.js
The backend will be available at: http://localhost:3001

### 💻 Frontend
1.	Navigate to the frontend directory:
    cd frontend

2.	Install dependencies:
    npm install

3.	Start the app:
    npm run dev
The frontend will be available at: http://localhost:3000

### 📱 Accessing from Another Device

You can access your frontend from any device on the same Wi-Fi network:
1.	Find your local IP:
ipconfig getifaddr en0

2.	Start Next.js listening on all interfaces:
npm run dev -- -H 0.0.0.0

3. Visit from another device
http://192.168.1.45:3000

4.	Update the backend URL in your frontend (page.tsx):
const res = await axios.post('http://192.168.1.45:3001/upload', formData, {
  headers: { 'Content-Type': 'multipart/form-data' },
});

-----

### 📂 How to Use
1.	Upload a PDF or image (JPG, PNG) of an invoice.
2.	The backend:
•	Uploads it to S3.
•	Extracts text using AWS Textract (OCR).
•	Passes that text to Llama 3 (or OpenAI GPT) for smart parsing.
3.	The LLM returns structured JSON:
    {
        "proveedor": "ACME S.L.",
        "numeroFactura": "F-2024-003",
        "fecha": "2024-03-12",
        "importeTotal": "1320.50",
        "iva": "21",
        "moneda": "EUR"
    }

⸻

### 🧪 Running Tests

Unit and integration tests are managed with Jest and Supertest.

Run all tests from the backend folder:
    npm test

Example test coverage:
	•	pdfConverter → ensures PDFs are correctly converted to temporary images.
	•	uploadRouter → verifies /upload endpoint returns expected responses.
	•	textractService → mocks AWS Textract to test extraction logic safely.

⸻

### 🧠 Next Steps
	•	Enhance LLM prompts for better accuracy across invoice formats.
	•	Add automatic confidence scoring and fallback parsing.
	•	Store structured invoice data in a database (PostgreSQL or DynamoDB).
	•	Add user authentication and invoice dashboard.
	•	CI/CD pipeline with GitHub Actions.
	•	Deploy to AWS (Elastic Beanstalk, ECS, or Lambda).

⸻

### 🧩 Notes
	•	Never commit your .env file.
	•	AWS SDK has been upgraded to v3 for long-term support.
	•	Temporary image files are created and automatically deleted after processing.
	•	Supports both PDFs and images (JPG/PNG) for maximum compatibility.
	•	Llama 3 (via Ollama) runs fully locally for privacy-friendly parsing.