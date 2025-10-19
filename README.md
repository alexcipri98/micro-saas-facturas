# 🧾 PDF Invoice Management Micro-SaaS

This project is a **Micro-SaaS** that allows users to upload invoice PDFs and automatically extract key information such as **date**, **amount**, **supplier**, and **VAT**.  
It integrates with **AWS Textract** for OCR and **S3** for file storage, and can use mocks for local development without AWS access.

---

## 🗂 Project Structure
micro-saas-invoices/
├─ frontend/             # Next.js app with React and TailwindCSS
├─ backend/
│   ├─ index.js                # Server entry point
│   ├─ routes/
│   │   └─ upload.js           # PDF upload routes
│   ├─ services/
│   │   └─ textractService.js  # AWS Textract integration
│   ├─ middleware/
│   │   └─ uploadMiddleware.js # Multer configuration
│   ├─ utils/
│   │   └─ pdfConverter.js     # PDF to image conversion utilities
│   ├─ uploads/                # Temporary PDF storage
│   ├─ .env
│   └─ package.json
├─ infra/                # Optional: infrastructure scripts (e.g., Terraform)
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
- Multer for file uploads  
- Jest for unit testing  

### **Cloud Services**
- AWS Textract (text extraction)  
- AWS S3 (PDF storage)  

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

-----

### 📂 How to Use
1.	Open the app in your browser at http://localhost:3000.
2.	Upload an invoice PDF using the form.
3.	The backend processes the file using AWS Textract.
4.	The extracted text is displayed directly in the UI.
5.	Temporary image files used during processing are automatically deleted.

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
	•	Improve AWS Textract data extraction for:
	•	Invoice date
	•	Total amount
	•	VAT
	•	Supplier name
	•	Store extracted data in a database (PostgreSQL or DynamoDB).
	•	Add user authentication and invoice dashboard.
	•	Implement CI/CD pipeline with GitHub Actions.
	•	Deploy to AWS (Elastic Beanstalk, ECS, or Lambda).

⸻

### 🧩 Notes
	•	Never commit your .env file to version control.
	•	You can mock AWS Textract locally during development.
	•	Temporary images are created and deleted automatically after use.
	•	The project uses AWS SDK v2, which is being migrated to v3 for long-term maintenance.