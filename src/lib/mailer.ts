import nodemailer from "nodemailer";
import { getStoreSettingsFromDb } from "./store-settings";
import { log } from "./logger";

/**
 * Sends one transactional email using the same SMTP configuration as campaigns
 * (SMTP_* environment variables first, then the values saved in Admin > Settings).
 */
export async function sendMail(opts: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const settings = await getStoreSettingsFromDb();
    const host = process.env.SMTP_HOST || settings.smtpHost || "smtp.gmail.com";
    const user = process.env.SMTP_USER || settings.smtpUser;
    const pass = process.env.SMTP_PASS || settings.smtpPass;
    const port = Number(process.env.SMTP_PORT) || settings.smtpPort || 465;
    const senderName = settings.senderName || settings.storeName || "Buddy Craftwork";

    if (!host || !user || !pass) {
      return { success: false, error: "Email server (SMTP) is not configured." };
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });

    await transporter.sendMail({
      from: `"${senderName}" <${user}>`,
      to: opts.to,
      subject: opts.subject,
      html: opts.html,
    });
    return { success: true };
  } catch (err: any) {
    log.error("mailer", err?.message, { message: "sendMail error" });
    return { success: false, error: err?.message || "Failed to send email." };
  }
}
