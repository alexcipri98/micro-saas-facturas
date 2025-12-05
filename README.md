# 🧾 PDF Invoice Management Micro-SaaS (Facturalix)

Facturalix is a serverless Micro-SaaS designed to automatically receive, process, and extract key data from invoices sent by email.
It integrates AWS SES, S3, Lambda, EC2, Supabase, Textract, and Llama 3 (Ollama) to provide an end-to-end automated invoice ingestion and analysis system.

---

## 🧩 System Overview

Each client is assigned a unique inbound email address, such as:
    client1@inbound.facturalix.com
    empresaX@inbound.facturalix.com

When an email is received:
1.	Amazon SES captures the email and stores it as a .eml file in S3.
2.	A new-file event triggers the Lambda function ProcessIncomingInvoice.
3.	Lambda:
    •	Parses the email with mailparser.
    •	Extracts PDFs or image attachments.
    •	Detects the client alias (e.g. client1).
    •	Sends each attachment to the backend via HTTP POST.
4.	The backend (running on EC2) uploads the file to S3, extracts text with AWS Textract, analyzes it with Llama 3, and saves structured data in Supabase using Prisma ORM.

---

## 🗂 Project Structure

micro-saas-facturas/
├─ frontend/             # Next.js app with React and TailwindCSS
├─ backend/
│  ├─ index.js                # Express server entry point
│  ├─ routes/
│  │  └─ upload.js            # PDF & image upload routes
│  │  └─ auth.js              # Authentication for users
│  │  └─ client.js            # Manage clients
│  │  └─ invoices.js          # Related with the invoices
│  │  └─ temp.js              # Generate and export excell
│  ├─ services/
│  │  ├─ textractService.js   # AWS Textract integration (OCR)
│  │  └─ invoiceService.js    # Supabase + Prisma logic
│  ├─ utils/
│  │  ├─ pdfConverter.js      # PDF → image conversion utilities
│  │  └─ llmParser.js         # Uses Llama 3 or GPT for parsing
│  ├─ prisma/
│  │  └─ schema.prisma        # Database schema (Client, Invoice, User)
│  ├─ scripts/
│  │  └─ createClient.js      # Script to create clients in the DB
│  ├─ uploads/                # Temporary PDF storage
│  ├─ .env                    # local env example (DO NOT COMMIT)
│  └─ package.json
├─ infra/                    # AWS infrastructure (SES, S3, Lambda)
└─ README.md

---

## 🧠 Data Model (Prisma)

model Client {
  id        Int       @id @default(autoincrement())
  name      String?
  /// Email “propietario” o de contacto del cliente (único)
  email     String    @unique
  /// Alias único que se usa desde el destinatario del correo
  /// Ejemplo: 'cliente1' en cliente1@inbound.facturalix.com
  alias     String    @unique
  domain    String?   // Dominio opcional
  createdAt DateTime  @default(now())

  /// Relaciones
  invoices  Invoice[]
  users     User[]

  @@index([alias])
}

model Invoice {
  id             Int       @id @default(autoincrement())
  clientId       Int
  tipo           String    @default("gasto") // "gasto" o "ingreso"
  proveedor      String?
  numeroFactura  String?
  fecha          DateTime? // Prisma lo parsea si viene como YYYY-MM-DD
  importeTotal   Decimal?  @db.Decimal(12, 2)
  iva            Decimal?  @db.Decimal(12, 2)
  moneda         String?   @default("EUR")
  s3Url          String?   // URL del PDF original en S3
  extractedText  String?   // OCR bruto (TEXT)
  modelUsed      String    @default("llama3")
  createdAt      DateTime  @default(now())

  /// Relaciones
  client         Client    @relation(fields: [clientId], references: [id])

  /// Índices
  @@index([clientId, createdAt])
  @@index([clientId, fecha])
  @@index([numeroFactura])
}

model User {
  id            Int      @id @default(autoincrement())
  clientId      Int?
  email         String   @unique
  passwordHash  String
  role          String   @default("user") // admin | viewer | accountant
  createdAt     DateTime @default(now())

  /// Relaciones
  client        Client?  @relation(fields: [clientId], references: [id])
}

---

## ⚙️ Technologies Used

Frontend
	•	Next.js 14
	•	React + TypeScript
	•	TailwindCSS

Backend
	•	Node.js + Express
	•	AWS SDK v3
	•	Multer for file uploads
	•	Prisma ORM
	•	Supabase (PostgreSQL)
	•	Llama 3 (via Ollama) or OpenAI GPT

Cloud Services
	•	Amazon SES → email intake
	•	Amazon S3 → raw .eml & invoice storage
	•	AWS Lambda → serverless event handler
	•	AWS Textract → OCR text extraction
	•	Amazon CloudWatch → logging and metrics
	•	EC2 → backend runtime

---

## 🚀 Setup & Execution

### 🧩 Backend

1. Navigate to the backend directory:
    ```bash
    cd backend
    ```
2. Install dependencies:
    ```bash
    npm install
    ```
3. Create a `.env` file with your AWS and DB credentials (example keys):

```
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=eu-west-1
AWS_BUCKET=micro-saas-facturas-alex-euwest1
BACKEND_URL=http://your-ec2-ip:3001/upload
DATABASE_URL=postgresql://postgres.<id>:<password>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres
```

4. Run the backend:
    ```bash
    node index.js
    ```

The backend logs a startup message and Swagger docs are available at `http://localhost:3001/api/docs` by default.

Note: the backend includes basic security middleware (Helmet, CORS and express-rate-limit). Adjust allowed origins and rate limit values in `backend/index.js` if needed.

## 💻 Frontend
1. Navigate to the frontend directory:
    ```bash
    cd frontend
    npm install
    npm run dev
    ```

You can access it from another device in your network:
    ipconfig getifaddr en0
    npm run dev -- -H 0.0.0.0
Then update the backend endpoint inside your frontend upload component.

## ☁️ AWS Deployment Summary
	•	Lambda Role: read from S3 + write to CloudWatch
	•	Buckets:
	•	facturalix-incoming-mails → incoming .eml
	•	micro-saas-facturas-alex-euwest1 → processed PDFs
	•	EC2: Ubuntu 22.04, backend on port 3001
	•	Supabase: PostgreSQL managed DB
	•	Frontend: optional Next.js client for upload testing

# LLM configuration
LLM_PROVIDER=ollama      # or "openai"
OLLAMA_HOST=http://localhost:11434
OPENAI_API_KEY=your_openai_key_if_used

4.	Run the backend server:
    node index.js
The backend will be available at: http://localhost:3001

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

### 🧰 Maintenance
	•	Restart EC2 backend manually:
        ssh -i key.pem ubuntu@<ec2-ip>
        cd ~/micro-saas-facturas/backend
        node index.js
    •	Monitor Lambda in CloudWatch
	•	Verify DB with psql or npx prisma db pull
	•	Check incoming emails in facturalix-incoming-mails bucket
	•	Ensure IAM permissions for S3 + logs

⸻

### 🗺 Roadmap
	1.	Deploy Llama 3 on GPU EC2 with a private API
	2.	Add client authentication and registration
	3.	Build an admin dashboard
	4.	Automate Lambda deployments with GitHub Actions
	5.	Add centralized logging and cost alerts
	6.	Expand alias management for business clients

----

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