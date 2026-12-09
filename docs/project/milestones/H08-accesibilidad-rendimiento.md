# H08 · Accesibilidad y rendimiento en Android e iOS

- **Fecha inicial:** 8 de diciembre de 2026. Correcciones integradas: 9 de diciembre de 2026.
- **Responsable previsto:** Henry (`@HenryPaul11`).
- **Rama inicial:** `feat/h08-accesibilidad-rendimiento`. Corrección sobre H09 local: `fix/h08-h10-local-acceptance`, base `7a37327`.
- **Base y destino del PR:** `dev`.
- **Estado:** corrección técnica preparada; **pendiente de confirmación física del equipo antes del cierre**. El líder eligió incluir TalkBack, VoiceOver, texto ampliado y recorridos físicos ahora; no se aplazan automáticamente a H11.

## Correcciones sobre el dev con H09

- Se conserva el formulario real y su clave/fecha de reintento. Se reescriben los textos dañados en UTF-8, sin importar componentes inexistentes de otra estructura.
- El mapa actualiza la feature, cobertura parcial, estilo y etiqueta aunque los IDs no cambien. La etiqueta sigue siendo un nodo con `textContent`, no HTML recibido del servidor.
- Ambos mapas reenvían su geometría después de una nueva señal de documento listo, incluyendo recarga o cambio de movimiento reducido. La selección ordinaria sigue enviando payloads incrementales.
- Cinco regresiones nuevas ejecutan la lógica del documento y los adaptadores nativos/web reales con hooks y puentes controlados. No certifican GPU, lector ni layout físico.
- Se conserva íntegro el backend H09 y su lockfile. El `pg_store.py`, esquema alternativo e imports rotos de la rama anterior no se incorporan.
- [Guion y registro físico](../../team/H08_H10_PHYSICAL.md). La línea base física anterior no está disponible; no se inventan tiempos antes/después. Los resultados Node de abajo conservan su alcance sintético.

Lo siguiente conserva el registro inicial, con su matriz física pendiente; la evidencia técnica nueva se registra en la revisión integrada H08/H10.

---

## 1. Preparación, dispositivos y alcance de la evidencia

### Commit evaluado y entorno

- Commit base evaluado: `61eec24` (`Merge pull request #20 from romcode15/docs/h07-cierre-h08-traspaso`).
- Entorno de ejecución de esta entrega: Windows (`Node.js v22.19.0`, `npm 10.9.3`), Expo SDK `~58.1.1`, React Native `0.88.1`, React `19.3.0`, `react-native-webview 14.0.1`, Leaflet `1.9.4`.
- Se conservan sin cambios las versiones de Expo, React Native, el contrato territorial (`risk-cells-v0.1.md`, `report-zones.geojson`) y la separación entre prevención (Damas), reportes provinciales y modo demostración.

### Inventario de dispositivos físicos

| Plataforma | Modelo / sistema | Expo Go / build | SDK / red | Estado |
| --- | --- | --- | --- | --- |
| Android | *Pendiente de registro físico* (`adb devices` sin dispositivos conectados en este equipo) | *Pendiente* | SDK 58 · Wi-Fi LAN | **Pendiente** (sin marcar aprobado) |
| iOS (iPhone) | *Pendiente de registro físico* (entorno Windows sin simulador iOS) | *Pendiente* | SDK 58 · Wi-Fi LAN | **Pendiente** (sin marcar aprobado) |

> [!IMPORTANT]
> La ausencia de teléfonos conectados en este entorno impide certificar interacción táctil física, lectura real de TalkBack/VoiceOver o rendimiento en GPU móvil. Las mediciones de rendimiento presentadas en la sección 4 corresponden a pruebas reproducibles en Node.js (`scripts/benchmark-h08.mjs`) sobre datos sintéticos y artefactos de producción; deben complementarse con el recorrido físico en Android e iPhone antes de aprobar el cierre del PR.

---

## 2. Matriz de accesibilidad y correcciones por componente y pantalla

### Hallazgos transversales corregidos (`ui.tsx`, `theme/`, `app/(tabs)/_layout.tsx`, `domain/risk.ts`)

| Área | Problema observado | Reproducción | Impacto | Corrección aplicada | Estado |
| --- | --- | --- | --- | --- | --- |
| Contraste de badges e índice (`CellCard`, `Favorites`, `Alerts`) | `levelColors` (`moderate #D6A229`, `high #C95445`, `unknown #8A9690`, `low #2C805B` sobre fondo +20%) daban entre **2.10:1** y **4.11:1**; placeholders sin `placeholderTextColor` dependían del gris por defecto del SO. | Calcular luminancia relativa WCAG 2.2 sobre `Tag` y texto de índice (`36 px` amarillo `#D6A229` sobre blanco = `2.32:1`). | Dificulta lectura de nivel e índice, especialmente en `Intermedio` y `Sin estimación`. | Se mantienen `levelColors` para polígonos/puntos del mapa y se agregan `levelTextColors` + `levelTagBackgrounds` (`>= 5.49:1` en los 4 niveles), `colors.errorBg` (`5.75:1`) y `placeholderTextColor={colors.muted}` (`6.56:1`). | **Cumple** (cálculo automático en `tests/h08-accessibility-perf.test.mjs`; revisión visual en dispositivo **pendiente**) |
| Superficies táctiles (`Button`, `Segmented`, `TextInput`, `Switch`, tabs) | `Button` e `input` tenían `minHeight: 46` (< 48); `Segmented` usaba `paddingVertical: 11` (~38 unidades); `Switch` carecía de `hitSlop` y generaba doble lectura junto a `<Body>`. | Revisar estilos en `src/components/ui.tsx` y `app/(tabs)/_layout.tsx`. | Objetivos menores a 48 unidades lógicas dificultan toque y uso con una mano. | `Button`, `Segmented` (`segment`), `TextInput` y `SwitchRow` ajustados a `minHeight: 48` + `hitSlop`; `SwitchRow` oculta el texto duplicado (`importantForAccessibility="no"`, `accessibilityElementsHidden`) dejando un único control `switch`; pestañas con `minHeight: 48` e iconos Unicode ocultos al lector. | **Cumple** en código (comprobación táctil física **pendiente**) |
| Encabezados y orden de lectura | `Screen` (`title`) y `SectionTitle` no tenían `accessibilityRole="header"`; `Segmented` de amenaza, horizonte y reloj carecían de `label`. | Inspeccionar `ui.tsx`, `MapScreen.tsx`, `FavoritesScreen.tsx`. | Impide navegar por encabezados en TalkBack/VoiceOver y omite contexto de radio-grupos. | Agregado `accessibilityRole="header"` en `ScreenHeader` y `SectionTitle`, y `label` explícito en todos los `Segmented`. | **Cumple** en código (comprobación con TalkBack/VoiceOver **pendiente**) |
| Texto ampliado (`200%+`) y teclado | `brandBar`, `between` y `segmented` sin `flexWrap: 'wrap'`; `tagText`/`eyebrow`/`label` en `9-10 px`; formularios sin `KeyboardAvoidingView`. | Escalar texto en pantalla estrecha y abrir teclado en `Reportar` o `Favoritas`. | Recortes horizontales en encabezados/selectores y teclado cubriendo campos en iOS. | `flexWrap: 'wrap'` en `brandBar`, `between` y `segmented` (`minWidth: 96`), tipografía mínima elevada (`11-14 px`) con `allowFontScaling` activo y `KeyboardAvoidingView` en `ScreenFrame`. | **Cumple** en código (comprobación física a 200% y máximo **pendiente**) |
| Anuncios y movimiento reducido | Sin `announceImportant` para acciones del usuario ni consulta de `AccessibilityInfo.isReduceMotionEnabled()`. | Enviar reporte, cambiar filtros o consultar con lector de pantalla. | Falta confirmación hablada de acciones críticas; riesgo de animaciones no deseadas. | Añadidos `announceImportant` (solo tras acciones explícitas del usuario, nunca en ticks de 30 s ni sondeos de 60 s) y `useReducedMotion()` para desactivar animaciones de Leaflet (`zoomAnimation`, `fadeAnimation`). | **Cumple** en código (verificación con lector **pendiente**) |

### Medición de contraste WCAG 2.2 (pares principales)

| Par evaluado (primer plano / fondo) | Antes | Después | Referencia |
| --- | --- | --- | --- |
| `Bajo` en etiqueta (`Tag`) | `#2C805B` / `#E5EFEB` (`4.11:1`) | `#1F5E42` / `#E4F2EC` (`6.65:1`) | >= 4.5:1 |
| `Intermedio` en etiqueta e índice | `#D6A229` / `#FAF3E4` (`2.10:1`) y `#FFFFFF` (`2.32:1`) | `#7A5C1E` / `#FBF0D6` (`5.49:1`) y `#FFFFFF` (`6.22:1`) | >= 4.5:1 |
| `Alto` en etiqueta (`Tag`) | `#C95445` / `#F8EAE8` (`3.71:1`) | `#9A3227` / `#FCEAE8` (`6.32:1`) | >= 4.5:1 |
| `Sin estimación` (gris) en etiqueta | `#8A9690` / `#F0F2F1` (`2.73:1`) | `#4A5E55` / `#E8F0E4` (`5.96:1`) | >= 4.5:1 |
| Error (`FieldError` / `OTRA SELECCIÓN`) | `#9A4137` / `#FFFFFF` (`6.59:1`) | `#9A4137` / `#FBECEB` (`5.75:1`) | >= 4.5:1 |
| Categorías de reporte (`Tag` en `soft`) | `#246BA0`, `#7954A1`, `#886039` / `#E8F0E4` | `4.89:1`, `5.01:1`, `4.77:1` (conservado) | >= 4.5:1 |
| Placeholder en campos (`TextInput`) | Gris por defecto del sistema | `#4A5E55` / `#F7F9F5` (`6.56:1`) | >= 4.5:1 |
| Botón deshabilitado (`opacity: 0.45`) | Inactivo (`#183D32` con opacidad 0.45) | Inactivo (exención de componentes deshabilitados; pendiente confirmar legibilidad visual) | Exención UI inactiva |

### Matriz de las cinco pestañas (Android e iOS)

| Pestaña | Lector (TalkBack / VoiceOver) | Texto ampliado (200% / máx.) | Foco y teclado | Zonas táctiles (>= 48) | Contraste y no solo color | Estados (carga, vacío, error, gris, vencimiento) |
| --- | --- | --- | --- | --- | --- | --- |
| **Mapa** (`MapScreen.tsx`) | **Pendiente físico** (implementado selector nativo de 78 zonas, botones Anterior/Siguiente, toggle «Ocultar mapa interactivo» y `announceImportant`) | **Pendiente físico** (implementado `flexWrap` en barra superior, selectores y leyenda) | **Pendiente físico** (WebView con escapatoria mediante botón «Ocultar mapa interactivo»; input de búsqueda en lista accesible) | **Cumple en código / pendiente físico** (botones/segmentos `>= 48`; zoom Leaflet `44 px` CSS) | **Cumple cálculo** (etiquetas textuales en niveles, gris, vencimiento y parcial; pares `>= 5.49:1`) | **Cumple en código / pendiente físico** (carga, error de red, respaldo demo, fallo de teselas OSM sin perder zonas, gris y vencimiento) |
| **Avisos** (`AlertsScreen.tsx`) | **Pendiente físico** (encabezados, `accessibilityLiveRegion="polite"`, `announceImportant` solo en actualización manual) | **Pendiente físico** (`ScrollView` flexible y tags con `flexShrink: 1`) | **Pendiente físico** (sin campos de texto; botón reintentar/actualizar accesible) | **Cumple en código / pendiente físico** (`Button minHeight: 48`) | **Cumple cálculo** (`levelTextColors`, `FieldError` y texto explícito `EMISIÓN DE AVISOS NO HABILITADA`) | **Cumple en código / pendiente físico** (sin servidor, carga, error de red y lista vacía diferenciada de ausencia de peligro) |
| **Reportar** (`ReportScreen.tsx`) | **Pendiente físico** (selector accesible de 732 zonas con búsqueda y filtro «Con reportes», toggle «Ocultar mapa», etiqueta + código H3 explicado en cada tarjeta, `announceImportant` en envío/error/zona) | **Pendiente físico** (`FlatList` vertical único sin `ScrollView` anidado; `flexWrap` en filtros y categorías) | **Pendiente físico** (`KeyboardAvoidingView`, `<Label>` explícito sobre Latitud/Longitud y descripción, aviso de requisitos faltantes antes de Enviar) | **Cumple en código / pendiente físico** (botones, filtros, ítems de zona `>= 48`; zoom Leaflet `44 px` CSS) | **Cumple cálculo** (categorías `>= 4.77:1` con texto además de color; leyenda explícita de recepción sin revisar) | **Cumple en código / pendiente físico** (sin servidor, carga, vacío, error de ubicación/envío, fallo de teselas OSM y confirmación con `report_id`) |
| **Consultar** (`AssistantScreen.tsx`) | **Pendiente físico** (`CellCard` compacto, botones con `hint`, tarjeta más reciente con `accessibilityLiveRegion="polite"` y `announceImportant`) | **Pendiente físico** (`ScrollView` y tarjetas con `flexWrap`) | **Pendiente físico** (sin inputs; botón «Ir al Mapa» cuando no hay selección) | **Cumple en código / pendiente físico** (`Button minHeight: 48`) | **Cumple cálculo** (`levelTextColors` + `errorBg` `5.75:1` en `OTRA SELECCIÓN · RESPUESTA ANTERIOR`) | **Cumple en código / pendiente físico** (carga, sin selección, error, respuesta guardada vs selección anterior) |
| **Favoritas** (`FavoritesScreen.tsx`) | **Pendiente físico** (`Segmented` con `label`, `Button` unificado para eliminar, `announceImportant` al guardar/eliminar/aplicar URL) | **Pendiente físico** (`flexWrap` en botones y resumen de cobertura parcial) | **Pendiente físico** (`KeyboardAvoidingView`, validación en línea de URL con `FieldError`) | **Cumple en código / pendiente físico** (`Button minHeight: 48`, `TextInput minHeight: 48`) | **Cumple cálculo** (`levelTextColors` `>= 5.49:1`, `danger` `#9A4137` sobre `soft` `5.66:1`) | **Cumple en código / pendiente físico** (vacío, sin datos en carga actual, error de URL, error de almacenamiento, reloj fijo vs actual) |

---

## 3. Mapas y alternativa accesible

- **Escape de WebView / iframe:** Tanto `MapScreen` como `ReportScreen` incluyen un botón **«Ocultar mapa interactivo» / «Mostrar mapa interactivo»** que desmonta el visor WebView/iframe para que el lector de pantalla nunca quede atrapado en el árbol interno de Leaflet y conserve acceso directo a todos los controles nativos.
- **Alternativa nativa equivalente en Mapa preventivo (`MapScreen.tsx`):**
  - Botones **«Zona anterior»** y **«Siguiente zona»** para recorrer las 78 celdas con lectura inmediata del resumen.
  - Botón **«Elegir zona en lista (78)»** con buscador por nombre/H3 y filtro por nivel (`Todos`, `Alto`, `Intermedio`, `Bajo`, `Gris`), ordenando por prioridad (`Alto` -> `Intermedio` -> `Bajo` -> `Gris`) y llamando al mismo `app.selectCell(id)` que el mapa.
- **Alternativa nativa equivalente en Mapa provincial de reportes (`ReportScreen.tsx`):**
  - Botón **«Elegir zona en lista accesible»** sobre las 732 zonas provinciales con buscador, filtro **«Solo zonas con reportes cargados»** (máximo 25 resultados visibles por filtro para evitar saturar el árbol), botón **«Usar zona del mapa preventivo»** y entrada opcional por coordenadas con etiquetas visibles y validación inmediata.
  - Cada tarjeta de reporte resuelve el nombre legible de la zona mediante un índice `Map<string, ReportZone>` (`zoneById`) en `O(1)` y explica el código H3 (`Zona ... · Sin revisar (código H3 ...)`).
- **Fallo de teselas OpenStreetMap y preservación de encuadre:**
  - `map-document.ts` y `report-map-document.ts` escuchan `tileerror`/`tileload` en `L.tileLayer` y notifican al componente nativo (`vigia:tiles`), mostrando un aviso no bloqueante sin ocultar polígonos, marcadores ni fichas.
  - Los cambios de datos o sondeos de una misma cobertura en `RiskMap` y `ReportMap` actualizan estilos/marcadores sin ejecutar `fitBounds`, manteniendo la posición y el zoom explorados por el usuario; solo un cambio explícito de selección desde la lista o `Favoritas` centra suavemente si queda fuera de la vista.

---

## 4. Rendimiento: presupuesto, mediciones antes/después y optimizaciones

### Presupuesto acordado y alcance de medición

- **Presupuesto de referencia del proyecto (H08):** respuesta visual de selección/filtro `p95 <= 300 ms`; presentación caliente del mapa/listado con 100 reportes `<= 3 s` (excluyendo red y teselas); con 1 000 reportes, paginación, desplazamiento y actualización sin bloqueo sostenido `> 1 s` ni crecimiento de memoria sin estabilización tras 10 ciclos.
- **Condiciones medidas localmente:** Node.js `v22.19.0` en Windows (`node --expose-gc scripts/benchmark-h08.mjs`), usando datos sintéticos deterministas (`data_mode: "demonstration"`) de 10, 100, 500 y 1 000 reportes distribuidos en múltiples zonas y 3 categorías, más la capa de 78 celdas del piloto Damas. Se separan:
  1. Serialización del puente hacia WebView/iframe (excluyendo red y teselas OSM).
  2. Validación (`parseReportPage`), filtrado/búsqueda de zona y renderizado React (`renderToStaticMarkup` comparando montaje completo vs ventana virtualizada de 12 tarjetas de `FlatList`).
  3. Delta de heap en 10 ciclos consecutivos tras GC.
- **Limitación explícita:** Estas cifras no miden la latencia del puente WebView nativo de Android/iOS ni el costo de compilación/depuración de Expo Go; las cifras de dispositivo real se añadirán en una fila separada al ejecutar en Android e iPhone.

### Hallazgos y cambios de rendimiento implementados

1. **`ReportMap` (`report-map-document.ts`, `ReportMap.tsx`, `ReportMap.web.tsx`):**
   - Antes: enviaba los `366 KB` de `territory` (732 polígonos) en cada selección, filtro o refresco (`369–602 KB`), reconstruía `L.geoJSON` de selección y borraba/recreaba todos los marcadores SVG en cada selección.
   - Después: `territory` se envía **una sola vez** (`vigia:report-init`); cambios de selección envían `vigia:report-update` (~`225 bytes`) sin `territory` ni `reports`, actualizando estilos en `O(1)` mediante `zoneLayersById`; actualizaciones de reportes usan DTO compacto sin descripciones y renderizador Canvas (`preferCanvas: true`) para 1 000 marcadores.
2. **`RiskMap` (`map-document.ts`, `RiskMap.tsx`, `RiskMap.web.tsx`):**
   - Antes: enviaba `67 KB` de GeoJSON completo en cada selección o tick de 30 s y destruía/recreaba las 78 capas Leaflet.
   - Después: envía `vigia:update` (~`2.1 KB`) con solo `levels` y `selectedId` cuando la colección no cambió, actualizando estilos en sitio vía `layersById`.
3. **Listado de reportes (`ReportScreen.tsx`, `domain/risk.ts`, `AppProvider.tsx`):**
   - Antes: `formatTime` instanciaba `new Intl.DateTimeFormat(...)` en cada llamada (2 000 veces por render de 1 000 reportes); `ReportScreen` montaba todas las tarjetas dentro de `ScrollView`; `AppProvider` disparaba `setNow` cada 30 s incluso cuando el reloj sintético estaba fijo en `reference`.
   - Después: `timeFormatter` cacheado a nivel de módulo; `ReportScreen` migrado a un único `FlatList` virtualizado (`initialNumToRender={12}`, `maxToRenderPerBatch={12}`, `windowSize={7}`, `removeClippedSubviews` en Android) con `ReportCardItem` memoizado y `zoneById` `Map` en `O(1)`; `AppProvider` memoiza contexto y omite ticks de 30 s cuando el reloj sintético es fijo.

### Comparación Antes / Después (Node.js `v22.19.0`, `scripts/benchmark-h08.mjs`)

| Métrica / Carga | Antes (baseline `61eec24`) | Después (`feat/h08`) | Cambio / Presupuesto |
| --- | --- | --- | --- |
| **RiskMap (78 celdas)** payload selección/tick | `67 074 B` · med `0.391 ms` · p95 `0.520 ms` | `2 137 B` · med `0.070 ms` · p95 `0.078 ms` | **-96.8 % bytes** · p95 `0.078 ms` (`<= 300 ms`) |
| **ReportMap** payload selección (`N=1 000`) | `601 835 B` · med `3.044 ms` · p95 `3.687 ms` | `225 B` · med `0.001 ms` · p95 `0.001 ms` | **-99.96 % bytes** · p95 `0.001 ms` (`<= 300 ms`) |
| **ReportMap** payload actualización (`N=100`) | `390 335 B` · med `2.269 ms` · p95 `3.645 ms` | `16 323 B` · med `0.035 ms` · p95 `0.061 ms` | **-95.8 % bytes** |
| **ReportMap** payload actualización (`N=1 000`) | `601 835 B` · med `3.044 ms` · p95 `3.687 ms` | `161 223 B` · med `0.325 ms` · p95 `0.351 ms` | **-73.2 % bytes** |
| **Listado `N=10`** render React (`cold` / `warm p95`) | `26.92 ms` / `2.23 ms` (`2 031 B`) | `7.96 ms` / `0.71 ms` (`2 311 B`) | Ventana 12 · heap 10 ciclos `-22.6 KB` |
| **Listado `N=100`** render React (`cold` / `warm p95`) | `17.77 ms` / `18.77 ms` (`20 211 B`) | `1.18 ms` / `0.87 ms` (`2 771 B`) | **-95.4 % p95** · heap 10 ciclos `+12.5 KB` |
| **Listado `N=500`** render React (`cold` / `warm p95`) | `71.90 ms` / `250.18 ms` (`101 009 B`) | `1.38 ms` / `0.90 ms` (`2 771 B`) | **-99.6 % p95** · heap 10 ciclos `+50.2 KB` |
| **Listado `N=1 000`** render React (`cold` / `warm p95`) | `491.10 ms` / `217.80 ms` (`202 011 B`) | `1.12 ms` / `0.85 ms` (`2 771 B`) | **-99.6 % p95** · sin bloqueo > 1 s · heap `+21.2 KB` |
| **Dispositivo físico (Android / iPhone)** | *Pendiente* | *Pendiente* | Medir en Expo Go antes de cerrar PR |

---

## 5. Validación y regresiones ejecutadas

Comandos reproducibles ejecutados tras el último cambio en `feat/h08-accesibilidad-rendimiento`:

```powershell
npm.cmd test
npm.cmd run test:mobile-network
npm.cmd run mobile:typecheck
node --expose-gc scripts/benchmark-h08.mjs
$env:EXPO_OFFLINE='1'; $env:EXPO_NO_TELEMETRY='1'; $env:CI='1'
npm.cmd --prefix apps/mobile run export:web -- --max-workers 1
npm.cmd --prefix apps/mobile run export:android -- --max-workers 1
```

Resultados observados:
- `npm.cmd test`: **57 aprobadas, 0 fallos** (incluye 5 nuevas regresiones en `tests/h08-accessibility-perf.test.mjs`: payloads incrementales de `RiskMap` y `ReportMap`, validación de 1 000 reportes sin mezcla de modo ni duplicados, guardia matemática de contraste >= 4.5:1 y cacheo de `formatTime`).
- `npm.cmd run test:mobile-network`: **8 aprobadas, 0 fallos**.
- `npm.cmd run mobile:typecheck`: **aprobado** (`tsc --noEmit` sin errores).
- `export:web` y `export:android`: **exportados correctamente** (nota: la exportación Android genera el bundle Hermes en `apps/mobile/dist-android`, no equivale a instalación de APK).
- No se modificaron contratos ni código Python del backend (`apps/api/`).

---

## 6. Traspaso y pasos pendientes para cierre físico (según `HANDOFF_TEMPLATE.md`)

### Checklist UX/UI resumido

- **Propósito, acción principal, navegación, carga cognitiva y agrupación:** Cumple por inspección de código en las 5 pestañas; validar comprensión con usuario en teléfono.
- **Consistencia y retroalimentación:** Cumple (`ui.tsx`, `FieldError`, `SwitchRow`, `announceImportant`, diferenciación real/demo/respaldo).
- **Contraste, texto ampliado, lector y color+texto:** Contraste `>= 4.5:1` verificado por cálculo; etiquetas textuales en todos los estados; **pendiente verificación física con TalkBack, VoiceOver y texto al 200 % / máximo**.
- **Superficies táctiles, áreas seguras y movimiento reducido:** Objetivos principales `>= 48` unidades en código, `SafeAreaView` + `KeyboardAvoidingView` y `useReducedMotion()`; **pendiente verificación física**.
- **Estados:** Carga, vacío, éxito, error, sin conexión, fallo de teselas OSM, gris y vencimiento implementados sin transformar fallos en nivel bajo.

### Siguiente tarea concreta para completar el cierre de H08

1. Conectar los servidores locales según `apps/api/README.md` y abrir la app en **al menos un Android y un iPhone** con Expo Go (SDK 58):
   - Activar **TalkBack** (Android) y **VoiceOver** (iPhone) y completar:
     - Un recorrido preventivo completo (cambiar amenaza/horizonte, ocultar o saltar el mapa, seleccionar una celda desde **«Elegir zona en lista»**, abrir **Consultar** y preguntar estado/fuentes).
     - Un recorrido de reportes de **demostración** (seleccionar zona desde **«Elegir zona en lista accesible»** o coordenadas, enviar reporte de demostración, confirmar anuncio de recepción y verificarlo en el listado filtrado).
   - Probar tamaño de texto normal, ~200 % y máximo del sistema operativo, rotación/áreas seguras, teclado abierto y reducción de movimiento.
   - Repetir los recorridos H07 (envío demo, filtros, separación real/demo, pérdida y recuperación de red, regreso de segundo plano).
2. Registrar modelos, versiones de sistema/Expo Go y resultados físicos en las tablas de este documento antes de fusionar el PR hacia `dev`.
