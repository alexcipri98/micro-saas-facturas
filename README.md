## 🧾 Facturalix — Automated Invoice Management Micro-SaaS

Facturalix is a serverless micro-SaaS that automatically receives invoices via email, extracts key data, and stores them in a structured format.
It integrates AWS SES, S3, Lambda, Textract, Supabase, Prisma, and Llama 3 (Ollama) to deliver a full end-to-end automated system — from inbound emails to intelligent invoice analysis.

⸻

## 🧩 System Overview

Each client can send invoices by email to a single central inbox (facturas@facturalix.com).
The system identifies the sender automatically and associates each invoice with the correct client.

Inbound flow:
	1.	Amazon SES captures the email and stores it as a .eml file in S3.
	2.	A Lambda function (ProcessIncomingInvoice) is triggered automatically.
	3.	The Lambda:
	•	Parses the .eml with mailparser.
	•	Extracts PDF or image attachments.
	•	Detects the sender email (From:) to identify the client.
	•	Sends each valid attachment to the backend /upload endpoint.
	4.	The backend (Express on EC2):
	•	Uploads the file to S3.
	•	Extracts text with AWS Textract.
	•	Parses the text semantically with Llama 3.
	•	Enforces plan limits (FREE_TRIAL, BASIC, PREMIUM, UNLIMITED).
	•	Saves structured data to Supabase via Prisma ORM.
	•	Sends email notifications when limits are reached or trials expire.

⸻

## 🧱 Core Features

✅ Email ingestion via AWS SES + Lambda
✅ Smart invoice parsing (Textract + Llama 3 or GPT)
✅ Free trial system (90-day FREE_TRIAL plan)
✅ Plan-based limits (number of invoices/month)
✅ Email notifications when limits/trials expire
✅ Full authentication system (JWT)
✅ Password recovery via secure email link
✅ REST API with Swagger documentation
✅ Frontend (Next.js) for login, signup, and dashboard

## 🗂 Project Structure

micro-saas-facturas/
├─ frontend/
│  ├─ assets/              # HTML, CSS, JS (login, register, etc.)
│  ├─ login.html           # Login page
│  ├─ registro.html        # Free trial signup
│  ├─ recuperar.html       # Password reset page
│  ├─ suscripcion.html     # Subscription management (Stripe integration soon)
│  └─ assets/js/
│     ├─ login.js          # Handles login + JWT
│     ├─ registro.js       # Handles FREE_TRIAL signup
│     ├─ recuperar.js      # Handles password recovery flow
│     └─ config.js         # Backend URL config
│
├─ backend/
│  ├─ index.js             # Express entry point
│  ├─ routes/
│  │  ├─ auth.js           # Login, register, reset password
│  │  ├─ upload.js         # PDF/image upload + LLM parsing
│  │  ├─ invoices.js       # CRUD for invoices + plan limit check
│  │  ├─ client.js         # Manage clients
│  │  └─ temp.js           # Export invoices to Excel
│  ├─ services/
│  │  ├─ prismaClient.js   # Prisma instance
│  │  ├─ invoiceService.js # Save invoices + enforce plan limits
│  │  ├─ textractService.js# AWS Textract OCR
│  │  └─ emailService.js   # Nodemailer email logic
│  ├─ utils/
│  │  ├─ pdfConverter.js   # PDF → image conversion
│  │  └─ llmParser.js      # Llama 3 or GPT invoice parser
│  ├─ prisma/
│  │  └─ schema.prisma     # DB schema (Client, Invoice, User)
│  ├─ uploads/             # Temp local uploads
│  └─ .env.example         # Example env config
│
├─ infra/
│  ├─ lambda.js            # ProcessIncomingInvoice Lambda (SES → S3 → backend)
│  ├─ ses.json             # SES inbound rule set
│  └─ policy.json          # IAM roles and permissions
└─ README.md

---

## 🧠 Data Model (Prisma)

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

/// Cliente/empresa
model Client {
  id          Int        @id @default(autoincrement())
  name        String?
  email       String     @unique
  alias       String     @unique
  domain      String?
  createdAt   DateTime   @default(now())
  plan        PlanType   @default(FREE_TRIAL)
  trialEndsAt DateTime?  @db.Timestamptz(6)
  invoices    Invoice[]
  UsageLog    UsageLog[]
  users       User[]

  @@index([alias])
}

/// Factura procesada
model Invoice {
  id            Int        @id @default(autoincrement())
  clientId      Int
  proveedor     String?
  numeroFactura String?
  fecha         DateTime?
  importeTotal  Decimal?   @db.Decimal(12, 2)
  iva           Decimal?   @db.Decimal(12, 2)
  moneda        String?    @default("EUR")
  s3Url         String?
  extractedText String?
  modelUsed     String     @default("llama3")
  createdAt     DateTime   @default(now())
  tipo          String?
  client        Client     @relation(fields: [clientId], references: [id])
  UsageLog      UsageLog[]

  @@index([clientId, createdAt])
  @@index([clientId, fecha])
  @@index([numeroFactura])
}

model User {
  id             Int             @id @default(autoincrement())
  clientId       Int?
  email          String          @unique
  passwordHash   String
  role           String          @default("user")
  createdAt      DateTime        @default(now())
  PasswordResets PasswordReset[]
  client         Client?         @relation(fields: [clientId], references: [id])
}

/// This model contains row level security and requires additional setup for migrations. Visit https://pris.ly/d/row-level-security for more info.
model leads {
  id         BigInt    @id @default(autoincrement())
  name       String?
  email      String?   @unique
  created_at DateTime? @default(now()) @db.Timestamptz(6)
}

model PasswordReset {
  id        Int      @id @default(autoincrement())
  token     String   @unique
  userId    Int
  expiresAt DateTime
  user      User     @relation(fields: [userId], references: [id])
}

/// This table contains check constraints and requires additional setup for migrations. Visit https://pris.ly/d/check-constraints for more info.
model UsageLog {
  id        Int       @id @default(autoincrement())
  clientId  Int
  invoiceId Int?
  action    String    @default("CREATE_INVOICE")
  status    String
  message   String?
  createdAt DateTime? @default(now()) @db.Timestamptz(6)
  Client    Client    @relation(fields: [clientId], references: [id], onDelete: Cascade, onUpdate: NoAction)
  Invoice   Invoice?  @relation(fields: [invoiceId], references: [id], onUpdate: NoAction)

  @@index([clientId], map: "idx_usagelog_client")
  @@index([createdAt], map: "idx_usagelog_createdAt")
}

enum PlanType {
  FREE_TRIAL
  BASIC
  PREMIUM
  UNLIMITED
}

---

## ⚙️ Technologies Used

Backend
	•	Node.js + Express
	•	Prisma ORM + Supabase (PostgreSQL)
	•	AWS SDK v3 (S3, Textract)
	•	Nodemailer (SMTP for transactional emails)
	•	Llama 3 via Ollama (or OpenAI GPT fallback)
	•	JSON Web Tokens (JWT)
	•	Swagger UI for API docs

Frontend
	•	Vanilla JS + HTML + TailwindCSS
	•	JWT-based session storage
	•	Minimal onboarding flow:
	•	Login
	•	Register (FREE_TRIAL)
	•	Forgot password
	•	Subscription page (Stripe integration soon)

Cloud Stack
	•	AWS SES (email intake)
	•	AWS S3 (inbound + processed files)
	•	AWS Lambda (serverless processor)
	•	AWS Textract (OCR extraction)
	•	AWS CloudWatch (logs)
	•	EC2 (backend host)
	•	Supabase (managed PostgreSQL)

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
DATABASE_URL=postgresql://<user>:<pass>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres
JWT_SECRET=your_secret
SMTP_HOST=smtp.yourprovider.com
SMTP_PORT=587
SMTP_USER=no-reply@facturalix.com
SMTP_PASS=yourpassword
AWS_ACCESS_KEY_ID=your_key
AWS_SECRET_ACCESS_KEY=your_secret
AWS_REGION=eu-west-1
AWS_BUCKET=micro-saas-facturas-alex-euwest1
LLM_PROVIDER=ollama
OLLAMA_HOST=http://localhost:11434
BACKEND_URL=http://<ec2-ip>:3001/upload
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

## 📧 Email Automation

Handled by services/emailService.js via Nodemailer:
	•	🔐 Password reset (secure link, 30 min expiry)
	•	⚠️ Plan limit reached notification
	•	🕓 Trial expired notification (uses same template as limit reached)

SMTP is configurable; defaults to port 587 (STARTTLS).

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

### 🧩 Notes
	•	Never commit your .env file.
	•	AWS SDK has been upgraded to v3 for long-term support.
	•	Temporary image files are created and automatically deleted after processing.
	•	Supports both PDFs and images (JPG/PNG) for maximum compatibility.