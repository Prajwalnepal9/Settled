import cron from "node-cron";
import db from "./db.js";
import { remind } from "./reminders.js";
export async function runDaily() {
  const rows = db.prepare(`select i.*, u.email as u_email, u.name as u_name, u.id as u_id from invoices i join users u on u.id=i.user_id
    where u.auto=1 and i.status='open' and i.due < date('now') and (i.promise is null or i.promise < date('now'))
    and (i.last_reminded is null or i.last_reminded <= date('now','-7 day'))`).all();
  for (const r of rows) {
    try { await remind(r, { id: r.u_id, email: r.u_email, name: r.u_name }); }
    catch (e) { console.error("auto-reminder failed", r.id, e.message); }
  }
  console.log(`[scheduler] processed ${rows.length} invoices`);
}
export const startScheduler = () => cron.schedule("0 9 * * *", runDaily);
