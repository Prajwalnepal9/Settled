import Database from "better-sqlite3";
const db = new Database(process.env.DB_FILE || "data.db");
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
create table if not exists users(
  id integer primary key, email text unique not null, name text default '',
  pass text not null, auto integer not null default 0, created text default current_timestamp);
create table if not exists invoices(
  id integer primary key, user_id integer not null references users(id) on delete cascade,
  client text not null, email text not null, number text not null, amount real not null,
  currency text not null default 'USD', due text not null, status text not null default 'open',
  promise text, paid_at text, last_reminded text, created text default current_timestamp);
create index if not exists inv_user on invoices(user_id, status, due);
create table if not exists reminders(
  id integer primary key, invoice_id integer not null references invoices(id) on delete cascade,
  user_id integer not null, tone text not null, sent integer not null default 0, at text default current_timestamp);
`);
export default db;
