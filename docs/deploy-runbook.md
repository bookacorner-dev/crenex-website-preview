# Deploy runbook — crenex.io (sitio estático en Hostinger)

## Arquitectura y estado observado

`main → validación → bundle → build → Hostinger → public_html → verificación HTTP`

- **Repositorio:** `bookacorner-dev/crenex-website-preview`, HTML/CSS/JS estático. Antes de validar se reconstruyen los seis MP4 originales con `python3 docs/assemble_media.py`; ver `docs/media-source.md`.
- **main** contiene las fuentes y la documentación. La Action `deploy-build.yml` valida y publica el bundle a **build**, excluyendo `docs/`, `.github/`, `.claude/`, `.openai/`, `node_modules/`, `__pycache__/`, `.gitignore` y `README.md`.
- **Hostinger:** conexión Git existente a `build`, raíz `public_html`, deploy key read-only y URL de webhook de la integración legacy. GitHub Pages está apagado.
- **Histórico del 3 de diciembre de 2026:** los builds de PR 21 y PR 22 necesitaron Deploy manual desde la conexión existente. Después se comprobó que faltaba el webhook del repositorio; la integración Git de Hostinger seguía intacta.
- **Automatización reparada y verificada el 3 de diciembre de 2026:** se configuró el webhook activo para eventos `push`, con `application/json` y verificación SSL habilitada.

La entrega de `refs/heads/build` del **3 de diciembre a las 13:55:57 de Madrid** recibió HTTP 200 en 0,11 s; su `after` fue `f3bad3ddc6a5baf43b4364ae420d21c090ae3be8`. La referencia Git local `refs/heads/build` de `public_html` avanzó a ese mismo commit, sin Deploy manual durante la prueba. La guardia verificó 141/141 recursos.

El árbol publicado era idéntico al anterior: los hashes HTTP por sí solos no demuestran una nueva ejecución; el cierre se apoya además en la entrega y en la referencia local del servidor. La lista de actividad de hPanel no mostró una entrada nueva y no se utilizó como prueba. Evidencia interna: `block3_webhook_closure_20261203.json`.

## Publicar un cambio autorizado

1. Crear una rama desde main y revisar el cambio. Si se agregan, quitan o renombran páginas, actualizar `sitemap.xml` y, si corresponde, `robots.txt`.
2. Ejecutar los controles previos:

   ```bash
   python3 docs/assemble_media.py
   python3 docs/check_seo.py
   python3 docs/check_release.py
   python3 -m unittest discover -s docs -p 'test_release_markup.py'
   python3 -m unittest discover -s docs -p 'test_deploy_guard.py'
   node --test docs/check_demo_measurement.cjs
   node --test docs/check_strips_runtime.cjs
   ```

   La Action también comprueba la sintaxis de todos los JS. Revisar la presentación en escritorio y móvil cuando el cambio pueda afectar al diseño.
3. PR con controles correctos → merge a main. El workflow sólo publica desde `refs/heads/main`, incluido `workflow_dispatch`; un dispatch desde otra rama se omite. Un job preflight de lectura comprueba la vigencia antes de habilitar el job de publicación y su grupo de concurrencia. Así una solicitud ya antigua se descarta antes de poder cancelar un despliegue actual. Justo antes de escribir build se comprueba de nuevo que main siga siendo el commit de esta ejecución; una reejecución antigua no publica.
4. Justo antes de publicar, la Action vuelve a leer main. Si la ejecución ha quedado antigua (incluido un rerun), omite el publicador y la comprobación pública con estado `superseded`; guarda `prepublish.json`. Si no puede leer main, no publica. Cuando la referencia sigue vigente, publica el bundle validado a build. Ese paso demuestra **build publicado**, no activación en Hostinger.
5. La guardia posterior compara el dominio con el bundle. `verified` demuestra **archivos de producción verificados** dentro del alcance indicado abajo.
6. Una vez observada la versión esperada, ejecutar una vez el gate completo de routing:

   ```bash
   python3 docs/check_seo.py --base-url https://crenex.io
   ```

No introducir cambios triviales ni usar un dispatch para probar el pipeline. Tanto el push/merge a main como el dispatch sobre main pueden iniciar una publicación. Un HTTP 2xx o ping del webhook sólo acredita recepción, no instalación del bundle.

## Guardia de producción

`docs/check_production_deploy.py` se ejecuta después de publicar build. Sólo hace GET; no publica, no envía formularios y no reintenta un despliegue.

- Construye un manifiesto del bundle: hash exacto de HTML, CSS, JS, XML, TXT, JSON, VTT y webmanifest, más otros recursos de hasta 256 KiB. Usa las versiones de query referenciadas por el HTML.
- Los seis MP4 se comprueban con `Range: bytes=0-31`: exige HTTP 206, `video/mp4`, tamaño total y prefijo esperado. Esto **no es un hash HTTP del vídeo completo**. No descarga los demás recursos grandes; el informe enumera los excluidos.
- Comprueba acceso denegado (403 o 404) a rutas internas y 404/noindex sin canonical para las cuatro rutas históricas retiradas.
- Hace una pasada completa, consulta después sólo los recursos pendientes y exige otra pasada completa antes de cerrar cuando ha habido discrepancias. Máximo cuatro solicitudes simultáneas; 240 segundos de espera, con peticiones de hasta 10 segundos y consultas breves de referencia. El paso de Actions tiene además un límite total de cinco minutos. No ejecuta el gate completo de redirecciones dentro del polling.
- Consulta el SHA actual de main antes y después de cada pasada. Si difiere del SHA de la ejecución, devuelve `superseded` y exit 0; no declara verificado ese lanzamiento. Un fallo al leer main impide declarar éxito.
- Registra el SHA fuente, el SHA de build observado tras el publicador (o el error de esa lectura), el hash del manifiesto, los intentos y los últimos resultados. Incluye número de recursos y bytes previstos por pasada completa.
- Guarda el control previo en `RUNNER_TEMP/production-verification/prepublish.json` y la evidencia posterior en `RUNNER_TEMP/production-verification/report.json`. El artefacto `production-verification-<run_id>-<attempt>` se conserva 30 días en Actions y el resumen del job distingue el resultado. La evidencia nunca se añade al bundle.

| Resultado | Significado y siguiente paso |
| --- | --- |
| `verified` | Los recursos cubiertos coinciden con el bundle mientras main sigue siendo el esperado. Ejecutar el gate HTTP de routing una vez para el cierre. |
| `timed_out` | No se obtuvo una pasada completa coincidente dentro del plazo. Revisar discrepancias y ejecución de Hostinger. El build ya puede estar publicado. |
| `superseded` | Main avanzó; la ejecución nueva debe verificar su versión. No presentar este estado como fallo de propagación ni éxito de producción. |
| `verification_error` | No se pudo construir o completar la verificación, por ejemplo por fallo de acceso de lectura a main. Revisar el error sin atribuirlo automáticamente a Hostinger. |

Si sólo cambian docs o workflows, el bundle puede ser idéntico al ya servido: `verified` no prueba que el webhook haya disparado una ejecución. Para demostrar la automatización hacen falta la entrega del evento a build y su ejecución en Hostinger.

La acción de publicación está fijada al commit `ac113f6bfe8896e85a373534242c949a7ea74c98`, usado con éxito el 3 de diciembre. Los logs advertían Node.js 20 obsoleto y ejecución forzada en Node.js 24. Revisar compatibilidad al actualizarla; esa advertencia no fue un fallo de publicación a build.

## Cuando build está publicado y el dominio sigue antiguo

1. Comprobar la conexión existente en hPanel → crenex.io → Git: repositorio, rama build, raíz y última salida. No recrear el repositorio ni cambiar la clave por hipótesis.
2. Para la integración legacy, contrastar privadamente la URL del webhook y su estado/suscripción a push. Revisar una entrega cuyo `ref` sea `refs/heads/build` y cuyo `after` sea el build vigente. No guardar URLs de webhook, tokens ni payloads completos en el informe.
3. Distinguir entrega inexistente, fallida o aceptada sin ejecución. Revisar el error concreto. La documentación de GITHUB_TOKEN sobre nuevos workflows de Actions no basta para atribuirle un fallo de webhook externo.
4. Si el lanzamiento está autorizado, usar **Deploy** en la conexión existente como fallback y comprobar los archivos y el gate HTTP. Esto publica el bundle disponible; no repara ni demuestra el disparador automático.
5. Guardar la evidencia posterior junto al recibo del lanzamiento. El fallo previo de la guardia queda como evidencia de ese intento; no hace falta volver a publicar sólo para convertirlo en verde.

Para una comprobación posterior de un bundle ya preparado, sin publicación:

```bash
python3 docs/check_production_deploy.py \
  --bundle "$BUNDLE_DIR" \
  --source-sha "$EXPECTED_SOURCE_SHA" \
  --repository bookacorner-dev/crenex-website-preview \
  --report "$RUNNER_TEMP/production-verification/report.json"
```

Las variables deben identificar el bundle y commit revisados, y un directorio de evidencia fuera del bundle. La lectura del repositorio usa `GH_TOKEN` o `GITHUB_TOKEN` si ya está disponible; no se imprime ni se envía al dominio público. Una credencial no es necesaria para un repositorio público, pero el límite de lectura anónima puede impedir la verificación.

## Reglas de conservación

- `.htaccess` sin rewrite SPA: se conservan las 50 redirecciones finitas revisadas, las páginas canónicas y los 404 reales. El recurso histórico de publicidad enlazado por MRI apunta a la página pública de Industrias; ver `docs/seo-routing.md`.
- Producción mantiene `index,follow`; los errores permanecen `noindex`, sin canonical hacia Home.
- No se publica material interno. El workflow lo excluye y el manifiesto rechaza las raíces internas conocidas si aparecen en el bundle.
- Los seis vídeos se ensamblan y validan antes de publicar; se conservan fuentes, subtítulos y controles.
- La deploy key de Hostinger es read-only. No se cambian DNS, rama ni ruta de instalación como medida de diagnóstico.
- El formulario y la medición se conservan mediante sus controles de comportamiento y el baseline revisado. No se envían formularios comerciales para verificar un deploy.

## Rollback

Un revert autorizado en main prepara y publica el bundle anterior a build. Su activación en Hostinger también necesita verificación; usar el fallback manual si corresponde. No se promete activación inmediata.

La referencia previa al lanzamiento v23 es `741c7692c9ea6b2aa12e455b357b93c5ea5ef928`. Revertir el lanzamiento también restaura workflows anteriores: revisar ese efecto. La restauración de un backup de public_html es otra operación de publicación y requiere verificar sus archivos. El DNS no cambia.

## Referencias

- [Hostinger: integración legacy y webhook](https://www.hostinger.com/es/support/1583302-como-implementar-un-repositorio-git-en-hostinger/)
- [GitHub: diagnóstico de webhooks](https://docs.github.com/en/webhooks/testing-and-troubleshooting-webhooks/troubleshooting-webhooks)
- [GitHub: alcance de GITHUB_TOKEN](https://docs.github.com/en/actions/concepts/security/github_token)
- `docs/media-source.md`, `docs/seo-routing.md` y `docs/analytics.md`.

## Recepción de demos en la web pública

El formulario de `demo.html` envía las solicitudes a `/api/demo-request.php`. El alojamiento guarda cada solicitud antes de mostrar la confirmación y envía el aviso a `gaston@crenex.io`. La guardia de despliegue comprueba que PHP se ejecuta y que la ruta responde 405 a GET. Para validar la entrega del correo hace falta una solicitud de prueba identificada y su recepción en el buzón.

Los registros están en `../crenex-private-demo/requests/`, fuera de `public_html`. En el Administrador de archivos de Hostinger, abre el directorio del dominio, al mismo nivel que `public_html`, y localiza el archivo por la referencia del aviso. Solo el propietario del alojamiento y quienes ya tengan acceso autorizado pueden consultarlos. La copia privada también está sujeta al plazo de conservación de las solicitudes de demo. Al atender una solicitud de supresión o una revisión de conservación, localiza la referencia y gestiona la copia privada y el correo según la política aplicable.

Desde el directorio público del sitio, `php api/demo-request.php list` muestra las referencias y el estado del aviso sin imprimir los campos de contacto. `php api/demo-request.php pending` limita la lista a los avisos pendientes de revisión. El estado `accepted_by_mail_transport` acredita que el servicio de correo local aceptó el aviso. Para verificar entrega, busca el asunto y la referencia en el buzón de ventas. Si un aviso figura como `sending`, contrasta el registro de correo antes de intervenir. Para un aviso pendiente o fallido se puede ejecutar `php api/demo-request.php retry REFERENCIA`. Los reintentos conservan la solicitud original.
