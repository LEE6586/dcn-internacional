/* ==========================================================================
   DCN — API móvil (PWA) y notificaciones push
   ========================================================================== */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const loginAttempts = new Map();
let webpush = null;
let pushConfig = { enabled: false, publicKey: "" };
let appAccess = { usuario: "equipo", password: "" };

export function initAppAccess(dataDir) {
  const user = process.env.DCN_APP_USER || "equipo";
  if (process.env.DCN_APP_PASSWORD) {
    appAccess = { usuario: user, password: process.env.DCN_APP_PASSWORD };
    return appAccess;
  }
  const file = path.join(dataDir, "app-access.json");
  try {
    if (fs.existsSync(file)) {
      const saved = JSON.parse(fs.readFileSync(file, "utf8"));
      if (saved.usuario && saved.password) {
        appAccess = { usuario: saved.usuario, password: saved.password };
        return appAccess;
      }
    }
    const password = crypto.randomBytes(9).toString("base64url");
    appAccess = { usuario: user, password };
    fs.writeFileSync(file, JSON.stringify(appAccess, null, 2), { mode: 0o600 });
    console.log(`[DCN] Acceso de la app creado: usuario ${user}`);
  } catch (error) {
    console.error("[DCN] No se pudo crear el acceso de la app:", error.message);
    appAccess = { usuario: user, password: crypto.randomBytes(9).toString("base64url") };
  }
  return appAccess;
}

function nowIso() {
  return new Date().toISOString();
}

function sha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function str(value, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

function parseCookies() {
  return {};
}

function bearer(req) {
  const header = String(req.headers.authorization || "");
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : "";
}

function allowLogin(ip) {
  const now = Date.now();
  const list = (loginAttempts.get(ip) || []).filter((t) => now - t < 15 * 60 * 1000);
  if (list.length >= 60) return false;
  list.push(now);
  loginAttempts.set(ip, list);
  return true;
}

function getSession(db, req) {
  const token = bearer(req);
  if (!token) return null;
  const row = db.prepare("SELECT * FROM app_sessions WHERE token_hash = ?").get(sha256(token));
  if (!row) return null;
  if (row.expires_at < nowIso()) {
    db.prepare("DELETE FROM app_sessions WHERE id = ?").run(row.id);
    return null;
  }
  db.prepare("UPDATE app_sessions SET last_seen = ? WHERE id = ?").run(nowIso(), row.id);
  return row;
}

export function ensureAppSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_seen TEXT
    );
    CREATE TABLE IF NOT EXISTS app_push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT,
      created_at TEXT NOT NULL,
      last_seen TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_app_sessions_hash ON app_sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_app_push_endpoint ON app_push_subscriptions(endpoint);
  `);
}

export async function initAppPush(dataDir) {
  try {
    const imported = await import("web-push");
    webpush = imported.default || imported;
  } catch {
    webpush = null;
  }
  if (!webpush) {
    console.warn("[DCN] web-push no está instalado; las notificaciones quedarán desactivadas.");
    return pushConfig;
  }

  const keyFile = path.join(dataDir, "vapid.json");
  let keys = null;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    keys = { publicKey: process.env.VAPID_PUBLIC_KEY, privateKey: process.env.VAPID_PRIVATE_KEY };
  } else if (fs.existsSync(keyFile)) {
    try { keys = JSON.parse(fs.readFileSync(keyFile, "utf8")); } catch {}
  }
  if (!keys || !keys.publicKey || !keys.privateKey) {
    keys = webpush.generateVAPIDKeys();
    fs.writeFileSync(keyFile, JSON.stringify(keys, null, 2), { mode: 0o600 });
  }
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:dcninternacionalsanfrancisco@gmail.com",
    keys.publicKey,
    keys.privateKey
  );
  pushConfig = { enabled: true, publicKey: keys.publicKey };
  return pushConfig;
}

export async function notifyApp(db, payload) {
  if (!webpush || !pushConfig.enabled) return;
  const subs = db.prepare("SELECT * FROM app_push_subscriptions").all();
  if (!subs.length) return;
  const data = JSON.stringify({
    title: payload.title || "DCN Internacional",
    body: payload.body || "Nuevo registro",
    url: payload.url || "/app/",
    tag: payload.tag || `dcn-${Date.now()}`,
    icon: "/app/icons/icon-192.png",
    badge: "/app/icons/icon-192.png"
  });
  for (const sub of subs) {
    try {
      await webpush.sendNotification({
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth }
      }, data, { TTL: 86400, urgency: "high" });
      db.prepare("UPDATE app_push_subscriptions SET last_seen = ? WHERE id = ?").run(nowIso(), sub.id);
    } catch (error) {
      if (error.statusCode === 404 || error.statusCode === 410) {
        db.prepare("DELETE FROM app_push_subscriptions WHERE id = ?").run(sub.id);
      } else {
        console.error("[DCN] Error al enviar notificación:", error.message);
      }
    }
  }
}

function listRows(db, table, params, map) {
  const q = str(params.get("q") || "", 100);
  const status = str(params.get("status") || "", 30);
  const limit = Math.min(100, Math.max(1, Number(params.get("limit") || 50)));
  const offset = Math.max(0, Number(params.get("offset") || 0));
  const where = [];
  const args = [];
  if (q) {
    const like = `%${q}%`;
    if (table === "inscripciones") {
      where.push("(first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR phone LIKE ? OR code LIKE ? OR course LIKE ?)");
      args.push(like, like, like, like, like, like);
    } else if (table === "ofrendas") {
      where.push("(name LIKE ? OR email LIKE ? OR phone LIKE ? OR ref LIKE ? OR code LIKE ? OR method LIKE ?)");
      args.push(like, like, like, like, like, like);
    } else if (table === "contactos") {
      where.push("(name LIKE ? OR email LIKE ? OR phone LIKE ? OR message LIKE ? OR topic LIKE ? OR code LIKE ?)");
      args.push(like, like, like, like, like, like);
    } else {
      where.push("(l.nombre LIKE ? OR c.palabra LIKE ? OR c.notas LIKE ?)");
      args.push(like, like, like);
    }
  }
  if (status && table === "contactos") {
    where.push("status = ?");
    args.push(status === "respondido" ? "respondido" : "nuevo");
  }
  const clause = where.length ? ` WHERE ${where.join(" AND ")}` : "";
  let sql;
  if (table === "celulas") {
    sql = `SELECT c.*, l.nombre AS lider, l.usuario FROM celulas c JOIN lideres l ON l.id = c.lider_id${clause} ORDER BY c.fecha DESC, c.id DESC LIMIT ? OFFSET ?`;
  } else {
    const order = table === "ofrendas" ? "date DESC, id DESC" : "created_at DESC, id DESC";
    sql = `SELECT * FROM ${table}${clause} ORDER BY ${order} LIMIT ? OFFSET ?`;
  }
  args.push(limit, offset);
  const rows = db.prepare(sql).all(...args);
  return { rows: rows.map(map), limit, offset };
}

export async function handleAppApi(req, res, url, ctx) {
  const { db, sendJson, readJson } = ctx;
  const pathname = url.pathname;

  if (req.method === "POST" && pathname === "/api/app/login") {
    const ip = req.socket.remoteAddress || "local";
    if (!allowLogin(ip)) return sendJson(res, 429, { error: "Demasiados intentos. Espera 15 minutos." });
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Solicitud inválida." }); }
    const usuario = str(body.usuario, 80).toLowerCase();
    const password = str(body.password, 200);
    const userOk = usuario === String(appAccess.usuario).toLowerCase();
    const a = Buffer.from(password);
    const b = Buffer.from(String(appAccess.password));
    const passwordOk = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!userOk || !passwordOk) {
      await new Promise((r) => setTimeout(r, 350));
      return sendJson(res, 401, { error: "Usuario o contraseña incorrectos." });
    }
    const token = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + SESSION_MS).toISOString();
    loginAttempts.delete(ip);
    db.prepare("INSERT INTO app_sessions (token_hash, created_at, expires_at, last_seen) VALUES (?, ?, ?, ?)")
      .run(sha256(token), nowIso(), expires, nowIso());
    return sendJson(res, 200, { ok: true, token, expires_at: expires, usuario: appAccess.usuario });
  }

  if (!pathname.startsWith("/api/app/")) return false;
  const session = getSession(db, req);
  if (!session) return sendJson(res, 401, { error: "Sesión vencida. Inicia sesión de nuevo." });

  if (req.method === "POST" && pathname === "/api/app/logout") {
    db.prepare("DELETE FROM app_sessions WHERE id = ?").run(session.id);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && pathname === "/api/app/me") {
    return sendJson(res, 200, { ok: true, usuario: adminUser });
  }

  if (req.method === "GET" && pathname === "/api/app/push/key") {
    if (!pushConfig.enabled) return sendJson(res, 503, { error: "Las notificaciones no están configuradas." });
    return sendJson(res, 200, { publicKey: pushConfig.publicKey });
  }

  if (req.method === "POST" && pathname === "/api/app/push/subscribe") {
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Solicitud inválida." }); }
    const subscription = body.subscription || body;
    const endpoint = str(subscription.endpoint, 1000);
    const p256dh = str(subscription.keys?.p256dh, 500);
    const auth = str(subscription.keys?.auth, 200);
    if (!endpoint || !p256dh || !auth) return sendJson(res, 400, { error: "Suscripción inválida." });
    db.prepare(`
      INSERT INTO app_push_subscriptions (endpoint, p256dh, auth, user_agent, created_at, last_seen)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth,
        user_agent = excluded.user_agent, last_seen = excluded.last_seen
    `).run(endpoint, p256dh, auth, str(req.headers["user-agent"], 300), nowIso(), nowIso());
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "POST" && pathname === "/api/app/push/unsubscribe") {
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Solicitud inválida." }); }
    const endpoint = str(body.endpoint || body.subscription?.endpoint, 1000);
    if (endpoint) db.prepare("DELETE FROM app_push_subscriptions WHERE endpoint = ?").run(endpoint);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && pathname === "/api/app/summary") {
    const today = new Date().toISOString().slice(0, 10);
    const messages = db.prepare("SELECT COUNT(*) AS n FROM contactos WHERE status = 'nuevo'").get().n;
    const inscripciones = db.prepare("SELECT COUNT(*) AS n FROM inscripciones").get().n;
    const ofrendas = db.prepare("SELECT COUNT(*) AS n FROM ofrendas").get().n;
    const cells = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(personas), 0) AS personas FROM celulas").get();
    const todayInsc = db.prepare("SELECT COUNT(*) AS n FROM inscripciones WHERE substr(created_at, 1, 10) = ?").get(today).n;
    const todayOff = db.prepare("SELECT COUNT(*) AS n FROM ofrendas WHERE date = ?").get(today).n;
    const recent = db.prepare(`
      SELECT 'mensaje' AS tipo, id, name AS titulo, topic AS detalle, created_at FROM contactos
      UNION ALL
      SELECT 'inscripcion', id, first_name || ' ' || last_name, course, created_at FROM inscripciones
      UNION ALL
      SELECT 'ofrenda', id, name, method || ' · ' || currency || ' ' || amount, created_at FROM ofrendas
      ORDER BY created_at DESC LIMIT 12
    `).all();
    return sendJson(res, 200, {
      resumen: { mensajes: messages, inscripciones, ofrendas, celulas: cells.n, personas: cells.personas, hoy: { inscripciones: todayInsc, ofrendas: todayOff } },
      recientes: recent
    });
  }

  if (req.method === "GET" && pathname === "/api/app/messages") {
    return sendJson(res, 200, listRows(db, "contactos", url.searchParams, (r) => ({
      id: r.id, code: r.code, name: r.name, email: r.email, phone: r.phone,
      topic: r.topic, message: r.message, status: r.status, created_at: r.created_at
    })));
  }

  const messageMatch = pathname.match(/^\/api\/app\/messages\/(\d+)$/);
  if (req.method === "PATCH" && messageMatch) {
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Solicitud inválida." }); }
    const status = body.status === "respondido" ? "respondido" : "nuevo";
    const info = db.prepare("UPDATE contactos SET status = ? WHERE id = ?").run(status, Number(messageMatch[1]));
    if (!info.changes) return sendJson(res, 404, { error: "Mensaje no encontrado." });
    return sendJson(res, 200, { ok: true, status });
  }

  if (req.method === "GET" && pathname === "/api/app/inscripciones") {
    return sendJson(res, 200, listRows(db, "inscripciones", url.searchParams, (r) => ({
      id: r.id, code: r.code, name: `${r.first_name} ${r.last_name}`, email: r.email,
      phone: r.phone, age: r.age, course: r.course, schedule: r.schedule,
      mode: r.mode, status: r.status, created_at: r.created_at
    })));
  }

  if (req.method === "GET" && pathname === "/api/app/ofrendas") {
    return sendJson(res, 200, listRows(db, "ofrendas", url.searchParams, (r) => ({
      id: r.id, code: r.code, name: r.name, phone: r.phone, email: r.email,
      method: r.method, bank: r.bank, amount: r.amount, currency: r.currency,
      date: r.date, ref: r.ref, designation: r.designation, notes: r.notes,
      status: r.status, created_at: r.created_at
    })));
  }

  if (req.method === "GET" && pathname === "/api/app/celulas") {
    return sendJson(res, 200, listRows(db, "celulas", url.searchParams, (r) => ({
      id: r.id, fecha: r.fecha, palabra: r.palabra, personas: r.personas,
      notas: r.notas, grupo: r.grupo, lider: r.lider, usuario: r.usuario,
      created_at: r.created_at
    })));
  }

  return sendJson(res, 404, { error: "Ruta no encontrada." });
}
