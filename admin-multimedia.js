/* ==========================================================================
   DCN — Administración de multimedia
   ========================================================================== */
(() => {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const state = { gallery: [], teams: [] };

  async function api(path, options = {}) {
    const res = await fetch(path, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { location.href = "/admin"; throw new Error("No autorizado"); }
    if (!res.ok) {
      const error = new Error(data.error || "No se pudo completar la solicitud.");
      error.status = res.status;
      throw error;
    }
    return data;
  }

  async function upload(file, folder, kind) {
    const body = new FormData();
    body.append("file", file);
    const res = await fetch(`/api/admin/media?folder=${encodeURIComponent(folder)}&kind=${encodeURIComponent(kind)}`, {
      method: "POST",
      credentials: "same-origin",
      body
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) { location.href = "/admin"; throw new Error("No autorizado"); }
    if (!res.ok) throw new Error(data.error || "No se pudo subir el archivo.");
    return data.url;
  }

  function setStatus(id, message) {
    const el = document.getElementById(id);
    if (el) el.textContent = message;
  }

  function setError(id, message = "") {
    const el = document.getElementById(id);
    if (el) el.textContent = message;
  }

  function mediaPreview(url, type, title) {
    if (!url) return `<div class="mm-item__placeholder">${esc(title || "Sin archivo")}<br />Se usará el diseño visual</div>`;
    if (type === "video") {
      return `<video src="${esc(url)}" muted loop playsinline preload="metadata"></video>`;
    }
    return `<img src="${esc(url)}" alt="${esc(title)}" loading="lazy" />`;
  }

  function renderGallery() {
    const wrap = $("#galleryList");
    if (!wrap) return;
    if (!state.gallery.length) {
      wrap.innerHTML = '<p class="mm-empty">Todavía no hay contenido en la galería.</p>';
      return;
    }
    wrap.innerHTML = state.gallery.map((item) => `
      <article class="mm-item">
        <div class="mm-item__media">
          ${mediaPreview(item.media_url, item.tipo, item.titulo)}
        </div>
        <div class="mm-item__body">
          <strong>${esc(item.titulo)}</strong>
          <span>${item.tipo === "video" ? "Video" : "Foto"} · ${esc(item.categoria || "general")} · ${esc(item.fecha || "sin fecha")}</span>
          <span>${item.activo ? "Visible" : "Oculto"}</span>
        </div>
        <div class="mm-item__actions">
          <button class="mm-btn" type="button" data-edit-gallery="${item.id}">Editar</button>
          <button class="mm-btn mm-btn--danger" type="button" data-delete-gallery="${item.id}">Eliminar</button>
        </div>
      </article>`).join("");
  }

  function showGalleryForm(item = null) {
    const form = $("#galleryForm");
    if (!form) return;
    form.hidden = false;
    $("#gId").value = item ? item.id : "";
    $("#gTipo").value = item ? item.tipo : "foto";
    $("#gTitulo").value = item ? item.titulo : "";
    $("#gCategoria").value = item ? item.categoria : "";
    $("#gTema").value = item ? item.tema : "adoracion";
    $("#gKicker").value = item ? item.kicker || "" : "";
    $("#gFecha").value = item ? item.fecha || "" : "";
    $("#gTamano").value = item ? item.tamano || "" : "";
    $("#gOrden").value = item ? item.orden || 0 : state.gallery.length;
    $("#gVersiculo").value = item ? item.versiculo || "" : "";
    $("#gMediaUrl").value = item ? item.media_url || "" : "";
    $("#gPosterUrl").value = item ? item.poster_url || "" : "";
    $("#gActivo").checked = item ? !!item.activo : true;
    $("#gFile").value = "";
    $("#gPoster").value = "";
    $("#gSave").textContent = item ? "Actualizar contenido" : "Guardar contenido";
    setError("gError");
    setStatus("gStatus", "");
    renderGalleryPreview();
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderGalleryPreview() {
    const wrap = $("#gPreview");
    if (!wrap) return;
    const media = $("#gMediaUrl").value;
    const poster = $("#gPosterUrl").value;
    const type = $("#gTipo").value;
    wrap.innerHTML = [
      media ? `<div class="mm-preview__item">${mediaPreview(media, type, "Archivo actual")}<span>Archivo actual</span></div>` : "",
      poster ? `<div class="mm-preview__item"><img src="${esc(poster)}" alt="Portada" /><span>Portada</span></div>` : ""
    ].join("");
  }

  function resetGalleryForm() {
    const form = $("#galleryForm");
    if (form) form.hidden = true;
    $("#gFile").value = "";
    $("#gPoster").value = "";
    setError("gError");
  }

  /* ── GALERÍA ─────────────────────────────────────────────────────────── */
  async function loadGallery() {
    const data = await api("/api/admin/galeria");
    state.gallery = data.items || [];
    renderGallery();
    setStatus("gStatus", `${state.gallery.length} contenido(s) en la galería.`);
  }

  $("#newGallery")?.addEventListener("click", () => showGalleryForm());
  $("#gCancel")?.addEventListener("click", resetGalleryForm);
  $("#gTipo")?.addEventListener("change", renderGalleryPreview);

  $("#galleryForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    setError("gError");
    const button = $("#gSave");
    if (button) button.disabled = true;
    try {
      let mediaUrl = $("#gMediaUrl").value;
      let posterUrl = $("#gPosterUrl").value;
      const file = $("#gFile").files[0];
      const poster = $("#gPoster").files[0];
      if (file) mediaUrl = await upload(file, "galeria", "media");
      if (poster) posterUrl = await upload(poster, "galeria", "poster");

      const payload = {
        tipo: $("#gTipo").value,
        titulo: $("#gTitulo").value.trim(),
        categoria: $("#gCategoria").value.trim(),
        tema: $("#gTema").value,
        kicker: $("#gKicker").value.trim(),
        fecha: $("#gFecha").value.trim(),
        tamano: $("#gTamano").value,
        versiculo: $("#gVersiculo").value.trim(),
        media_url: mediaUrl,
        poster_url: posterUrl,
        orden: Number($("#gOrden").value) || 0,
        activo: $("#gActivo").checked
      };
      const id = $("#gId").value;
      if (id) await api(`/api/admin/galeria/${id}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await api("/api/admin/galeria", { method: "POST", body: JSON.stringify(payload) });

      resetGalleryForm();
      await loadGallery();
      setStatus("gStatus", "Contenido guardado correctamente.");
    } catch (error) {
      setError("gError", error.message);
    } finally {
      if (button) button.disabled = false;
    }
  });

  $("#galleryList")?.addEventListener("click", async (event) => {
    const edit = event.target.closest("[data-edit-gallery]");
    if (edit) {
      const item = state.gallery.find((x) => String(x.id) === edit.dataset.editGallery);
      if (item) showGalleryForm(item);
      return;
    }
    const remove = event.target.closest("[data-delete-gallery]");
    if (remove) {
      const item = state.gallery.find((x) => String(x.id) === remove.dataset.deleteGallery);
      if (!item || !confirm(`¿Eliminar "${item.titulo}" de la galería?`)) return;
      try {
        await api(`/api/admin/galeria/${item.id}`, { method: "DELETE" });
        await loadGallery();
        setStatus("gStatus", "Contenido eliminado.");
      } catch (error) {
        setStatus("gStatus", error.message);
      }
    }
  });

  /* ── EQUIPOS ─────────────────────────────────────────────────────────── */
  function teamPhoto(team) {
    if (team.foto_url) return `<img class="mm-team__photo" src="${esc(team.foto_url)}" alt="${esc(team.lider_nombre || team.nombre)}" />`;
    const initials = (team.lider_nombre || team.nombre || "DCN").split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
    return `<span class="mm-team__initials">${esc(initials)}</span>`;
  }

  function renderTeams() {
    const wrap = $("#teamsList");
    if (!wrap) return;
    wrap.innerHTML = state.teams.map((team) => `
      <form class="mm-team" data-team-id="${team.id}">
        <div class="mm-team__head">
          ${teamPhoto(team)}
          <div>
            <strong>${esc(team.nombre)}</strong>
            <span>${esc(team.etiqueta || "Equipo de 12")}</span>
          </div>
        </div>
        <label class="field">
          <span class="field__label mono">Nombre del líder</span>
          <input type="text" name="lider_nombre" maxlength="120" value="${esc(team.lider_nombre || "")}" placeholder="Nombre y apellido" />
        </label>
        <label class="field">
          <span class="field__label mono">Cargo en la iglesia</span>
          <input type="text" name="lider_cargo" maxlength="120" value="${esc(team.lider_cargo || "")}" placeholder="Líder de jóvenes, diácono…" />
        </label>
        <label class="field">
          <span class="field__label mono">Foto del líder</span>
          <input type="file" name="foto" accept="image/jpeg,image/png,image/webp,image/avif" />
        </label>
        <label class="field">
          <span class="field__label mono">Descripción del equipo</span>
          <textarea name="descripcion" rows="3" maxlength="600">${esc(team.descripcion || "")}</textarea>
        </label>
        <div class="mm-team__actions">
          <button class="btn btn--solid" type="submit">Guardar</button>
          <span class="mm-team__status"></span>
        </div>
      </form>`).join("");
  }

  async function loadTeams() {
    const data = await api("/api/admin/equipos");
    state.teams = data.equipos || [];
    renderTeams();
    setStatus("teamStatus", `${state.teams.length} equipo(s).`);
  }

  $("#teamsList")?.addEventListener("submit", async (event) => {
    const form = event.target.closest("[data-team-id]");
    if (!form) return;
    event.preventDefault();
    const status = form.querySelector(".mm-team__status");
    const button = form.querySelector("button[type=submit]");
    if (button) button.disabled = true;
    if (status) status.textContent = "Guardando…";
    try {
      let fotoUrl = state.teams.find((t) => String(t.id) === form.dataset.teamId)?.foto_url || "";
      const file = form.querySelector('input[name="foto"]')?.files[0];
      if (file) fotoUrl = await upload(file, "equipos", "poster");
      await api(`/api/admin/equipos/${form.dataset.teamId}`, {
        method: "PATCH",
        body: JSON.stringify({
          lider_nombre: form.querySelector('input[name="lider_nombre"]').value.trim(),
          lider_cargo: form.querySelector('input[name="lider_cargo"]').value.trim(),
          descripcion: form.querySelector('textarea[name="descripcion"]').value.trim(),
          foto_url: fotoUrl
        })
      });
      await loadTeams();
      setStatus("teamStatus", "Equipo actualizado.");
    } catch (error) {
      if (status) status.textContent = error.message;
    } finally {
      if (button) button.disabled = false;
    }
  });

  /* ── SALIR ───────────────────────────────────────────────────────────── */
  $("#logoutBtn")?.addEventListener("click", async () => {
    try { await api("/api/admin/logout", { method: "POST" }); } catch {}
    location.href = "/admin";
  });

  /* ── INICIO ──────────────────────────────────────────────────────────── */
  (async function init() {
    try {
      await Promise.all([loadGallery(), loadTeams()]);
    } catch (error) {
      setStatus("gStatus", error.message);
    }
  })();
})();
