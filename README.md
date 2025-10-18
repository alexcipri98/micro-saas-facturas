# Micro-SaaS de Gestión de Facturas en PDF

Este proyecto es un micro-SaaS para subir facturas en PDF y extraer automáticamente información clave (fecha, importe, proveedor, IVA).  
Actualmente la extracción de datos está preparada para integrarse con AWS Textract, pero se puede usar un mock mientras la cuenta AWS no esté activa.

---

## 🗂 Estructura del proyecto
micro-saas-facturas/
├─ frontend/        # Aplicación Next.js con React y TailwindCSS
├─ backend/
    ├─ index.js           # Punto de entrada del servidor
    ├─ routes/
    │   └─ upload.js      # Rutas relacionadas con subida de PDFs
    ├─ services/
    │   └─ textractService.js  # Funciones que usan AWS Textract
    ├─ middleware/
    │   └─ uploadMiddleware.js # Configuración de Multer
    ├─ uploads/           # Carpeta donde se guardan los PDFs
    ├─ .env
    └─ package.json
├─ infra/           # Infraestructura (opcional: scripts, Terraform, etc.)
├─ .gitignore       # Archivos y carpetas a ignorar por Git
├─ README.md        # Este archivo

---

## ⚙️ Tecnologías utilizadas

- **Frontend:** Next.js 14, React, TypeScript, TailwindCSS  
- **Backend:** Node.js, Express, Multer  
- **Servicios Cloud:** AWS Textract (pendiente de activación), S3 (opcional)  

---

## 🚀 Instalación y ejecución

### Backend

1. Entrar en la carpeta `backend`:
   ```bash
   cd backend

2.	Instalar dependencias:
   npm install

3.	Crear un archivo .env con las credenciales AWS (temporalmente puede usarse un mock):
AWS_ACCESS_KEY_ID=TU_ACCESS_KEY
AWS_SECRET_ACCESS_KEY=TU_SECRET_KEY
AWS_REGION=eu-west-1

4.	Ejecutar el servidor:
    node index.js
El backend correrá en http://localhost:3001.

### Frontend
1.	Entrar en la carpeta frontend:
    cd frontend

2.	Instalar dependencias:
    npm install

3.	Ejecutar la app:
    npm run dev
La app correrá en http://localhost:3000.

-----

📂 Uso
	1.	Abrir la app en el navegador (localhost:3000).
	2.	Subir un PDF de factura mediante el formulario.
	3.	Actualmente, se muestra un mock de procesamiento. Más adelante, se integrará AWS Textract para extraer los datos automáticamente.

⸻

🔜 Próximos pasos
	•	Integrar Textract para extraer automáticamente:
	•	Fecha de factura
	•	Importe total
	•	IVA
	•	Proveedor
	•	Guardar los datos extraídos en una base de datos (PostgreSQL o DynamoDB).
	•	Añadir autenticación de usuario y dashboard de facturas.

⸻

📝 Notas
	•	No subir nunca tu archivo .env al repositorio.
	•	Para el desarrollo local, puedes usar un mock de Textract para pruebas sin necesidad de la cuenta AWS activa.
