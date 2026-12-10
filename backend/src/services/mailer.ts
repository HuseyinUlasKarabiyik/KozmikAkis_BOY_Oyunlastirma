import nodemailer from 'nodemailer';

export interface TeacherApprovalEmailInput {
  displayName: string;
  username: string;
  applicantEmail: string;
  approveUrl: string;
  rejectUrl: string;
}

export async function sendTeacherApprovalEmail(
  input: TeacherApprovalEmailInput
): Promise<{ sent: boolean; mode: 'smtp' | 'console-fallback' }> {
  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const adminEmail = process.env.ADMIN_APPROVAL_EMAIL?.trim() || user;

  if (!user || !pass || !adminEmail) {
    console.log('\n==============================================================');
    console.log('[ÖĞRETMEN ONAY BAŞVURUSU — SMTP TANIMLI DEĞİL (KONSOL MODU)]');
    console.log(`Başvuran : ${input.displayName} (@${input.username}) <${input.applicantEmail}>`);
    console.log(`ONAYLA   : ${input.approveUrl}`);
    console.log(`REDDET   : ${input.rejectUrl}`);
    console.log('==============================================================\n');
    return { sent: false, mode: 'console-fallback' };
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  await transporter.sendMail({
    from: `"Kozmik Akış Sistemi" <${user}>`,
    to: adminEmail,
    subject: `[Kozmik Akış] Yeni Öğretmen Hesabı Onay Talebi: ${input.displayName}`,
    html: `
      <div style="font-family: Arial, sans-serif; background: #040814; color: #e2e8f0; padding: 24px; border-radius: 12px; border: 1px solid #38bdf8;">
        <h2 style="color: #7dd3fc; margin-top: 0;">[ SİSTEM BİLDİRİMİ ] Yeni Akış Muhafızı (Öğretmen) Başvurusu</h2>
        <p><strong>Ad Soyad:</strong> ${input.displayName}</p>
        <p><strong>Kullanıcı Adı:</strong> @${input.username}</p>
        <p><strong>E-posta:</strong> ${input.applicantEmail}</p>
        <div style="margin-top: 20px;">
          <a href="${input.approveUrl}" style="display:inline-block; padding: 10px 18px; background: #059669; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: bold; margin-right: 10px;">
            ✓ Öğretmen Hesabını Onayla
          </a>
          <a href="${input.rejectUrl}" style="display:inline-block; padding: 10px 18px; background: #dc2626; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: bold;">
            ✕ Başvuruyu Reddet
          </a>
        </div>
      </div>
    `,
  });

  return { sent: true, mode: 'smtp' };
}
