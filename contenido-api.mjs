/* ==========================================================================
   DCN — Galería y Equipos de 12 (contenido administrable)
   ========================================================================== */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const MAX_UPLOAD = 80 * 1024 * 1024;

const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif"
};
const VIDEO_TYPES = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/ogg": "ogv"
};

const GALLERY_SEED = [
  { tipo: "foto", categoria: "adoracion", tema: "adoracion", titulo: "Noche de adoración", kicker: "Conferencia", fecha: "Nov 2026", tamano: "big", versiculo: "«Te alabaré, oh Jehová, con todo mi corazón»" },
  { tipo: "video", categoria: "jovenes", tema: "jovenes", titulo: "Retiro de jóvenes", kicker: "Video · 2:14", fecha: "Oct 2026", tamano: "", versiculo: "Una generación con propósito" },
  { tipo: "foto", categoria: "misiones", tema: "misiones", titulo: "Salida misionera", kicker: "Misiones", fecha: "Sep 2026", tamano: "", versiculo: "«Id por todo el mundo»" },
  { tipo: "foto", categoria: "bautismo", tema: "bautismo", titulo: "Bautizos de octubre", kicker: "Celebración", fecha: "Oct 2026", tamano: "tall", versiculo: "Nuevas criaturas en Cristo" },
  { tipo: "video", categoria: "adoracion", tema: "oracion", titulo: "Vigilia de oración", kicker: "Video · 1:32", fecha: "Ago 2026", tamano: "", versiculo: "«Velad y orad»" },
  { tipo: "foto", categoria: "familia", tema: "familia", titulo: "Encuentro de matrimonios", kicker: "Familia", fecha: "Jul 2026", tamano: "", versiculo: "«Una sola carne»" },
  { tipo: "foto", categoria: "jovenes", tema: "jovenes", titulo: "Campamento de verano", kicker: "Jóvenes", fecha: "Ago 2026", tamano: "wide", versiculo: "Cuatro días que cambiaron vidas" },
  { tipo: "foto", categoria: "damas", tema: "damas", titulo: "Encuentro de damas", kicker: "Mujeres", fecha: "Jun 2026", tamano: "", versiculo: "«Mujer virtuosa, ¿quién la hallará?»" },
  { tipo: "foto", categoria: "navidad", tema: "navidad", titulo: "Navidad DCN", kicker: "Celebración", fecha: "Dic 2026", tamano: "", versiculo: "«Os ha nacido un Salvador»" },
  { tipo: "video", categoria: "misiones", tema: "misiones", titulo: "Misión Guajira", kicker: "Video · 3:05", fecha: "May 2026", tamano: "", versiculo: "El evangelio cruzó la frontera" },
  { tipo: "foto", categoria: "adoracion", tema: "oracion", titulo: "Conferencia de avivamiento", kicker: "Conferencia", fecha: "Abr 2026", tamano: "", versiculo: "«Fuego extraño, corazón limpio»" },
  { tipo: "foto", categoria: "familia", tema: "familia", titulo: "Día de la familia", kicker: "Familia", fecha: "May 2026", tamano: "wide", versiculo: "Una mesa, una casa, una fe" }
];

const TEAM_SEED = [
  { slug: "mujeres", nombre: "Mujeres", etiqueta: "Equipo de 12", icono: "flower", descripcion: "Doce mujeres que se acompañan, oran juntas y crecen en la Palabra, caminando hacia la restauración de sus familias.", meta: "12 integrantes · Reunión semanal" },
  { slug: "hombres", nombre: "Hombres", etiqueta: "Equipo de 12", icono: "shield", descripcion: "Doce hombres que se fortalecen en la fe, se hacen responsables unos de otros y lideran con integridad.", meta: "12 integrantes · Reunión semanal" },
  { slug: "jovenes", nombre: "Jóvenes", etiqueta: "Equipo de 12", icono: "flame", descripcion: "Doce jóvenes que descubren su propósito, sirven con pasión y construyen amistades que los acercan a Cristo.", meta: "12 integrantes · Reunión semanal" }
];

function nowIso() {
  return new Date().toISOString();
}

function str(value, max = 500) {
  return String(value ?? "").trim().slice(0, max);
}

export function ensureContenidoSchema(db, mediaDir) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS galeria (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tipo TEXT NOT NULL CHECK (tipo IN ('foto', 'video')),
      categoria TEXT NOT NULL DEFAULT 'general',
      tema TEXT NOT NULL DEFAULT 'adoracion',
      titulo TEXT NOT NULL,
      kicker TEXT,
      fecha TEXT,
      tamano TEXT,
      versiculo TEXT,
      media_url TEXT,
      poster_url TEXT,
      orden INTEGER NOT NULL DEFAULT 0,
      activo INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS equipos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      nombre TEXT NOT NULL,
      etiqueta TEXT,
      icono TEXT,
      descripcion TEXT,
      meta TEXT,
      lider_nombre TEXT,
      lider_cargo TEXT,
      foto_url TEXT,
      orden INTEGER NOT NULL DEFAULT 0,
      activo INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_galeria_orden ON galeria(orden, id);
    CREATE INDEX IF NOT EXISTS idx_equipos_orden ON equipos(orden, id);
  `);
  fs.mkdirSync(path.join(mediaDir, "galeria"), { recursive: true });
  fs.mkdirSync(path.join(mediaDir, "equipos"), { recursive: true });

  const countGaleria = db.prepare("SELECT COUNT(*) AS n FROM galeria").get().n;
  if (!countGaleria) {
    const insert = db.prepare(`
      INSERT INTO galeria (tipo, categoria, tema, titulo, kicker, fecha, tamano, versiculo, orden, activo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    GALLERY_SEED.forEach((item, index) => insert.run(
      item.tipo, item.categoria, item.tema, item.titulo, item.kicker,
      item.fecha, item.tamano, item.versiculo, index, nowIso()
    ));
  }

  const countEquipos = db.prepare("SELECT COUNT(*) AS n FROM equipos").get().n;
  if (!countEquipos) {
    const insert = db.prepare(`
      INSERT INTO equipos (slug, nombre, etiqueta, icono, descripcion, meta, orden, activo, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    TEAM_SEED.forEach((team, index) => insert.run(
      team.slug, team.nombre, team.etiqueta, team.icono,
      team.descripcion, team.meta, index, nowIso()
    ));
  }
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function readBody(req, limit = MAX_UPLOAD) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("El archivo supera el tamaño permitido."));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function multipartFile(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || "");
  const boundary = match ? (match[1] || match[2]).trim() : "";
  if (!boundary) throw new Error("Formato de archivo inválido.");

  const delimiter = Buffer.from(`--${boundary}`);
  let cursor = 0;
  while (true) {
    const start = buffer.indexOf(delimiter, cursor);
    if (start < 0) break;
    const after = start + delimiter.length;
    if (buffer.slice(after, after + 2).toString() === "--") break;

    let partStart = after;
    if (buffer.slice(partStart, partStart + 2).toString() === "\r\n") partStart += 2;
    const next = buffer.indexOf(delimiter, partStart);
    if (next < 0) break;
    const part = buffer.slice(partStart, next - 2);
    const headerEnd = part.indexOf("\r\n\r\n");
    if (headerEnd >= 0) {
      const headers = part.slice(0, headerEnd).toString("utf8");
      const disposition = /content-disposition:\s*form-data;([^\r\n]+)/i.exec(headers);
      if (disposition) {
        const name = /name="([^"]+)"/i.exec(disposition[1])?.[1] || "";
        const filename = /filename="([^"]*)"/i.exec(disposition[1])?.[1] || "";
        if (name === "file" && filename) {
          return {
            filename,
            contentType: /content-type:\s*([^\r\n]+)/i.exec(headers)?.[1]?.trim() || "",
            data: part.slice(headerEnd + 4)
          };
        }
      }
    }
    cursor = next;
  }
  throw new Error("No se encontró el archivo.");
}

function safeExtension(filename, contentType, kind) {
  const map = kind === "poster" ? IMAGE_TYPES : { ...IMAGE_TYPES, ...VIDEO_TYPES };
  const byMime = map[contentType];
  if (byMime) return byMime;
  const ext = path.extname(filename).toLowerCase().replace(".", "");
  const allowed = new Set(Object.values(IMAGE_TYPES).concat(Object.values(VIDEO_TYPES)));
  if (allowed.has(ext)) return ext;
  return "";
}

function removeMediaFile(mediaDir, url) {
  if (!url || !url.startsWith("/media/")) return;
  const full = path.resolve(mediaDir, url.slice("/media/".length));
  if (full.startsWith(path.resolve(mediaDir) + path.sep) && fs.existsSync(full)) {
    try { fs.unlinkSync(full); } catch {}
  }
}

export async function handleContenidoApi(req, res, url, ctx) {
  const { db, sendJson, readJson, mediaDir, getAdminSession } = ctx;
  const pathname = url.pathname;

  /* Público */
  if (req.method === "GET" && pathname === "/api/galeria") {
    const rows = db.prepare(`
      SELECT id, tipo, categoria, tema, titulo, kicker, fecha, tamano, versiculo, media_url, poster_url, orden
      FROM galeria WHERE activo = 1 ORDER BY orden, id
    `).all();
    return sendJson(res, 200, { items: rows.map((row) => ({
      id: row.id,
      type: row.tipo,
      cat: row.categoria,
      theme: row.tema,
      title: row.titulo,
      kicker: row.kicker || "",
      date: row.fecha || "",
      size: row.tamano || "",
      verse: row.versiculo || "",
      media_url: row.media_url || "",
      poster_url: row.poster_url || ""
    })) });
  }

  if (req.method === "GET" && pathname === "/api/equipos") {
    const rows = db.prepare(`
      SELECT id, slug, nombre, etiqueta, icono, descripcion, meta, lider_nombre, lider_cargo, foto_url, orden
      FROM equipos WHERE activo = 1 ORDER BY orden, id
    `).all();
    return sendJson(res, 200, { equipos: rows.map((row) => ({
      id: row.slug,
      name: row.nombre,
      label: row.etiqueta || "Equipo de 12",
      icon: row.icono || "users",
      desc: row.descripcion || "",
      meta: row.meta || "",
      lider_nombre: row.lider_nombre || "",
      lider_cargo: row.lider_cargo || "",
      foto_url: row.foto_url || ""
    })) });
  }

  /* Administración */
  if (!pathname.startsWith("/api/admin/galeria") &&
      !pathname.startsWith("/api/admin/equipos") &&
      pathname !== "/api/admin/media") {
    return false;
  }
  if (!getAdminSession(req)) return sendJson(res, 401, { error: "No autorizado" });

  if (req.method === "POST" && pathname === "/api/admin/media") {
    let body;
    try { body = await readBody(req); } catch (error) { return sendJson(res, 413, { error: error.message }); }
    let file;
    try { file = multipartFile(body, req.headers["content-type"] || ""); }
    catch (error) { return sendJson(res, 400, { error: error.message }); }

    const folder = url.searchParams.get("folder") === "equipos" ? "equipos" : "galeria";
    const kind = url.searchParams.get("kind") === "poster" ? "poster" : "media";
    const ext = safeExtension(file.filename, file.contentType, kind);
    if (!ext) return sendJson(res, 400, { error: "Formato no permitido. Usa JPG, PNG, WEBP, AVIF, MP4 o WEBM." });
    if (!file.data.length) return sendJson(res, 400, { error: "El archivo está vacío." });

    const dir = path.join(mediaDir, folder);
    fs.mkdirSync(dir, { recursive: true });
    const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${ext}`;
    fs.writeFileSync(path.join(dir, name), file.data);
    return sendJson(res, 201, { ok: true, url: `/media/${folder}/${name}`, size: file.data.length });
  }

  if (req.method === "GET" && pathname === "/api/admin/galeria") {
    const rows = db.prepare("SELECT * FROM galeria ORDER BY orden, id").all();
    return sendJson(res, 200, { items: rows });
  }

  if (req.method === "POST" && pathname === "/api/admin/galeria") {
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Solicitud inválida" }); }
    const tipo = body.tipo === "video" ? "video" : "foto";
    const titulo = str(body.titulo, 180);
    if (!titulo) return sendJson(res, 400, { error: "El título es obligatorio." });
    const info = db.prepare(`
      INSERT INTO galeria (tipo, categoria, tema, titulo, kicker, fecha, tamano, versiculo, media_url, poster_url, orden, activo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      tipo,
      str(body.categoria, 60) || "general",
      str(body.tema, 60) || "adoracion",
      titulo,
      str(body.kicker, 100),
      str(body.fecha, 40),
      str(body.tamano, 20),
      str(body.versiculo, 240),
      str(body.media_url, 300),
      str(body.poster_url, 300),
      Number(body.orden) || 0,
      body.activo === false ? 0 : 1,
      nowIso()
    );
    return sendJson(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
  }

  const galleryMatch = pathname.match(/^\/api\/admin\/galeria\/(\d+)$/);
  if (req.method === "PATCH" && galleryMatch) {
    const id = Number(galleryMatch[1]);
    const current = db.prepare("SELECT * FROM galeria WHERE id = ?").get(id);
    if (!current) return sendJson(res, 404, { error: "Contenido no encontrado." });
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Solicitud inválida" }); }
    const titulo = body.titulo !== undefined ? str(body.titulo, 180) : current.titulo;
    if (!titulo) return sendJson(res, 400, { error: "El título es obligatorio." });
    const nextMedia = body.media_url !== undefined ? str(body.media_url, 300) : current.media_url;
    const nextPoster = body.poster_url !== undefined ? str(body.poster_url, 300) : current.poster_url;
    if (body.media_url !== undefined && current.media_url && current.media_url !== nextMedia) {
      removeMediaFile(mediaDir, current.media_url);
    }
    if (body.poster_url !== undefined && current.poster_url && current.poster_url !== nextPoster) {
      removeMediaFile(mediaDir, current.poster_url);
    }
    db.prepare(`
      UPDATE galeria SET tipo = ?, categoria = ?, tema = ?, titulo = ?, kicker = ?, fecha = ?, tamano = ?,
        versiculo = ?, media_url = ?, poster_url = ?, orden = ?, activo = ? WHERE id = ?
    `).run(
      body.tipo === "video" ? "video" : body.tipo === "foto" ? "foto" : current.tipo,
      body.categoria !== undefined ? str(body.categoria, 60) : current.categoria,
      body.tema !== undefined ? str(body.tema, 60) : current.tema,
      titulo,
      body.kicker !== undefined ? str(body.kicker, 100) : current.kicker,
      body.fecha !== undefined ? str(body.fecha, 40) : current.fecha,
      body.tamano !== undefined ? str(body.tamano, 20) : current.tamano,
      body.versiculo !== undefined ? str(body.versiculo, 240) : current.versiculo,
      nextMedia,
      nextPoster,
      body.orden !== undefined ? Number(body.orden) || 0 : current.orden,
      body.activo !== undefined ? (body.activo ? 1 : 0) : current.activo,
      id
    );
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "DELETE" && galleryMatch) {
    const id = Number(galleryMatch[1]);
    const current = db.prepare("SELECT media_url, poster_url FROM galeria WHERE id = ?").get(id);
    if (!current) return sendJson(res, 404, { error: "Contenido no encontrado." });
    db.prepare("DELETE FROM galeria WHERE id = ?").run(id);
    removeMediaFile(mediaDir, current.media_url);
    removeMediaFile(mediaDir, current.poster_url);
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && pathname === "/api/admin/equipos") {
    return sendJson(res, 200, { equipos: db.prepare("SELECT * FROM equipos ORDER BY orden, id").all() });
  }

  const teamMatch = pathname.match(/^\/api\/admin\/equipos\/(\d+)$/);
  if (req.method === "PATCH" && teamMatch) {
    const id = Number(teamMatch[1]);
    const current = db.prepare("SELECT * FROM equipos WHERE id = ?").get(id);
    if (!current) return sendJson(res, 404, { error: "Equipo no encontrado." });
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: "Solicitud inválida" }); }
    const nextPhoto = body.foto_url !== undefined ? str(body.foto_url, 300) : current.foto_url;
    if (body.foto_url !== undefined && current.foto_url && current.foto_url !== nextPhoto) {
      removeMediaFile(mediaDir, current.foto_url);
    }
    db.prepare(`
      UPDATE equipos SET nombre = ?, etiqueta = ?, icono = ?, descripcion = ?, meta = ?,
        lider_nombre = ?, lider_cargo = ?, foto_url = ?, orden = ?, activo = ?, updated_at = ? WHERE id = ?
    `).run(
      body.nombre !== undefined ? str(body.nombre, 80) : current.nombre,
      body.etiqueta !== undefined ? str(body.etiqueta, 60) : current.etiqueta,
      body.icono !== undefined ? str(body.icono, 30) : current.icono,
      body.descripcion !== undefined ? str(body.descripcion, 600) : current.descripcion,
      body.meta !== undefined ? str(body.meta, 120) : current.meta,
      body.lider_nombre !== undefined ? str(body.lider_nombre, 120) : current.lider_nombre,
      body.lider_cargo !== undefined ? str(body.lider_cargo, 120) : current.lider_cargo,
      nextPhoto,
      body.orden !== undefined ? Number(body.orden) || 0 : current.orden,
      body.activo !== undefined ? (body.activo ? 1 : 0) : current.activo,
      nowIso(),
      id
    );
    return sendJson(res, 200, { ok: true });
  }

  return sendJson(res, 404, { error: "Ruta no encontrada" });
}
