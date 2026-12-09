# Revisión de las correcciones subidas para H08

Registro histórico previo a la integración del PR #30. El estado posterior se documenta en [la revisión integrada](2026-12-09-h08-h10-integracion.md); este archivo conserva los hallazgos del momento de su revisión.

Fecha: 2026-12-09 (America/Guayaquil).

## Revisión y estado remoto

- `dev` permanece en `7a3732702ba968bd55b34144334272865dd4d82d`, con H09 local integrado.
- La rama `feat/h08-accesibilidad-rendimiento` está en `95d5e8d22746858f1cd27cbd9e89561e34eb9b32`.
- Commits exclusivos de esa rama respecto a `dev`: `7ca3096` (correcciones de revisión H10) y `95d5e8d` (H08).
- El [PR #28](https://github.com/romcode15/ecohack-vigia/pull/28) está **cerrado sin merge**, con último head registrado `7ca3096`. El commit posterior `95d5e8d` está subido a la rama, pero no integrado en `dev` ni en un PR abierto durante esta revisión.
- El [issue #21](https://github.com/romcode15/ecohack-vigia/issues/21) figura cerrado, sin comentarios que acrediten la aceptación física pendiente.

Se revisó la rama en un checkout aislado bajo `tmp/h08-review-95d5e8d`, con las dependencias existentes enlazadas. No se modificaron `dev`, H09 ni su base local, ni se publicaron comentarios/cambios en GitHub.

## Hallazgos que bloquean la integración

### P1 · La pantalla de reportes no compila

`apps/mobile/src/features/reports/ReportScreen.tsx:1–19` sustituye los imports reales por archivos y componentes que no existen en esta rama:

- `../../api/reports.ts`, `../../domain/report.ts`, `../../domain/reporting-territory.ts` y su JSON.
- `ReportSubmitAction`, `StatusBanner` y `StatusMessageBlock`, ausentes de `components/ui.tsx`.
- El cuerpo sigue utilizando `useRef`, `loadReports`, `sendReport`, `ReportCategory`, `FlatList`, `TextInput`, `ScreenHeader`, `announceImportant` y otros símbolos que dejaron de importarse.

El comando oficial `npm.cmd run mobile:typecheck`, incluida la generación previa de recursos, termina con errores TS2307, TS2305, TS2304 y errores derivados. Los 57 tests de dominio que sí pasan no compilan esta pantalla y no permiten aprobarla.

Acción: conservar los imports/contratos reales del `dev` actual, no incorporar módulos de otra estructura de proyecto y preservar la clave/fecha de reintento introducidas por H09. No resolverlo creando componentes vacíos para ocultar errores.

### P1 · El módulo del ciclo falla al importarse

`apps/api/src/vigia_api/refresh.py:45` declara `_pg_refresh(..., builder=produce)` antes de que `produce` exista (`:70`). Los argumentos predeterminados se evalúan al definir la función.

Reproducción con el intérprete del proyecto y `PYTHONPATH` apuntando al checkout aislado:

```text
import vigia_api.refresh
NameError: name 'produce' is not defined
```

Esto impide cargar el módulo, incluso sin conexión PostgreSQL. Bloquea el worker y afecta los caminos que importan `refresh`, incluido el CLI de actualización y la colección de pruebas del ciclo.

Además, este cambio introduce otra implementación PostgreSQL (`pg_store.py`, `schema.sql`, tablas no calificadas `refresh_cycles`/`refresh_failures`) paralela a la de H09. `open_storage()` no selecciona ese `PgStore`; las migraciones H09 crean tablas bajo `vigia`, no esas tablas. No corresponde introducir esa arquitectura dentro de una corrección H08.

Acción: retirar los cambios de backend ajenos a H08 y conservar `PostgresStore`, `publication.py`, migraciones y worker de H09 local. Mover solo la definición de la función no resolvería la divergencia de esquemas.

### P1 · Dependencias y lockfile no coinciden

`apps/api/pyproject.toml:16` añade el grupo `pg`, duplicando la dependencia que ya existe en `postgres`, sin actualizar `apps/api/uv.lock`.

Comprobación en línea sin instalar paquetes ni modificar el lockfile:

```text
uv lock --check
The lockfile at `uv.lock` needs to be updated, but `--check` was provided.
Dependency group `pg` was added to `vigia-api==0.1.0`
```

Los lanzadores del proyecto usan `--locked`; esta rama no conserva su preparación reproducible. El primer intento offline no pudo resolver la caché, por lo que se repitió la comprobación en línea y se confirmó el problema real del lockfile.

Acción: quitar el grupo duplicado y conservar `postgres` de H09. Si hubiera una dependencia nueva necesaria, actualizar su lockfile deliberadamente y repetir comprobaciones.

### P2 · Los textos siguen dañados

`ReportScreen.tsx:32–40` cambia caracteres U+FFFD por signos `?`, dejando `DEMOSTRACI?N`, `c?digo` y `Atenci?n/coordinaci?n`, también dentro de la etiqueta accesible. No es una corrección de las cadenas originales.

Acción: reescribir esas cadenas como UTF-8 válido y comprobar los textos visibles y accesibles.

## Cambios que sí corrigen hallazgos anteriores

- `map-document.ts:107–124`: `refreshFeatures()` reemplaza `layer.feature` antes de aplicar estilos cuando los IDs no cambian. Se reprodujo el cambio de completa a parcial evaluando el JavaScript real del documento con Leaflet simulado: calidad `partial`, opacidad `0.35`, trazos `6 4` y etiqueta actualizada. El defecto anterior de cobertura queda corregido en esta rama.
- `docs/validation/protocol-v1.0.md` y el registro H10 pasan de H3 r10 a r8, coherente con las 78 celdas del piloto.

La actualización de tooltip usa ahora una cadena en `setContent`; conviene conservar el patrón previo de nodo con `textContent` al preparar la corrección final para que una etiqueta se trate como texto.

## Integración y aceptación

La integración virtual `git merge-tree --write-tree dev origin/review-h08` detectó **conflicto de contenido en `ReportScreen.tsx`** con H09. No se realizó un merge real ni se dejaron archivos en conflicto. Resolverlo copiando toda la versión vieja de la rama perdería la protección de reintentos de H09; debe conservarse el formulario actual y aplicar solo las correcciones necesarias.

La matriz `H08-accesibilidad-rendimiento.md` no cambió y sigue declarando pendientes TalkBack, VoiceOver, texto ampliado y rendimiento en dispositivos. No se añadió evidencia física ni una regresión para el cambio de cobertura del mapa. Las pruebas H07 confirmadas anteriormente no acreditan estos puntos nuevos.

## Comprobaciones de esta revisión

| Comprobación | Resultado |
| --- | --- |
| Tests de dominio/front de esta rama | 57 aprobados; no incluyen compilación de ReportScreen |
| Comando oficial `mobile:typecheck` | Falla, incluso tras generar los recursos |
| Importar `vigia_api.refresh` | Falla con `NameError` |
| `uv lock --check` | Falla por el grupo `pg` no recogido en el lockfile |
| Reproducción completa → parcial del mapa | Corregida en la rama, prueba de lógica JavaScript sin teléfono |
| Integración virtual con `dev` | Conflicto en ReportScreen |
| Recorridos físicos / exportaciones | No ejecutados en esta revisión; la compilación ya está bloqueada |

## Recomendación

No integrar ni dar por aceptado H08 en este estado. Preparar una corrección desde el `dev` actual que conserve H09, incorpore el cambio del mapa y la resolución documental, corrija UTF-8 y añada la regresión pertinente. Excluir los cambios de backend duplicados, comprobar tipos/exportaciones y completar o acordar explícitamente el seguimiento de la aceptación física. Después, abrir un PR nuevo hacia `dev`, porque #28 está cerrado.
