import { useState, useEffect, useCallback } from "react";
import { api, getToken, setToken } from "./api.js";

const RATES = { USD: 1, EUR: 0.92, GBP: 0.79, AUD: 1.52, CAD: 1.37 };
const money = (v, c) => new Intl.NumberFormat(undefined, { style: "currency", currency: c, maximumFractionDigits: 0 }).format(v);
const today = () => new Date().toISOString().slice(0, 10);
const late = (i) => Math.floor((Date.parse(today()) - Date.parse(i.due)) / 864e5);
const stateOf = (i) =>
  i.status === "paid" ? "paid" : i.status === "disputed" ? "disputed"
  : i.promise && i.promise >= today() ? "promised" : late(i) > 0 ? "overdue" : "upcoming";
const dfmt = (s) => new Date(s + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

function Auth({ onDone }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr("");
    try { const r = await api("/auth/" + mode, { method: "POST", body: f }); setToken(r.token); onDone(r.user); }
    catch (x) { setErr(x.message); }
  };
  return (
    <div className="auth">
      <form onSubmit={submit}>
        <div className="brand">Settled</div>
        <h1>{mode === "login" ? "Sign in" : "Create your account"}</h1>
        <p className="sub">Stop chasing invoices by hand.</p>
        {mode === "register" && <><label>Your name</label><input value={f.name} onChange={set("name")} /></>}
        <label>Email</label><input type="email" required value={f.email} onChange={set("email")} />
        <label>Password (8+ characters)</label>
        <div className="password-field">
          <input type={showPassword ? "text" : "password"} required minLength={8} value={f.password} onChange={set("password")} />
          <button
            type="button"
            className="password-toggle"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {showPassword ? (
                <>
                  <path d="M3 3l18 18" />
                  <path d="M10.6 10.7a2 2 0 002.7 2.7M9.8 5.2A10.8 10.8 0 0112 5c5.5 0 9 7 9 7a16 16 0 01-2.2 3.1M6.2 6.2C3.8 8 2 12 2 12s3.5 7 10 7a9.7 9.7 0 004-.8" />
                </>
              ) : (
                <>
                  <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              )}
            </svg>
          </button>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="b p wide">{mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" className="link" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}
        </button>
      </form>
    </div>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="ov" onClick={onClose}>
      <div className="md" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>{children}
      </div>
    </div>
  );
}

function InvoiceForm({ onClose, onSaved, cur }) {
  const [f, setF] = useState({ client: "", email: "", number: "", amount: "", currency: cur, due: today() });
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    try { await api("/invoices", { method: "POST", body: { ...f, amount: +f.amount } }); onSaved(); }
    catch (x) { setErr(x.message); }
  };
  return (
    <Modal title="New invoice" onClose={onClose}>
      <form onSubmit={save}>
        <label>Client</label><input required value={f.client} onChange={set("client")} />
        <label>Client email</label><input type="email" required value={f.email} onChange={set("email")} />
        <label>Invoice number</label><input required value={f.number} onChange={set("number")} />
        <div className="g3">
          <div><label>Amount</label><input type="number" min="1" step="0.01" required value={f.amount} onChange={set("amount")} /></div>
          <div><label>Currency</label><select value={f.currency} onChange={set("currency")}>{Object.keys(RATES).map((k) => <option key={k}>{k}</option>)}</select></div>
          <div><label>Due date</label><input type="date" required value={f.due} onChange={set("due")} /></div>
        </div>
        {err && <p className="err">{err}</p>}
        <div className="dr"><button type="button" className="b" onClick={onClose}>Cancel</button><button className="b p">Save invoice</button></div>
      </form>
    </Modal>
  );
}

function Reminder({ inv, onClose, onSent }) {
  const [p, setP] = useState(null), [msg, setMsg] = useState(""), [err, setErr] = useState("");
  useEffect(() => {
    api(`/invoices/${inv.id}/preview`).then((d) => { setP(d); setMsg(d.message); }).catch((x) => setErr(x.message));
  }, [inv.id]);
  const send = async () => {
    try { onSent(await api(`/invoices/${inv.id}/remind`, { method: "POST", body: { message: msg } })); }
    catch (x) { setErr(x.message); }
  };
  return (
    <Modal title={"Reminder to " + inv.client} onClose={onClose}>
      {p && <p className="sub">{p.tone} tone, chosen from days overdue. Sends to {p.to}.</p>}
      <label>Message (edit before sending)</label>
      <textarea value={msg} onChange={(e) => setMsg(e.target.value)} />
      {err && <p className="err">{err}</p>}
      <div className="dr"><button className="b" onClick={onClose}>Cancel</button><button className="b p" onClick={send} disabled={!p}>Send reminder</button></div>
    </Modal>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!getToken());
  const [tab, setTab] = useState("dash"), [cur, setCur] = useState("USD");
  const [invs, setInvs] = useState([]), [log, setLog] = useState([]);
  const [modal, setModal] = useState(null), [toast, setToast] = useState("");
  const say = (t) => { setToast(t); setTimeout(() => setToast(""), 2500); };
  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api("/invoices"), api("/reminders")]); setInvs(a); setLog(b);
  }, []);
  useEffect(() => { if (getToken()) api("/me").then(setUser).catch(() => {}).finally(() => setReady(true)); }, []);
  useEffect(() => { if (user) load(); }, [user, load]);

  if (!ready) return null;
  if (!user) return <Auth onDone={setUser} />;

  const conv = (i) => (i.amount / RATES[i.currency]) * RATES[cur];
  const sum = (a) => a.reduce((s, i) => s + conv(i), 0);
  const live = invs.filter((i) => ["overdue", "upcoming", "promised"].includes(stateOf(i)));
  const over = live.filter((i) => late(i) > 0);
  const cutoff = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const paid30 = invs.filter((i) => i.status === "paid" && i.paid_at >= cutoff);
  const buckets = [
    ["Not due yet", (i) => late(i) <= 0, "c1"], ["1–30 days late", (i) => late(i) > 0 && late(i) <= 30, "c2"],
    ["31–60 days late", (i) => late(i) > 30 && late(i) <= 60, "c3"], ["Over 60 days", (i) => late(i) > 60, "c4"],
  ];
  const total = sum(live) || 1;
  const todo = over
    .filter((i) => stateOf(i) === "overdue" && (!i.last_reminded || (Date.parse(today()) - Date.parse(i.last_reminded)) / 864e5 >= 7))
    .sort((a, b) => late(b) - late(a));
  const act = async (i, body, m) => { try { await api("/invoices/" + i.id, { method: "PATCH", body }); await load(); say(m); } catch (x) { say(x.message); } };
  const toggleAuto = async () => setUser(await api("/me", { method: "PATCH", body: { auto: !user.auto } }));
  const logout = () => { setToken(null); setUser(null); setInvs([]); setLog([]); };

  return (
    <>
      <header><div className="wrap top">
        <div className="brand">Settled</div>
        <nav>{[["dash", "Overview"], ["inv", "Invoices"], ["log", "Reminder history"]].map(([k, l]) =>
          <button key={k} aria-current={tab === k} onClick={() => setTab(k)}>{l}</button>)}</nav>
        <label className="chk"><input type="checkbox" checked={user.auto} onChange={toggleAuto} /> Send reminders automatically</label>
        <select aria-label="Currency" value={cur} onChange={(e) => setCur(e.target.value)}>{Object.keys(RATES).map((k) => <option key={k}>{k}</option>)}</select>
        <button className="link" onClick={logout}>Sign out</button>
      </div></header>

      <main className="wrap">
        {tab === "dash" && <>
          <h2>What you’re owed</h2>
          <p className="sub">Reminders pause on disputed invoices and promised payments.</p>
          <div className="nums">{[["Outstanding", sum(live)], ["Overdue", sum(over)], ["Collected, last 30 days", sum(paid30)]].map(([l, v]) =>
            <div key={l}><b>{money(v, cur)}</b><span>{l}</span></div>)}</div>
          <div className="aging" role="img" aria-label="Receivables by age">{buckets.map(([l, fn, c]) =>
            <i key={l} style={{ width: (sum(live.filter(fn)) / total) * 100 + "%", background: `var(--${c})` }} />)}</div>
          <div className="leg">{buckets.map(([l, fn, c]) => <span key={l} style={{ "--k": `var(--${c})` }}>{l}: {money(sum(live.filter(fn)), cur)}</span>)}</div>
          <h3>Needs a reminder today</h3>
          {todo.length ? todo.slice(0, 8).map((i) =>
            <div className="row" key={i.id}>
              <div><b>{i.client}</b> · {i.number}<small>{money(i.amount, i.currency)} · {late(i)} days overdue</small></div>
              <button className="b p s" onClick={() => setModal({ t: "rem", i })}>Review reminder</button>
            </div>) : <p className="empty">Nothing to chase today.</p>}
        </>}

        {tab === "inv" && <>
          <div className="bar"><div><h2>Invoices</h2><p className="sub">Everything you’ve billed, soonest due first.</p></div>
            <button className="b p" onClick={() => setModal({ t: "new" })}>Add invoice</button></div>
          {invs.length ? <div className="tw"><table>
            <thead><tr><th>Client</th><th>Invoice</th><th className="n">Amount</th><th>Due</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>{invs.map((i) => { const s = stateOf(i); return (
              <tr key={i.id}>
                <td>{i.client}</td><td>{i.number}</td><td className="n">{money(i.amount, i.currency)}</td><td>{dfmt(i.due)}</td>
                <td><span className={"tag t-" + s}>{{ overdue: late(i) + " days late", upcoming: "Not due", paid: "Paid", disputed: "Disputed: paused", promised: "Pays " + dfmt(i.promise || today()) }[s]}</span></td>
                <td>{s !== "paid" && <div className="acts">
                  <button className="b s" disabled={s === "disputed"} onClick={() => setModal({ t: "rem", i })}>Remind</button>
                  <button className="b s" onClick={() => act(i, { action: "paid" }, "Marked paid")}>Mark paid</button>
                  <button className="b s" onClick={() => setModal({ t: "prom", i })}>Promised</button>
                  <button className="b s" onClick={() => act(i, { action: i.status === "disputed" ? "resume" : "dispute" }, i.status === "disputed" ? "Reminders resumed" : "Reminders paused")}>
                    {i.status === "disputed" ? "Resume" : "Dispute"}</button>
                </div>}</td>
              </tr>); })}</tbody>
          </table></div> : <p className="empty">No invoices yet. Add your first one to start tracking what you’re owed.</p>}
        </>}

        {tab === "log" && <>
          <h2>Reminder history</h2>
          <p className="sub">Every reminder, so nobody gets chased twice by accident.</p>
          {log.length ? log.map((l) =>
            <div className="row" key={l.id}>
              <div><b>{l.client}</b> · {l.number}<small>{l.tone} reminder to {l.email} · {l.sent ? "emailed" : "logged only (email not configured)"}</small></div>
              <small>{new Date(l.at + "Z").toLocaleString()}</small>
            </div>) : <p className="empty">No reminders sent yet.</p>}
        </>}
      </main>

      {modal?.t === "new" && <InvoiceForm cur={cur} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); say("Invoice saved"); }} />}
      {modal?.t === "rem" && <Reminder inv={modal.i} onClose={() => setModal(null)} onSent={(r) => { setModal(null); load(); say(r.sent ? "Reminder emailed" : "Reminder logged"); }} />}
      {modal?.t === "prom" && <Modal title="Customer promised to pay" onClose={() => setModal(null)}>
        <label>Promised date</label><input type="date" id="pd" min={today()} defaultValue={today()} />
        <div className="dr"><button className="b" onClick={() => setModal(null)}>Cancel</button>
          <button className="b p" onClick={() => { const d = document.getElementById("pd").value; setModal(null); act(modal.i, { action: "promise", date: d }, "Reminders paused until " + dfmt(d)); }}>Pause reminders</button></div>
      </Modal>}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
