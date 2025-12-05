const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: false, // false para puerto 587
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * 📧 Envío genérico (puede enviar texto o HTML)
 */
async function sendEmail(to, subject, text, html = null) {
  const mailOptions = {
    from: '"Factualix" <facturas@facturalix.com>',
    to,
    subject,
    text,
    ...(html ? { html } : {}),
  };

  await transporter.sendMail(mailOptions);
  console.log(`📨 Email real enviado a ${to}`);
}

/**
 * 🔐 Envío de correo específico para recuperación de contraseña
 */
async function sendPasswordResetEmail(to, resetUrl) {
  const subject = "Recupera tu contraseña - Factualix";

  const html = `
    <div style="font-family: Arial, sans-serif; color: #333; padding: 20px; max-width: 500px; margin:auto;">
      <div style="text-align:center; margin-bottom:20px;">
        <img src="https://app.facturalix.com/assets/img/logoFacturalix.png" alt="Factualix" style="width:120px;">
      </div>
      <h2 style="color:#1a73e8;">🔐 Recupera tu contraseña</h2>
      <p>Hola,</p>
      <p>Has solicitado restablecer tu contraseña. Haz clic en el siguiente botón para continuar:</p>
      <p style="text-align:center; margin: 30px 0;">
        <a href="${resetUrl}" 
           style="background-color:#1a73e8; color:white; padding:12px 24px; text-decoration:none; border-radius:6px; display:inline-block;">
           Restablecer contraseña
        </a>
      </p>
      <p>Si el botón no funciona, copia y pega este enlace en tu navegador:</p>
      <p style="word-break:break-all;">
        <a href="${resetUrl}" style="color:#1a73e8;">${resetUrl}</a>
      </p>
      <p>⚠️ Este enlace caduca en 30 minutos.</p>
      <hr style="margin-top:40px; border:none; border-top:1px solid #ddd;">
      <p style="font-size:12px; color:#777;">
        Este correo fue enviado automáticamente por Factualix. No respondas a este mensaje.<br>
        Si no solicitaste este cambio, ignora este correo.
      </p>
    </div>
  `;

  const text = `
Hola,

Has solicitado restablecer tu contraseña.

Enlace de recuperación:
${resetUrl}

Este enlace caduca en 30 minutos.

— El equipo de Factualix
  `;

  await sendEmail(to, subject, text, html);
}

module.exports = { sendEmail, sendPasswordResetEmail };