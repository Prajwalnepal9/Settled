import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { z } from "zod";
import db from "./db.js";
import { draft, remind } from "./reminders.js";

const r = Router();
const SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const token = (u) => jwt.sign({ id: u.id }, SECRET, { expiresIn: "7d" });
const pub = (u) => ({ id: u.id, email: u.email, name: u.name, auto: !!u.auto });
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const creds = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(8).max(100), name: z.string().max(80).optional() });

r.post("/auth/register", async (req, res) => {
  const b = creds.parse(req.body);
  if (db.prepare("select 1 from users where email=?").get(b.email)) return res.status(409).json({ error: "That email is already registered" });
  const id = db.prepare("insert into users(email,name,pass) values(?,?,?)").run(b.email, b.name || "", await bcrypt.hash(b.password, 12)).lastInsertRowid;
  const u = db.prepare("select * from users where id=?").get(id);
  res.status(201).json({ token: token(u), user: pub(u) });
});
r.post("/auth/login", async (req, res) => {
  const b = creds.pick({ email: true, password: true }).parse(req.body);
  const u = db.prepare("select * from users where email=?").get(b.email);
  if (!u || !(await bcrypt.compare(b.password, u.pass))) return res.status(401).json({ error: "Wrong email or password" });
  res.json({ token: token(u), user: pub(u) });
});

r.use((req, res, next) => {
  try { req.uid = jwt.verify((req.headers.authorization || "").replace("Bearer ", ""), SECRET).id; next(); }
  catch { res.status(401).json({ error: "Please sign in" }); }
});
const me = (req) => db.prepare("select * from users where id=?").get(req.uid);
const own = (req) => db.prepare("select * from invoices where id=? and user_id=?").get(req.params.id, req.uid);

r.get("/me", (req, res) => res.json(pub(me(req))));
r.patch("/me", (req, res) => {
  const b = z.object({ auto: z.boolean() }).parse(req.body);
  db.prepare("update users set auto=? where id=?").run(+b.auto, req.uid);
  res.json(pub(me(req)));
});

const inv = z.object({ client: z.string().min(1).max(120), email: z.string().email(), number: z.string().min(1).max(40),
  amount: z.number().positive().max(1e9), currency: z.enum(["USD", "EUR", "GBP", "AUD", "CAD"]), due: date });
r.get("/invoices", (req, res) => res.json(db.prepare("select * from invoices where user_id=? order by due").all(req.uid)));
r.post("/invoices", (req, res) => {
  const b = inv.parse(req.body);
  const id = db.prepare("insert into invoices(user_id,client,email,number,amount,currency,due) values(?,?,?,?,?,?,?)")
    .run(req.uid, b.client, b.email, b.number, b.amount, b.currency, b.due).lastInsertRowid;
  res.status(201).json(db.prepare("select * from invoices where id=?").get(id));
});
const act = z.discriminatedUnion("action", [z.object({ action: z.literal("paid") }), z.object({ action: z.literal("dispute") }),
  z.object({ action: z.literal("resume") }), z.object({ action: z.literal("promise"), date })]);
r.patch("/invoices/:id", (req, res) => {
  const i = own(req); if (!i) return res.status(404).json({ error: "Invoice not found" });
  const a = act.parse(req.body);
  const q = { paid: ["status='paid', paid_at=date('now')"], dispute: ["status='disputed'"], resume: ["status='open', promise=null"], promise: ["promise=?", a.date] }[a.action];
  db.prepare(`update invoices set ${q[0]} where id=?`).run(...q.slice(1), i.id);
  res.json(db.prepare("select * from invoices where id=?").get(i.id));
});
r.delete("/invoices/:id", (req, res) => {
  const i = own(req); if (!i) return res.status(404).json({ error: "Invoice not found" });
  db.prepare("delete from invoices where id=?").run(i.id); res.status(204).end();
});
r.get("/invoices/:id/preview", (req, res) => {
  const i = own(req); if (!i) return res.status(404).json({ error: "Invoice not found" });
  res.json({ ...draft(i, me(req)), to: i.email });
});
r.post("/invoices/:id/remind", async (req, res) => {
  const i = own(req); if (!i) return res.status(404).json({ error: "Invoice not found" });
  if (i.status !== "open") return res.status(409).json({ error: "Reminders are paused for this invoice" });
  const b = z.object({ message: z.string().min(1).max(5000).optional() }).parse(req.body || {});
  res.json(await remind(i, me(req), b.message));
});
r.get("/reminders", (req, res) => res.json(db.prepare(`select r.*, i.client, i.number, i.email from reminders r join invoices i on i.id=r.invoice_id
  where r.user_id=? order by r.id desc limit 200`).all(req.uid)));
export default r;
