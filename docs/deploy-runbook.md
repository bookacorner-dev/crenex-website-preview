# Deploy runbook — crenex.io (sitio estático en Hostinger)

## Arquitectura del deploy

```
merge a main → GitHub Action (deploy-build.yml) → branch `build` → Hostinger (webhook) → public_html → crenex.io
```

- **Repo:** `bookacorner-dev/crenex-website-preview` — HTML estático, sin compilación del frontend. Antes de validar se reconstruyen los seis MP4 originales con `python3 docs/assemble_media.py`; ver `docs/media-source.md`.
- **`main`** = source of truth (incluye `docs/`, `.github/`, `.claude/`, `README.md`).
- **GHA `deploy-build.yml`:** en cada push a `main`, reconstruye y verifica los vídeos y ejecuta los gates de SEO, conservación y formulario. Sólo si pasan, espeja el sitio a **`build`**, excluyendo `docs/`, `.github/`, `.claude/`, `.openai/`, `node_modules/`, `.gitignore` y `README.md`.
- **Hostinger:** Git deploy conectado a la branch **`build`**, dir `public_html`, con deploy key read-only + webhook (auto-deploy en cada push a `build`).
- **GitHub Pages:** apagado — Hostinger es producción.

## Publicar un cambio

1. Branch feature desde `main`; editás los `.html` / `assets`.
2. Si agregás/quitás/renombrás una página → actualizá **`sitemap.xml`** (y `robots.txt` si corresponde) a mano.
3. Ejecutar `python3 docs/assemble_media.py`, `python3 docs/check_seo.py`, `python3 docs/check_release.py` y `node --test docs/check_demo_measurement.cjs`; revisar JS y la versión de escritorio/móvil. PR con checks correctos → merge a `main`.
4. El GHA corre solo → actualiza `build` → Hostinger pulea → **live en ~1-2 min**.
5. Verificar en `https://crenex.io`.

## Verificar un lanzamiento autorizado (end-to-end)

```bash
# Tras fusionar el PR aprobado, ver la Action correr.
gh run watch                    # o pestaña Actions

# 3) confirmar que build se actualizó
git fetch origin && git log -1 origin/build --format='%ci %s'

# 4) confirmar que Hostinger deployó (esperar ~1-2 min)
python3 docs/check_seo.py --base-url https://crenex.io
```
Manual sin merge: **Actions → "Publish to build" → Run workflow** (`workflow_dispatch`).

Tanto el merge/push a `main` como el dispatch manual publican en producción. No usar cambios triviales ni dispatch para probar el pipeline. Comprobar además los seis vídeos (tipo MP4, Range), los subtítulos y los hashes del HTML publicado; que la Action termine correctamente no demuestra por sí solo que Hostinger haya actualizado el dominio.

> Si el paso 4 no refleja el cambio: revisá que el **webhook/auto-deployment** esté activo en hPanel → crenex.io → Git. Si no, en hPanel hay un botón "Deploy" para pullear a mano.

## Reglas / gotchas (no romper)

- El **`.htaccess` NO lleva rewrite tipo SPA** — es un sitio multi-página; un rewrite `→ index.html` genera soft-404s (malos para SEO). Ver headers de seguridad en el `.htaccess`.
- **`noindex` solo en preview.** En producción = `index,follow`.
- **Nada sensible en el `build`:** el workflow ya strippea `docs/`/`.github/`/`.claude/`/`README`. Si agregás carpetas nuevas con material interno, sumalas al `--exclude` del workflow.
- **Deploy key de Hostinger = read-only.** El push a `build` lo hace la Action, no Hostinger.

## Rollback

- **Rápido:** revertí el commit en `main` (`git revert`) → el GHA redeploya el estado anterior.
- **Referencia previa al lanzamiento v23:** `741c7692c9ea6b2aa12e455b357b93c5ea5ef928`. Revertir el commit de lanzamiento restaura también los workflows anteriores; no cambiar el DNS ni la rama de Hostinger.
- **Manual:** Hostinger File Manager → restaurar backup de `public_html`.
- El DNS nunca cambia (crenex.io ya apunta a Hostinger) → el rollback es de contenido, inmediato.

## Setup inicial (referencia — ya hecho)

1. Deploy key `hostinger` (read-only) en el repo (Settings → Deploy keys).
2. hPanel → crenex.io → Git: `git@github.com:bookacorner-dev/crenex-website-preview.git`, branch `build`, dir `public_html`, auto-deploy ON.
3. GitHub Pages → None.

## Pendientes conocidos

- Email `formsubmit.co/gaston@crenex.io` expuesto en `demo.html` → migrar a endpoint hasheado de FormSubmit (P3).

---

## Instrucciones para ChatGPT / otro LLM (copiar-pegar como contexto)

> Sos un asistente de DevOps ayudando a mantener **crenex.io**, un sitio web **estático** (HTML/CSS/JS y seis vídeos originales ensamblados desde `docs/video-source/`) en el repo `bookacorner-dev/crenex-website-preview`. Ejecutar `python3 docs/assemble_media.py` antes de validar o servir un checkout nuevo.
> **Deploy:** cada push/merge a `main` dispara una GitHub Action (`.github/workflows/deploy-build.yml`) que espeja el sitio (sin `docs/`, `.github/`, `.claude/`, `README.md`) a la branch **`build`**. Hostinger tiene un Git deploy conectado a `build` que publica a `public_html` por webhook. GitHub Pages está apagado.
> **Para publicar un cambio:** branch desde main → editar HTML/assets → si cambian páginas, actualizar `sitemap.xml`/`robots.txt` a mano → PR → merge a main. El deploy es automático (~1-2 min).
> **Reglas:** el `.htaccess` NO debe tener rewrite SPA (es multi-página); en producción las páginas van con `index,follow` (nunca `noindex`); nunca poner material interno en el `build` (docs va strippeado); la deploy key de Hostinger es read-only.
> **Rollback:** `git revert` en main → redeploy automático. **Verificar** siempre en `https://crenex.io` con `curl -sI` (headers) y navegando las páginas.
