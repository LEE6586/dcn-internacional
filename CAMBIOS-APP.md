# DCN Móvil — PWA Android

## Acceso

```text
https://dcninternacionalsf.com/app/
```

- Usuario: el mismo administrador (`admin` por defecto).
- Contraseña: `DCN_ADMIN_PASSWORD`.
- Todos los dispositivos autorizados pueden entrar con esas credenciales.

## Instalación en Android

1. Abre `/app/` en **Chrome**.
2. Menú **⋮ → Instalar aplicación** o **Agregar a pantalla de inicio**.
3. Abre **DCN Móvil** desde el ícono.
4. Entra a **Más → Ajustes**.
5. Pulsa **Activar notificaciones** y concede el permiso.

También puedes usar **Instalar en Android** dentro de Ajustes cuando Chrome muestre esa opción.

## Qué incluye

- Inicio con resumen de mensajes, inscripciones, ofrendas y células.
- Mensajes con detalle, WhatsApp, llamada y correo.
- Inscripciones de la escuela.
- Ofrendas con monto, método y referencia.
- Células reportadas por líder, grupo y personas.
- Notificaciones push para:
  - Nuevo mensaje.
  - Nueva inscripción.
  - Nueva ofrenda.
- Cada teléfono que instale la app y active notificaciones recibe los avisos.

## Si la app se queda trabada

La versión nueva usa:

- Almacenamiento seguro aunque el navegador bloquee `localStorage`.
- Tiempo límite de 15 segundos para el login.
- Service Worker con caché `dcn-app-v2` y actualización desde red.
- Archivos `app.js?v=3` y `app.css?v=3` para evitar versiones viejas.

Si ya tenías la app instalada:

1. Cierra **DCN Móvil** por completo.
2. Abre Chrome y entra a `https://dcninternacionalsf.com/app/`.
3. Pulsa **Ctrl + F5** o recarga.
4. Vuelve a abrir la app instalada.

Si sigue trabada, elimina la app instalada y vuelve a instalarla desde Chrome.

## Seguridad

- La app no guarda la contraseña; usa un token de 30 días.
- El servidor puede revocar sesiones.
- No se expone SQLite ni el panel administrativo.
- HTTPS obligatorio.
- Límite de intentos de login.

## Backend

- `app-api.mjs`: login móvil, datos y suscripciones push.
- `web-push`: envío de notificaciones.
- Claves VAPID: se generan una vez en `/data/vapid.json` dentro del volumen persistente.
- Tablas: `app_sessions` y `app_push_subscriptions`.

No borres `/data/vapid.json`: si se pierde, los dispositivos deben volver a suscribirse.

## Subir a GitHub

Archivos nuevos o modificados:

```text
app-api.mjs
server.mjs
package.json
Dockerfile
app/index.html
app/app.css
app/app.js
app/sw.js
app/manifest.webmanifest
app/icons/icon-180.png
app/icons/icon-192.png
app/icons/icon-512.png
dcn/index.html
CAMBIOS-APP.md
```

Después haz **Redeploy** para que el Dockerfile ejecute `npm install` e instale `web-push`.

No subas `node_modules/`, `data/` ni `/data/vapid.json`.

## Notas

- En Android, las notificaciones dependen de Chrome y del ahorro de batería del teléfono.
- Si no llegan, revisa **Ajustes → Notificaciones**, el permiso de Chrome y la optimización de batería.
- La misma PWA se puede envolver como APK con Trusted Web Activity si luego quieres distribuir un archivo instalable.
