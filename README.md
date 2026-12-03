# Settled

Settled is an invoice collection app for businesses. Track invoices and send friendly payment reminders. It has a React frontend, an Express API, and a local SQLite database.

## Run locally

Requires Node.js 20 or newer.

```sh
npm run install:all
cp backend/.env.example backend/.env
```

Set `JWT_SECRET` in `backend/.env` to a long, random string. Then run the API and frontend in separate terminals:

```sh
npm run dev:api
```

```sh
npm run dev:web
```

Open http://localhost:5173. The API runs at http://localhost:4000.
