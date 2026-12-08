# Instrucciones para trabajar en la app móvil de Vigía

Estas reglas se aplican a los archivos de `apps/mobile/`.

## Antes de crear o modificar una pantalla

Leer y aplicar:

- [Reglas completas de UX/UI móvil](../../docs/design/mobile-ux-design.md), aportadas por el usuario.
- [Aplicación a Vigía y revisión](../../docs/design/README.md).
- [Guía del equipo](../../docs/team/START_HERE.md) y [estado del proyecto](../../docs/project/STATUS.md).

Aplicar los 15 principios según el contexto, junto con accesibilidad, estados de interfaz y checklist de cierre. Reutilizar componentes existentes antes de crear otros y justificar las decisiones importantes de diseño.

## Condiciones del producto que debe conservar el diseño

- Mantener distinguibles amenaza, horizonte, procedencia, vigencia, modo demostración y cobertura parcial.
- Acompañar los colores con información textual. Gris significa falta de estimación suficiente; un dato vencido no se muestra como nivel actual.
- El índice no es un porcentaje de probabilidad ni una garantía de seguridad.
- Reportes, estimaciones y escenarios conservan sus significados y flujos separados.
- Los nombres personales de favoritas permanecen locales. No se exige ubicación para consultar el mapa básico.
- La interfaz solo confirma operaciones comprobadas; las funciones sin conectar se identifican como tales.
- Las pantallas no calculan índices ni autorizan notificaciones. Usar el repositorio de datos y el contrato compartido.

## Al entregar cambios

Completar el checklist de diseño y registrar qué se evaluó, con qué evidencia y qué falta en la entrega del módulo. No declarar accesibilidad, usabilidad o compatibilidad con dispositivos como aprobadas solo porque TypeScript o una exportación pasan.

Actualizar la documentación del hito cuando cambie su estado. Una revisión pendiente se documenta y se deja una tarea concreta para continuar.
