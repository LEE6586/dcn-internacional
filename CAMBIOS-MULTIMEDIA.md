# Multimedia y Equipos de 12 — guía

## Seguridad

- `/admin/multimedia` y `/admin/lideres` **no se muestran sin sesión administrativa**.
- Si alguien entra directo, el servidor lo redirige a `/admin` para iniciar sesión.
- El acceso usa el usuario administrador (`admin` por defecto) y la clave de `DCN_ADMIN_PASSWORD`.
- Las API de administración también validan la sesión.

## Acceso

- **Panel:** https://dcninternacionalsf.com/admin
- **Multimedia:** https://dcninternacionalsf.com/admin/multimedia
- **Galería pública:** https://dcninternacionalsf.com/dcn/#galeria
- **Equipos de 12:** https://dcninternacionalsf.com/dcn/#equipos

El acceso usa el usuario administrador (`admin` por defecto) y la clave de `DCN_ADMIN_PASSWORD`.

## Galería

En **Admin → Multimedia → Fotos y videos**:

1. Pulsa **+ Agregar contenido**.
2. Elige **Foto** o **Video**.
3. Escribe el título y, si quieres, categoría, tema, etiqueta, fecha y descripción.
4. Selecciona el archivo:
   - Fotos: JPG, PNG, WEBP, AVIF o GIF.
   - Videos: MP4, WEBM, MOV u OGG.
   - Máximo: **80 MB**.
5. Para videos, puedes subir una **portada** (imagen).
6. Guarda.

Para editar o eliminar, usa los botones de cada tarjeta.

La galería del sitio se actualiza automáticamente al recargar la página.

## Equipos de 12

En **Admin → Multimedia → Líderes y fotografías**:

- Cada uno de los tres equipos (Hombres, Mujeres, Jóvenes) tiene:
  - Nombre del líder.
  - Cargo en la iglesia.
  - Foto del líder.
  - Descripción del equipo.
- Pulsa **Guardar** en el equipo que edites.

La sección pública **Equipos de 12** mostrará la foto, el nombre y el cargo del líder.

## Dónde se guardan los archivos

- Fotos y videos: `/data/media/` dentro del volumen persistente.
- Base de datos: `/data/dcn.db`.
- Un redeploy de código **no borra** las fotos ni los videos.

> El respaldo automático actual cubre la base de datos. Para respaldar fotos y videos, descarga una copia de `/data/media/` desde el servidor o configura un respaldo del volumen.

## Subir los cambios a GitHub

Sube estos archivos a la raíz del repositorio:

```text
server.mjs
contenido-api.mjs
admin.html
admin.js
admin-lideres.html
admin-multimedia.html
admin-multimedia.js
admin-multimedia.css
CAMBIOS-MULTIMEDIA.md
```

Y estos dentro de `dcn/`:

```text
dcn/church.js
dcn/church.css
```

Después haz **Redeploy** en Coolify.

No subas `data/`, `media/` ni archivos `.db` al repositorio.
