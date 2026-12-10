// Brevo (ex-Sendinblue) transactional email. Sozlash: BREVO_API_KEY va BREVO_SENDER_EMAIL
// (Brevo > Senders, domains & dedicated IPs bo'limida tasdiqlangan sender email bo'lishi shart).
const API_URL = () => process.env.BREVO_API_URL || 'https://api.brevo.com/v3/smtp/email';

export const mailOn = () => !!(process.env.BREVO_API_KEY && process.env.BREVO_SENDER_EMAIL);

export async function sendMail({ to, subject, html, text }) {
  if (!mailOn()) throw new Error('mail_not_configured');
  const response = await fetch(API_URL(), {
    method: 'POST',
    headers: {
      'api-key': process.env.BREVO_API_KEY,
      'content-type': 'application/json',
      accept: 'application/json'
    },
    body: JSON.stringify({
      sender: { name: process.env.BREVO_SENDER_NAME || 'SpeakUp', email: process.env.BREVO_SENDER_EMAIL },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text
    }),
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(`Brevo HTTP ${response.status}: ${data.message || data.code || 'error'}`);
  }
}

const TEXT = {
  uz: {
    reset: ['SpeakUp: parolni tiklash kodi', 'Parolni tiklash uchun kod'],
    verify: ['SpeakUp: emailni tasdiqlash kodi', 'Emailni tasdiqlash uchun kod'],
    valid: 'Kod 10 daqiqa amal qiladi.',
    ignore: 'Agar buni siz so‘ramagan bo‘lsangiz, xatni e’tiborsiz qoldiring.'
  },
  ru: {
    reset: ['SpeakUp: код для сброса пароля', 'Код для сброса пароля'],
    verify: ['SpeakUp: код подтверждения email', 'Код для подтверждения email'],
    valid: 'Код действует 10 минут.',
    ignore: 'Если вы не запрашивали это, просто проигнорируйте письмо.'
  }
};

export function codeMail(lang, kind, code) {
  const L = TEXT[lang] || TEXT.uz;
  const [subject, title] = L[kind];
  const html = `<div style="font-family:Arial,sans-serif;max-width:420px;margin:0 auto;padding:24px">
<h2 style="margin:0 0 12px">SpeakUp</h2><p style="margin:0 0 12px">${title}:</p>
<p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:12px 0">${code}</p>
<p style="color:#555;margin:0 0 8px">${L.valid}</p><p style="color:#888;font-size:13px;margin:0">${L.ignore}</p></div>`;
  return { subject, html, text: `${title}: ${code}\n${L.valid}\n${L.ignore}` };
}
