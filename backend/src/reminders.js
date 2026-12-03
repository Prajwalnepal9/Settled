import db from "./db.js";
import { send } from "./mailer.js";
export const today = () => new Date().toISOString().slice(0, 10);
export const daysLate = (i) => Math.floor((Date.parse(today()) - Date.parse(i.due)) / 864e5);
export const toneFor = (d) => (d <= 7 ? "friendly" : d <= 30 ? "firm" : "final");
const fmt = (n, c) => new Intl.NumberFormat("en", { style: "currency", currency: c }).format(n);
export function draft(i, user) {
  const d = daysLate(i), tone = toneFor(d), a = fmt(i.amount, i.currency);
  const body = {
    friendly: `A quick note that invoice ${i.number} for ${a} was due on ${i.due}. If it is already on its way, thank you. If not, could you let me know when to expect it?`,
    firm: `Invoice ${i.number} for ${a} is now ${d} days past its due date of ${i.due}. Please arrange payment this week, or tell me if there is a problem with the invoice so we can sort it out.`,
    final: `Invoice ${i.number} for ${a} is ${d} days overdue and we have not had a reply to earlier reminders. Please pay within 7 days or contact me to agree a payment plan.`,
  }[tone];
  return { tone, subject: `Invoice ${i.number}: payment ${d > 0 ? "overdue" : "reminder"}`,
    message: `Hi ${i.client.split(" ")[0]},\n\n${body}\n\nReply to this email with any questions.\n\nThank you,\n${user.name || user.email}` };
}
export async function remind(i, user, message) {
  const d = draft(i, user);
  const sent = await send({ to: i.email, subject: d.subject, text: message || d.message, replyTo: user.email });
  db.prepare("insert into reminders(invoice_id,user_id,tone,sent) values(?,?,?,?)").run(i.id, user.id, d.tone, sent ? 1 : 0);
  db.prepare("update invoices set last_reminded=? where id=?").run(today(), i.id);
  return { sent, tone: d.tone };
}
