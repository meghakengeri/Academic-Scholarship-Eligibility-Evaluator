import nodemailer from 'nodemailer';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export async function sendPasswordResetEmail(params: {
  toEmail: string;
  studentName: string;
  resetUrl: string;
}): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || '587') || 587;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const from = process.env.SMTP_FROM?.trim() || user;

  if (!host || !user || !pass || !from) {
    throw new Error('SMTP_NOT_CONFIGURED');
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: {
      user,
      pass,
    },
  });

  const safeName = escapeHtml(params.studentName);
  const safeUrl = escapeHtml(params.resetUrl);

  const text = [
    `Hello ${params.studentName},`,
    '',
    'We received a request to reset the password for your Academic Scholarship Eligibility Evaluator (ScholarVerify) student account.',
    '',
    'Open the link below to create a new password (valid for 15 minutes):',
    params.resetUrl,
    '',
    'If you did not request this password reset, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
      <p style="font-size: 12px; font-weight: 600; color: #1e40af; margin: 0 0 8px;">ScholarVerify · Student Portal</p>
      <h2 style="font-size: 20px; margin: 0 0 12px;">Reset Your Student Password</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">Hello ${safeName},</p>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">
        Click the button below to choose a new password for your Academic Scholarship Eligibility Evaluator account. This reset link expires in 15 minutes.
      </p>
      <div style="margin: 24px 0;">
        <a href="${safeUrl}" style="display: inline-block; background-color: #1e40af; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 22px; border-radius: 8px;">
          Reset Password
        </a>
      </div>
      <p style="font-size: 12px; line-height: 1.5; color: #64748b; word-break: break-all;">
        If the button does not open automatically, copy and paste this link into your browser:<br />
        <a href="${safeUrl}" style="color: #1e40af;">${safeUrl}</a>
      </p>
      <p style="font-size: 12px; color: #94a3b8; margin-top: 20px;">
        If you did not request a password reset, you can safely ignore this message.
      </p>
    </div>
  `;

  await transporter.sendMail({
    from,
    to: params.toEmail,
    subject: 'Reset your ScholarVerify student password',
    text,
    html,
  });
}
