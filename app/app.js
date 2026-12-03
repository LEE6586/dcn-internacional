/* ==========================================================================
   DCN Móvil — PWA
   ========================================================================== */
(() => {
  "use strict";

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));

  const TOKEN_KEY = "dcn_app_token";
  function storageGet(key) {
    try { return localStorage.getItem(key) || ""; } catch { return ""; }
  }
  function storageSet(key, value) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {}
  }
  const state = {
    token: storageGet(TOKEN_KEY),
    route: "home",
    list: [],
    installPrompt: null,
    offline: false
  };

  function setToken(token) {
    state.token = token || "";
    storageSet(TOKEN_KEY, state.token);
  }

  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("is-visible");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("is-visible"), 3000);
  }

  function isInstalled() {
    return window.matchMedia?.("(display-mode: standalone)")?.matches || navigator.standalone === true;
  }

  function showInstallHelp() {
    alert("Para instalar DCN Móvil en Android:\n\n1. Abre esta página en Chrome.\n2. Toca el menú ⋮ arriba a la derecha.\n3. Elige “Instalar aplicación” o “Agregar a pantalla de inicio”.\n4. Confirma.\n\nSi no aparece esa opción, actualiza Chrome y vuelve a intentarlo.");
  }

  async function triggerInstall() {
    if (!state.installPrompt) {
      showInstallHelp();
      return;
    }
    state.installPrompt.prompt();
    const choice = await state.installPrompt.userChoice;
    if (choice?.outcome === "accepted") toast("Instalación iniciada.");
    state.installPrompt = null;
    if (state.route === "settings") renderSettings();
    else if (state.route === "home") renderHome();
  }

  function installCardHTML() {
    if (isInstalled()) return "";
    return `<section class="card install-card">
      <span class="mono">Aplicación Android</span>
      <h2>Instala DCN Móvil</h2>
      <p>Agrégala a tu pantalla de inicio para recibir notificaciones y abrirla como una app.</p>
      <div class="card-actions"><button class="btn" id="installHome" type="button">Instalar en el teléfono</button></div>
    </section>`;
  }

  async function api(path, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (state.token) headers.authorization = `Bearer ${state.token}`;
    if (options.body && !(options.body instanceof FormData)) headers["content-type"] = "application/json";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let res;
    try {
      res = await fetch(path, { ...options, headers, signal: options.signal || controller.signal });
    } catch (error) {
      if (error.name === "AbortError") throw new Error("La conexión tardó demasiado. Revisa tu internet e intenta de nuevo.");
      throw error;
    } finally {
      clearTimeout(timer);
    }
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setToken("");
      showLogin();
      const error = new Error(data.error || "Sesión vencida.");
      error.status = 401;
      throw error;
    }
    if (!res.ok) {
      const error = new Error(data.error || "No se pudo cargar la información.");
      error.status = res.status;
      throw error;
    }
    return data;
  }

  function fmtDate(value) {
    if (!value) return "—";
    const date = new Date(String(value).replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
    return date.toLocaleDateString("es-VE", { day: "2-digit", month: "short", year: "numeric" });
  }

  function fmtDateTime(value) {
    if (!value) return "—";
    const date = new Date(String(value).replace(" ", "T"));
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("es-VE", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  }

  function money(value) {
    return Number(value || 0).toLocaleString("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function groupLabel(group) {
    return { hombres: "Hombres", mujeres: "Mujeres", jovenes: "Jóvenes" }[group] || group || "—";
  }

  function phoneDigits(phone) {
    let digits = String(phone || "").replace(/\D/g, "");
    if (digits.startsWith("0")) digits = "58" + digits.slice(1);
    return digits;
  }

  function waLink(phone, text = "Hola, te escribimos de DCN Internacional.") {
    const digits = phoneDigits(phone);
    return digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : "";
  }

  function showLogin() {
    $("#appView").hidden = true;
    $("#loginView").hidden = false;
    setTimeout(() => $("#usuario")?.focus(), 50);
  }

  function showApp() {
    $("#loginView").hidden = true;
    $("#appView").hidden = false;
    registerServiceWorker();
    navigate(location.hash.replace(/^#\/?/, "") || "home");
  }

  function routeName() {
    return (location.hash.replace(/^#\/?/, "") || "home").split("?")[0];
  }

  function navigate(route) {
    const allowed = new Set(["home", "mensajes", "inscripciones", "ofrendas", "celulas", "mas", "settings"]);
    state.route = allowed.has(route) ? route : "home";
    if (location.hash !== `#/${state.route}`) history.replaceState({}, "", `#/${state.route}`);
    $$(".bottom-nav button").forEach((btn) => {
      const r = btn.dataset.route;
      const active = r === state.route || (r === "mas" && ["celulas", "settings"].includes(state.route));
      btn.classList.toggle("is-active", active);
    });
    renderRoute();
  }

  function setView(html) {
    const view = $("#view");
    if (view) view.innerHTML = html;
  }

  function pageHead(kicker, title, text = "") {
    return `<div class="page-head"><span class="mono">${esc(kicker)}</span><h1>${esc(title)}</h1>${text ? `<p>${esc(text)}</p>` : ""}</div>`;
  }

  function empty(message) {
    return `<p class="empty">${esc(message)}</p>`;
  }

  /* ── INICIO ──────────────────────────────────────────────────────────── */
  async function renderHome() {
    setView(`
      <div class="hero">
        <span class="mono">DCN Internacional</span>
        <h1>Buenos días,<br />bienvenido.</h1>
        <p>Resumen de la actividad de la iglesia y los registros más recientes.</p>
      </div>
      <div class="stats" id="homeStats">
        <div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>
      </div>
      <div class="section-head"><h2>Últimos movimientos</h2><span id="homeCount"></span></div>
      <div class="list" id="recentList"><div class="skeleton"></div><div class="skeleton"></div></div>
      ${installCardHTML()}`);

    try {
      const data = await api("/api/app/summary");
      const s = data.resumen || {};
      const stats = $("#homeStats");
      if (stats) {
        stats.innerHTML = `
          <article class="stat stat--alert"><span class="mono">Mensajes nuevos</span><strong>${esc(s.mensajes || 0)}</strong><span>Pendientes de atender</span></article>
          <article class="stat"><span class="mono">Inscripciones</span><strong>${esc(s.inscripciones || 0)}</strong><span>${esc(s.hoy?.inscripciones || 0)} hoy</span></article>
          <article class="stat"><span class="mono">Ofrendas</span><strong>${esc(s.ofrendas || 0)}</strong><span>${esc(s.hoy?.ofrendas || 0)} hoy</span></article>
          <article class="stat stat--green"><span class="mono">Células</span><strong>${esc(s.celulas || 0)}</strong><span>${esc(s.personas || 0)} personas</span></article>`;
      }
      const badge = $("#badgeMessages");
      if (badge) {
        badge.hidden = !(s.mensajes > 0);
        badge.textContent = s.mensajes > 99 ? "99+" : String(s.mensajes || "");
      }
      const recent = data.recientes || [];
      if ($("#homeCount")) $("#homeCount").textContent = `${recent.length} recientes`;
      const list = $("#recentList");
      if (list) {
        list.innerHTML = recent.length ? recent.map((item) => `
          <button class="item" type="button" data-goto="${item.tipo === "mensaje" ? "mensajes" : item.tipo === "inscripcion" ? "inscripciones" : "ofrendas"}">
            <span class="item__top"><strong>${esc(item.titulo || item.tipo)}</strong><span class="mono">${esc(fmtDate(item.created_at))}</span></span>
            <span class="item__body">${esc(item.detalle || "")}</span>
            <span class="item__meta"><span class="pill">${esc(item.tipo)}</span></span>
          </button>`).join("") : empty("Aún no hay movimientos recientes.");
        list.querySelectorAll("[data-goto]").forEach((el) => el.addEventListener("click", () => navigate(el.dataset.goto)));
      }
      $("#installHome")?.addEventListener("click", triggerInstall);
    } catch (error) {
      toast(error.message);
    }
  }

  /* ── LISTAS ──────────────────────────────────────────────────────────── */
  const listConfig = {
    mensajes: { endpoint: "/api/app/messages", title: "Mensajes", kicker: "Bandeja", text: "Mensajes de contacto, oración y visitas.", status: true },
    inscripciones: { endpoint: "/api/app/inscripciones", title: "Inscripciones", kicker: "Escuela", text: "Personas inscritas en los módulos de formación." },
    ofrendas: { endpoint: "/api/app/ofrendas", title: "Ofrendas", kicker: "Tesorería", text: "Diezmos, ofrendas y aportes registrados." },
    celulas: { endpoint: "/api/app/celulas", title: "Células", kicker: "Reportes", text: "Células reportadas por los líderes." }
  };

  function renderListPage(kind) {
    const cfg = listConfig[kind];
    setView(`
      ${pageHead(cfg.kicker, cfg.title, cfg.text)}
      <form class="toolbar" id="searchForm">
        <input type="search" id="q" placeholder="Buscar…" autocomplete="off" />
        ${cfg.status ? '<select id="statusFilter"><option value="">Todos</option><option value="nuevo">Nuevos</option><option value="respondido">Atendidos</option></select>' : ""}
        <button class="btn btn--ghost" type="submit">Buscar</button>
      </form>
      <p class="mono" id="listCount"></p>
      <div class="list" id="list"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>`);
    $("#searchForm")?.addEventListener("submit", (event) => {
      event.preventDefault();
      loadList(kind);
    });
    $("#statusFilter")?.addEventListener("change", () => loadList(kind));
    loadList(kind);
  }

  async function loadList(kind) {
    const cfg = listConfig[kind];
    const list = $("#list");
    if (!list) return;
    list.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    const params = new URLSearchParams();
    const q = $("#q")?.value.trim();
    if (q) params.set("q", q);
    const status = $("#statusFilter")?.value;
    if (status) params.set("status", status);
    try {
      const data = await api(`${cfg.endpoint}?${params.toString()}`);
      const rows = data.rows || [];
      state.list = rows;
      if ($("#listCount")) $("#listCount").textContent = `${rows.length} registro(s)`;
      if (!rows.length) { list.innerHTML = empty("No hay registros con esos filtros."); return; }
      list.innerHTML = rows.map((row) => listItemHTML(kind, row)).join("");
      list.querySelectorAll("[data-detail]").forEach((el) => {
        el.addEventListener("click", () => {
          const item = state.list.find((r) => String(r.id) === el.dataset.detail);
          if (item) openDetail(kind, item);
        });
      });
    } catch (error) {
      list.innerHTML = empty(error.message);
    }
  }

  function listItemHTML(kind, row) {
    if (kind === "mensajes") {
      return `<button class="item" type="button" data-detail="${row.id}">
        <span class="item__top"><strong>${esc(row.name)}</strong><span class="mono">${esc(fmtDate(row.created_at))}</span></span>
        <span class="item__body">${esc(row.message)}</span>
        <span class="item__meta"><span class="pill ${row.status === "respondido" ? "pill--ok" : "pill--new"}">${row.status === "respondido" ? "Atendido" : "Nuevo"}</span><span>${esc(row.topic || "Mensaje")}</span>${row.phone ? `<span>· ${esc(row.phone)}</span>` : ""}</span>
      </button>`;
    }
    if (kind === "inscripciones") {
      return `<button class="item" type="button" data-detail="${row.id}">
        <span class="item__top"><strong>${esc(row.name)}</strong><span class="mono">${esc(fmtDate(row.created_at))}</span></span>
        <span class="item__body">${esc(row.course)} · ${esc(row.schedule)} · ${esc(row.mode)}</span>
        <span class="item__meta"><span class="pill">${esc(row.code || "Inscripción")}</span>${row.phone ? `<span>${esc(row.phone)}</span>` : ""}</span>
      </button>`;
    }
    if (kind === "ofrendas") {
      return `<button class="item" type="button" data-detail="${row.id}">
        <span class="item__top"><strong>${esc(row.name)}</strong><span class="mono">${esc(fmtDate(row.date))}</span></span>
        <span class="item__body">${esc(row.currency)} ${esc(money(row.amount))} · ${esc(row.method)}${row.designation ? ` · ${esc(row.designation)}` : ""}</span>
        <span class="item__meta"><span class="pill">${esc(row.code || "Ofrenda")}</span>${row.ref ? `<span>Ref. ${esc(row.ref)}</span>` : ""}</span>
      </button>`;
    }
    return `<button class="item" type="button" data-detail="${row.id}">
      <span class="item__top"><strong>${esc(row.lider || "Líder")}</strong><span class="mono">${esc(fmtDate(row.fecha))}</span></span>
      <span class="item__body">${esc(row.palabra)}</span>
      <span class="item__meta"><span class="pill">${esc(groupLabel(row.grupo))}</span><span>${esc(row.personas)} personas</span></span>
    </button>`;
  }

  /* ── DETALLE ─────────────────────────────────────────────────────────── */
  function openDetail(kind, row) {
    const body = $("#detailBody");
    const dialog = $("#detailDialog");
    if (!body || !dialog) return;
    const wa = waLink(row.phone, `Hola ${row.name || ""}, te escribimos de DCN Internacional.`);
    const actions = [];
    if (wa) actions.push(`<a class="btn" href="${wa}" target="_blank" rel="noopener">WhatsApp</a>`);
    if (row.phone) actions.push(`<a class="btn btn--ghost" href="tel:${esc(row.phone)}">Llamar</a>`);
    if (row.email) actions.push(`<a class="btn btn--ghost" href="mailto:${esc(row.email)}">Correo</a>`);

    if (kind === "mensajes") {
      body.innerHTML = `
        <span class="mono">Mensaje</span>
        <h2>${esc(row.name)}</h2>
        <p class="mono">${esc(row.topic || "Contacto")} · ${esc(fmtDateTime(row.created_at))}</p>
        <dl>
          ${row.email ? `<dt>Correo</dt><dd>${esc(row.email)}</dd>` : ""}
          ${row.phone ? `<dt>WhatsApp</dt><dd>${esc(row.phone)}</dd>` : ""}
          <dt>Código</dt><dd>${esc(row.code || "—")}</dd>
        </dl>
        <p class="message">${esc(row.message)}</p>
        <div class="card-actions">${actions.join("")}</div>
        <div class="card-actions"><button class="btn btn--ghost" id="markRead" type="button">${row.status === "respondido" ? "Marcar como nuevo" : "Marcar como atendido"}</button></div>`;
      $("#markRead")?.addEventListener("click", async () => {
        try {
          await api(`/api/app/messages/${row.id}`, {
            method: "PATCH",
            body: JSON.stringify({ status: row.status === "respondido" ? "nuevo" : "respondido" })
          });
          dialog.close();
          await loadList("mensajes");
          toast("Mensaje actualizado.");
        } catch (error) { toast(error.message); }
      });
    } else if (kind === "inscripciones") {
      body.innerHTML = `
        <span class="mono">Inscripción</span>
        <h2>${esc(row.name)}</h2>
        <p class="mono">${esc(row.code || "")} · ${esc(fmtDateTime(row.created_at))}</p>
        <dl>
          <dt>Módulo</dt><dd>${esc(row.course)}</dd>
          <dt>Horario</dt><dd>${esc(row.schedule || "—")}</dd>
          <dt>Modalidad</dt><dd>${esc(row.mode || "—")}</dd>
          <dt>Edad</dt><dd>${esc(row.age || "—")}</dd>
          ${row.email ? `<dt>Correo</dt><dd>${esc(row.email)}</dd>` : ""}
          ${row.phone ? `<dt>WhatsApp</dt><dd>${esc(row.phone)}</dd>` : ""}
        </dl>
        <div class="card-actions">${actions.join("")}</div>`;
    } else if (kind === "ofrendas") {
      body.innerHTML = `
        <span class="mono">Ofrenda</span>
        <h2>${esc(row.name)}</h2>
        <p class="mono">${esc(row.code || "")} · ${esc(fmtDate(row.date))}</p>
        <dl>
          <dt>Monto</dt><dd>${esc(row.currency)} ${esc(money(row.amount))}</dd>
          <dt>Método</dt><dd>${esc(row.method || "—")}</dd>
          <dt>Destino</dt><dd>${esc(row.designation || "—")}</dd>
          <dt>Referencia</dt><dd>${esc(row.ref || "—")}</dd>
          ${row.notes ? `<dt>Notas</dt><dd>${esc(row.notes)}</dd>` : ""}
          ${row.phone ? `<dt>WhatsApp</dt><dd>${esc(row.phone)}</dd>` : ""}
        </dl>
        <div class="card-actions">${actions.join("")}</div>`;
    } else {
      body.innerHTML = `
        <span class="mono">Célula · ${esc(groupLabel(row.grupo))}</span>
        <h2>${esc(row.lider || "Líder")}</h2>
        <p class="mono">${esc(fmtDate(row.fecha))}</p>
        <dl>
          <dt>Palabra</dt><dd>${esc(row.palabra)}</dd>
          <dt>Personas</dt><dd>${esc(row.personas)}</dd>
          <dt>Grupo</dt><dd>${esc(groupLabel(row.grupo))}</dd>
          ${row.notas ? `<dt>Notas</dt><dd>${esc(row.notas)}</dd>` : ""}
        </dl>`;
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  /* ── MÁS / AJUSTES ───────────────────────────────────────────────────── */
  function renderMore() {
    setView(`
      ${pageHead("Accesos", "Más", "Células, notificaciones y configuración de la app.")}
      <div class="list">
        <button class="item" type="button" id="goCells"><span class="item__top"><strong>Células</strong><span class="mono">→</span></span><span class="item__body">Reportes de células por líder, grupo y fecha.</span></button>
        <button class="item" type="button" id="goSettings"><span class="item__top"><strong>Notificaciones y ajustes</strong><span class="mono">→</span></span><span class="item__body">Activa avisos, instala la app o cierra sesión.</span></button>
      </div>
      <div class="card">
        <h2>DCN Internacional</h2>
        <p>La cruz es nuestro norte. Donde tu familia es restaurada.</p>
        <div class="card-actions"><a class="btn btn--ghost" href="https://dcninternacionalsf.com/dcn/" target="_blank" rel="noopener">Ir al sitio web</a></div>
      </div>`);
    $("#goCells")?.addEventListener("click", () => navigate("celulas"));
    $("#goSettings")?.addEventListener("click", () => navigate("settings"));
  }

  function renderSettings() {
    const canInstall = !!state.installPrompt;
    const installed = isInstalled();
    const pushSupported = "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
    const permission = pushSupported ? Notification.permission : "unsupported";
    const installLabel = installed ? "Aplicación instalada" : canInstall ? "Instalar en Android" : "Ver cómo instalar";
    setView(`
      ${pageHead("Configuración", "Ajustes", "Notificaciones y acceso de este dispositivo.")}
      <div class="card">
        <h2>Notificaciones</h2>
        <p>Recibe un aviso cuando alguien escriba, se inscriba o registre una ofrenda.</p>
        <p class="mono" id="pushState">${permission === "granted" ? "Permiso concedido" : permission === "denied" ? "Permiso bloqueado en el navegador" : "Sin activar"}</p>
        <div class="card-actions">
          <button class="btn" id="pushBtn" type="button" ${!pushSupported ? "disabled" : ""}>${permission === "granted" ? "Sincronizar notificaciones" : "Activar notificaciones"}</button>
          <button class="btn btn--ghost" id="pushOffBtn" type="button">Desactivar</button>
        </div>
      </div>
      <div class="card">
        <h2>Instalar aplicación</h2>
        <p>Agrega DCN Móvil a la pantalla de inicio para abrirla como una app.</p>
        <div class="card-actions">
          <button class="btn" id="installBtn" type="button" ${installed ? "disabled" : ""}>${installLabel}</button>
        </div>
      </div>
      <div class="card">
        <h2>Cuenta</h2>
        <p class="mono">Sesión administrativa</p>
        <div class="card-actions"><button class="btn btn--danger" id="logoutBtn" type="button">Cerrar sesión</button></div>
      </div>`);

    $("#pushBtn")?.addEventListener("click", enablePush);
    $("#pushOffBtn")?.addEventListener("click", disablePush);
    $("#logoutBtn")?.addEventListener("click", logout);
    $("#installBtn")?.addEventListener("click", triggerInstall);
    syncPush();
  }

  /* ── PUSH ─────────────────────────────────────────────────────────────── */
  async function registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return null;
    try {
      return await navigator.serviceWorker.register("/app/sw.js", { scope: "/app/" });
    } catch (error) {
      console.warn("[DCN] Service worker:", error.message);
      return null;
    }
  }

  function base64UrlToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(base64);
    const output = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
    return output;
  }

  async function enablePush() {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      toast("Este navegador no soporta notificaciones push.");
      return;
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        toast("No se concedió permiso para notificaciones.");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const keyData = await api("/api/app/push/key");
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(keyData.publicKey)
        });
      }
      await api("/api/app/push/subscribe", {
        method: "POST",
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
      toast("Notificaciones activadas en este dispositivo.");
      renderSettings();
    } catch (error) {
      toast(error.message || "No se pudieron activar las notificaciones.");
    }
  }

  async function syncPush() {
    if (!("Notification" in window) || Notification.permission !== "granted" || !("serviceWorker" in navigator)) return;
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return;
      await api("/api/app/push/subscribe", {
        method: "POST",
        body: JSON.stringify({ subscription: subscription.toJSON() })
      });
    } catch {}
  }

  async function disablePush() {
    try {
      if ("serviceWorker" in navigator) {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          await api("/api/app/push/unsubscribe", {
            method: "POST",
            body: JSON.stringify({ endpoint: subscription.endpoint })
          });
          await subscription.unsubscribe();
        }
      }
      toast("Notificaciones desactivadas en este dispositivo.");
      renderSettings();
    } catch (error) {
      toast(error.message);
    }
  }

  /* ── SESIÓN ──────────────────────────────────────────────────────────── */
  async function logout() {
    try { await api("/api/app/logout", { method: "POST" }); } catch {}
    setToken("");
    showLogin();
  }

  $("#loginForm")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const error = $("#loginError");
    if (error) error.textContent = "";
    const button = $("#loginForm button[type=submit]");
    if (button) button.disabled = true;
    try {
      const data = await api("/api/app/login", {
        method: "POST",
        body: JSON.stringify({
          usuario: $("#usuario").value.trim(),
          password: $("#password").value
        })
      });
      setToken(data.token);
      $("#password").value = "";
      showApp();
    } catch (err) {
      if (error) error.textContent = err.status === 401 ? "Usuario o contraseña incorrectos." : err.message;
    } finally {
      if (button) button.disabled = false;
    }
  });

  /* ── NAVEGACIÓN ──────────────────────────────────────────────────────── */
  $$(".bottom-nav button").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.dataset.route));
  });

  $("#logoutTop")?.addEventListener("click", logout);

  $("#refreshBtn")?.addEventListener("click", async () => {
    const btn = $("#refreshBtn");
    btn?.classList.add("is-busy");
    try { await renderRoute(); toast("Información actualizada."); }
    finally { setTimeout(() => btn?.classList.remove("is-busy"), 500); }
  });

  $("#detailClose")?.addEventListener("click", () => $("#detailDialog")?.close());
  $("#detailDialog")?.addEventListener("click", (event) => {
    if (event.target === $("#detailDialog")) $("#detailDialog").close();
  });

  window.addEventListener("hashchange", () => {
    const route = routeName();
    if (route !== state.route) navigate(route);
  });

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    state.installPrompt = event;
    if (state.route === "settings") renderSettings();
  });

  async function renderRoute() {
    if (!state.token) { showLogin(); return; }
    const route = state.route;
    if (route === "home") await renderHome();
    else if (route === "mas") renderMore();
    else if (route === "settings") renderSettings();
    else if (listConfig[route]) renderListPage(route);
    else navigate("home");
  }

  window.addEventListener("error", (event) => {
    console.error("[DCN Móvil]", event.error || event.message);
    const error = $("#loginError");
    if (error && !$("#loginView").hidden) {
      error.textContent = "La aplicación tuvo un problema al cargar. Cierra y vuelve a abrir.";
    }
  });
  window.addEventListener("unhandledrejection", (event) => {
    console.error("[DCN Móvil]", event.reason);
  });

  /* ── INICIO ──────────────────────────────────────────────────────────── */
  (async function boot() {
    if (!state.token) { showLogin(); return; }
    try {
      await api("/api/app/me");
      showApp();
    } catch {
      showLogin();
    }
  })();
})();
