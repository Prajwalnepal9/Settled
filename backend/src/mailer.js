import nodemailer from "nodemailer";
const t = process.env.SMTP_HOST ? nodemailer.createTransport({
  host: process.env.SMTP_HOST, port: +process.env.SMTP_PORT || 587,
  auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined }) : null;
export async function send({ to, subject, text, replyTo }) {
  if (!t) { console.log(`[mail:dry-run] to=${to} subject=${subject}`); return false; }
  await t.sendMail({ from: process.env.MAIL_FROM, to, subject, text, replyTo });
  return true;
}
