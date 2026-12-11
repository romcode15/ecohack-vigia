# Jerarquía visual de botones

- Fecha: 11 de diciembre de 2026.
- Alcance: app móvil, landing de descarga y panel de moderación; cambio local de presentación.
- Motivo: distinguir la acción principal, las alternativas y la navegación opcional.

## Decisiones

El componente compartido `Button` acepta `variant="primary"`, `"secondary"` y `"tertiary"`. El primario conserva el verde de marca con texto blanco; el secundario usa fondo transparente y borde verde; el terciario conserva solo el texto. Los tres mantienen una altura mínima de 48 y los estados deshabilitado y pulsado. Las acciones destructivas conservan el rojo y su etiqueta explícita.

Inicio reserva el primario para guardar una zona o recuperarse de un error. En las tarjetas de favoritas, Guardar nombre es la acción principal y consultar el mapa es secundaria. En Reportar, avanzar/enviar es primario; cuando se propone una ubicación, Confirmar esta zona toma la prioridad y Continuar con descripción queda secundario y deshabilitado hasta confirmar. Volver, detalles y navegación de listas son terciarios. Los selectores usan superficie blanca y borde para distinguir selección sin parecer un CTA sólido.

La landing destaca Android cuando está disponible y ofrece la web como alternativa secundaria; sin APK, la web pasa a primaria. El enlace de verificación es terciario. En moderación, cada reporte tiene Aprobar publicación como principal, rechazo/retiro como secundarios y el historial como terciario. Cada formulario de evidencia o atención conserva su acción principal propia.

## Comprobaciones y checklist

| Comprobación | Resultado y evidencia |
| --- | --- |
| Propósito y acción principal | Cumple en revisión de código: acciones clasificadas por sección y paso. Captura local `tmp/button-hierarchy-report.png` inspeccionada en Edge headless, 390 × 844. |
| Navegación intuitiva | Recorridos existentes de las tres pestañas, regreso y formulario ejecutados; evaluación con usuarios pendiente. |
| Carga cognitiva y agrupación | Cumple en implementación: alternativas sin relleno sólido; tarjetas y pasos conservados. |
| Consistencia | Cumple: variantes centralizadas; detalles desplegables terciarios; mismas categorías en landing y panel. |
| Accesibilidad | TypeScript y pruebas de contraste existentes aprobados; roles, etiquetas, selección y objetivos de 48 conservados. Teclado y vista estrecha incluidos en los recorridos web. TalkBack, VoiceOver y texto ampliado físico pendientes. |
| Errores comprensibles | Mensajes existentes conservados; recuperación de consultas y reintento de reportes incluidos en recorridos web. |
| Pasos innecesarios | No se añaden pasos ni confirmaciones. |
| Diferentes dispositivos | Vista web de 390 × 844 inspeccionada; Android/iPhone físicos pendientes. |
| Retroalimentación | Se conservan recibos, estados deshabilitados y anuncios accesibles; no cambia el contrato de operaciones. |
| Rendimiento | No se agregan dependencias de ejecución ni animaciones; rendimiento físico pendiente. |
| Estados de interfaz | Recorridos web cubren carga, vacío, envío, error, falta de conexión y datos vencidos. Permiso GPS denegado no reevaluado en dispositivo. |
| Datos y límites del producto | Se conservan procedencia, vigencia, cobertura, permisos y separación entre estimación, reporte y revisión. |

Validaciones: `npm run mobile:typecheck`, `npm test` (87 pruebas), `npm run test:citizen:build`, revisión sintáctica de JavaScript del panel y `git diff --check`. `npm run test:citizen:web` terminó con 13 pruebas aprobadas en 54,6 s; se repitió fuera del sandbox porque el primer proceso no cerraba sus recursos en Windows. Los recorridos usan datos interceptados y no envían reportes a producción.

La landing compiló con `npm exec --yes --cache ../../.cache/npm --package=node@22.23.4 -- node node_modules/astro/bin/astro.mjs build`, desde `apps/landing`. Se usó Node temporal porque el global 22.19.0 no cumple su requisito. Captura `tmp/button-hierarchy-landing.png` inspeccionada a 390 × 844: la configuración local no ofrece APK, por lo que Abrir versión web aparece como primario. No se cambió el Node global ni las versiones del proyecto.

## Pendiente

Completar la aceptación física del candidato en Android/iPhone con lector y texto ampliado. La revisión visual del panel autenticado queda pendiente; se comprobaron su código y sintaxis. No se publica ni se recompila el APK con esta entrega local. No cambia el estado de cierre de F6/F7.

## Ajuste de controles de vista

Mostrar/ocultar mapa, lista accesible y coordenadas internas usan ahora un acento azul grisáceo (`#405F78`) con borde fino. Cuando el panel está abierto, el fondo es azul muy tenue (`#EAF0F5`); cerrado, transparente. Se mantiene la jerarquía secundaria y el verde de las acciones principales. El texto sigue indicando la acción y `aria-expanded`/`accessibilityState.expanded` comunica el estado sin depender del color. Se conservan los 48 de altura mínima.

Comprobaciones del ajuste: TypeScript aprobado y 17 pruebas de paleta aprobadas, incluidas las tres combinaciones nuevas con contraste de texto mínimo 4,5:1. Exportación web aprobada. En Edge headless a 390 × 844 se comprobó ocultar/reabrir el mapa, la retirada/reaparición del iframe y ambos valores de `aria-expanded`; se inspeccionaron `tmp/map-toggle-open.png` y `tmp/map-toggle-closed.png`. El recorrido posterior del formulario conserva el envío primario verde y el regreso terciario. La aceptación física con lectores de pantalla sigue pendiente.
