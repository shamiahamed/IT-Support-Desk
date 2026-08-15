// Email notifications are sent through the Brevo transactional email REST API.
// https://developers.brevo.com/reference/sendtransacemail
//
// Config comes from environment variables (see .env / .env.example):
//   BREVO_API_KEY - the "xkeysib-..." API v3 key (Brevo -> SMTP & API -> API keys)
//   EMAIL_FROM    - verified sender identity (Brevo -> Settings -> Senders)
//   EMAIL_FROM_NAME - optional display name, defaults to "IT Support Desk"
//
// When BREVO_API_KEY is missing or still a placeholder (typical in local dev)
// we fall back to logging the email to the console so the flow stays testable
// without a Brevo account.
const isConfigured = () => {
  const key = process.env.BREVO_API_KEY;
  return (
    typeof key === 'string' &&
    key.trim() !== '' &&
    !key.includes('your_') &&
    !key.includes('replace')
  );
};

const EMAIL_FROM = process.env.EMAIL_FROM || process.env.SENDER_EMAIL || 'no-reply@localhost';
const EMAIL_FROM_NAME = process.env.EMAIL_FROM_NAME || 'IT Support Desk';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

// Sends a single transactional email. Never throws - notification emails must
// never crash a ticket operation, so failures are logged and swallowed.
const sendEmail = async ({ to, subject, text, html }) => {
  try {
    if (!isConfigured()) {
      console.log(`\n[EMAIL] To: ${to} | Subject: ${subject}\n${text}\n`);
      return { success: true, devMode: true };
    }

    const payload = {
      sender: { name: EMAIL_FROM_NAME, email: EMAIL_FROM },
      to: [{ email: to }],
      subject,
      textContent: text,
    };
    if (html) payload.htmlContent = html;

    const res = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        'api-key': process.env.BREVO_API_KEY,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text();
      console.error(`[EMAIL] Brevo API ${res.status}: ${errorText}`);
      return { success: false, status: res.status, error: errorText };
    }

    console.log(`[EMAIL] Sent via Brevo to ${to}: ${subject}`);
    return { success: true };
  } catch (err) {
    console.error(`[EMAIL] Failed to send to ${to}: ${err.message}`);
    return { success: false, error: err.message };
  }
};

module.exports = { sendEmail, isConfigured };
