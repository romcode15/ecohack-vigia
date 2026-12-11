# Consulta por zona · actualización 0.1.1

Implementada el 11 de diciembre de 2026 sobre `dev`, conservando la jerarquía de botones y controles del PR #54. Alcance acordado: referencias geográficas, fondo automático, lenguaje ciudadano y selección antes del resultado. No modifica fórmulas, umbrales, cobertura, permisos, reportes ni proveedores de notificaciones.

## Comportamiento

1. Inicio muestra el propósito, amenaza y «¿Para cuándo quieres consultar?». En operación: «Próximas 24 horas / Próximas 6 horas». Una reconstrucción o ejemplo dice «horas del registro» y conserva su procedencia.
2. «Elige una zona» permite tocar el mapa, abrir la lista accesible o ir a Mis zonas. Sin selección no aparecen ficha, explicación nueva ni acción de guardar favorita.
3. Al elegir se revela la ficha debajo del selector. Cambiar amenaza, periodo o actualizar conserva la zona si está en la nueva capa; si desaparece, pide elegir nuevamente. La explicación anterior conserva el contexto con el que se pidió.
4. Cada zona mantiene su número y añade una referencia como «Aprox. 4 km al sur de Alluriquín» para Zona 43. El buscador admite número y referencia, sin exigir tildes. Los identificadores H3 quedan en el detalle interno.
5. El fondo carga automáticamente. Se retiró «Mapa base en línea» de prevención y del formulario de reportes. Si falla, quedan geometrías/lista y un botón para reintentar el fondo, sin borrar selección ni borrador.

Se retira «piloto» de las etiquetas visibles modificadas. La cobertura sigue limitada al sector representado del río Damas; los reportes cubren la provincia. Se preservan las advertencias de vigencia, estimación parcial, parámetros provisionales y naturaleza del dato.

## Referencia reproducible

El catálogo [prevention-zones.json](../../../data/territory/prevention-zones.json) congela la numeración de las 78 celdas a partir de la capa aceptada. Nunca renumera por orden de una respuesta, filtro o nivel.

El punto de referencia procede del [nodo OSM 249420687](https://www.openstreetmap.org/node/249420687), versión 12, `place=village`, San José de Alluriquín: latitud -0.3222239, longitud -78.9964972. Se conserva [respuesta original](../../../data/territory/references/alluriquin.osm.json) y [metadatos](../../../data/territory/references/alluriquin.json), recuperados el 11 de diciembre. SHA256 del original: `6ef11659710d334417ef9fd71bc787d1c40f807494844ebb924b3ff5d7f1ccef`.

El cliente calcula distancia geodésica aproximada y orientación en ocho direcciones desde ese punto al centro aproximado del hexágono. Redondea a kilómetros enteros; a menos de un kilómetro muestra «Cerca del punto de referencia». No es centro oficial levantado, dirección, distancia por carretera ni evaluación de ruta. No inventa nombres de barrios. La fuente se muestra en el detalle; la licencia ODbL queda en los metadatos y la atribución del mapa. El archivo se empaqueta: no hay geocodificación externa por usuario ni permisos GPS para esta función.

## Verificación y continuación

Las pruebas nuevas comprueban hash/procedencia, orientación desde la referencia hacia la zona, numeración estable ante reordenamiento y ausencia de referencias inventadas. Las regresiones de navegador cubren inicio vacío, selección por lista/mapa, persistencia al cambiar amenaza/periodo/actualizar, favoritas, fallo de teselas, vencimiento, formulario y separación del bundle público.

Ejecutar desde la raíz, en este orden. No generar assets simultáneamente con una exportación: comparten archivos generados.

```powershell
npm.cmd test
npm.cmd run mobile:typecheck
npm.cmd run test:citizen:build
npm.cmd run test:citizen:web
node --test tests/distribution.test.mjs
```

La publicación web/API y el APK se fijan por SHA con CI aprobado. Android incrementa a 0.1.1/versionCode 2 y conserva paquete/certificado para actualizar 0.1.0; no reemplaza su asset. La landing espera la nueva release comprobada. [Procedimiento](../../team/ANDROID_LANDING.md).

## Revisión UX del candidato

| Comprobación | Resultado y evidencia |
| --- | --- |
| Propósito, acción principal y navegación | Comprobado en navegador: elegir antes de consultar, acceso por mapa/lista/favoritas y ficha revelada tras elegir. Comprensión con personas nuevas pendiente. |
| Menor carga cognitiva y agrupación | Aplicado: sin resultado preseleccionado, sin interruptor del fondo y periodo en lenguaje sencillo; detalle técnico en desplegable. |
| Consistencia y relación entre elementos | Conservados componentes, colores y jerarquía del PR #54; amenaza/periodo acompañan el resultado y el contexto anterior permanece identificado. |
| Accesibilidad | Conservados texto junto a colores, lista alternativa y movimiento reducido; teclado/zoom web comprobados por regresión. Lectores y texto ampliado físicos pendientes. |
| Estados y errores | Inicio sin selección, carga, error de API, vencimiento/gris y fallo del fondo comprobados por pruebas. Ubicación no requiere permiso; no se añaden nuevos permisos. |
| Pasos y retroalimentación | Elegir revela la ficha; selección sobrevive cambios. No se añaden tutoriales, temporizadores ni notificaciones. |
| Tamaños y rendimiento | Capturas web a 390 y 1280 px; sin consultas geográficas por usuario. Rendimiento y uso con una mano en dispositivos físicos pendientes. |

Resultado local: 94 pruebas de dominio, 10 de canal público, 15 recorridos de navegador y 3 pruebas de distribución aprobados; TypeScript sin errores. Los recorridos usan API controlada y no prueban exactitud predictiva ni proveedor cloud. Los archivos de pruebas/capturas están en `tmp/`, fuera de Git; CI ejecutará las mismas regresiones del SHA publicado. El primer CI detectó una expectativa textual antigua en la prueba histórica («referencia»); se corrigió para exigir «24 horas del registro consultado», conservando la comprobación de que nunca se anuncie como horas próximas actuales.

Pendiente de aceptación física de este candidato: Android con APK actualizado, Safari/iPhone, TalkBack/VoiceOver, texto ampliado y retorno desde favoritas. Las pruebas de navegador no acreditan esos recorridos. Tampoco añaden calibración predictiva ni push.

La regresión de clic del mapa espera la salida de la pantalla de carga y utiliza movimiento reducido para evitar que el reloj simulado mantenga pausado el ajuste inicial de Leaflet. Las pruebas de interacción interceptan el host exacto de teselas; la disponibilidad externa se comprueba por separado en HTTPS real. Así CI comprueba selección/ficha sin depender de una descarga cartográfica externa.

## Publicación comprobada

El código se integró mediante los PR #55 y #56. Fuente publicada y etiqueta `v0.1.1`: `1a405889afa57951581c003e5d5ea0b46fe8300b`. Sus cuatro jobs de [CI](https://github.com/romcode15/ecohack-vigia/actions/runs/48792450350) terminaron correctamente. Los commits posteriores de documentación no cambian esa revisión del servicio o del APK.

- [Web/API](https://ecohack-vigia.vercel.app): [despliegue aprobado](https://github.com/romcode15/ecohack-vigia/actions/runs/48793096133). Navegador real sin interceptar API: estado inicial sin ficha, Zona 43 y su referencia, cambio de amenaza/periodo, recarga y tamaños 390/1280 comprobados. También consentimiento, preferencias, bandeja y revocación de una instalación de aceptación; sin enviar nombres personales, crear reportes ni activar push. Worker alineado a la misma fuente, con ciclo aprobado.
- [Android 0.1.1](https://github.com/romcode15/ecohack-vigia/releases/tag/v0.1.1): [compilación, firma y publicación aprobadas](https://github.com/romcode15/ecohack-vigia/actions/runs/48793100182). VersionCode 2, misma identidad/certificado, 54 180 047 bytes. Hash declarado y verificado durante la firma: `3e6ae2c581d6bf5ced704d5f84f2bfeeeb3ec1aec9d32b2159c15dac7f6fb2b0`.
- [Landing](https://vigia-descargas.vercel.app): [publicación aprobada](https://github.com/romcode15/ecohack-vigia/actions/runs/48796310918). Botones Android apuntan al asset 0.1.1 y acceso web al origen correcto; imágenes y ausencia de desbordamiento horizontal comprobados en navegador a 390/1280 px.

[Recibo estructurado](consulta-zonas-v011-evidence.json). El enlace del APK respondió HTTP 200 y una descarga por rangos respondió 206. **La descarga binaria completa desde esta computadora agotó el tiempo de espera** con Node y transferencias curl; no se declara comprobado el hash de una copia local descargada íntegramente. La firma/hash del build y la publicación remota sí terminaron correctamente. Repetir `node scripts/check-distribution.mjs` con una conexión que complete la transferencia, o descargar desde la landing y comprobar su SHA256. No presentar los intentos parciales en `tmp/` como un APK instalable.

La instalación/actualización en un teléfono y la aceptación física de esta interfaz siguen pendientes. La versión 0.1.0 anterior permanece disponible e inmutable.
