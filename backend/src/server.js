import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { ZodError } from "zod";
import routes from "./routes.js";
import { startScheduler } from "./scheduler.js";

if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) throw new Error("JWT_SECRET is required in production");
const app = express();
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: process.env.CORS_ORIGIN || true }));
app.use(express.json({ limit: "100kb" }));
app.use("/api", rateLimit({ windowMs: 60_000, limit: 300 }));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60_000, limit: 40 }));
app.get("/health", (_q, res) => res.json({ ok: true }));
app.use("/api", routes);
app.use("/api", (_q, res) => res.status(404).json({ error: "Not found" }));

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../frontend/dist");
if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get("/{*any}", (_q, res) => res.sendFile(path.join(dist, "index.html"))); }

app.use((err, _q, res, _n) => {
  if (err instanceof ZodError) return res.status(400).json({ error: err.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") });
  console.error(err); res.status(500).json({ error: "Something went wrong" });
});
const port = process.env.PORT || 4000;
app.listen(port, () => { console.log(`Settled API on :${port}`); startScheduler(); });
