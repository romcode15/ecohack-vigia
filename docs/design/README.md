# Diseño móvil de Vigía

Reglas incorporadas el 6 de diciembre de 2026. Las entregas posteriores registran sus revisiones por candidato; la aceptación física actual y los ajustes de comprensión siguen en [PENDING](../project/PENDING.md). No hay una aprobación general de todas las pantallas.

## Referencia obligatoria

[mobile-ux-design.md](mobile-ux-design.md) conserva completo el texto proporcionado por el usuario: los 15 principios, diseño visual y móvil, accesibilidad, estados de interfaz, flujo de trabajo y checklist de cierre.

Se aplica al crear, modificar y evaluar pantallas. Las decisiones importantes se justifican según el contexto de Vigía, como establece el documento. La incorporación de estas reglas no acredita que las pantallas actuales ya las cumplan.

## Aplicación al proyecto

| Aspecto | Aplicación en Vigía |
| --- | --- |
| Prioridad y carga cognitiva | La consulta preventiva del mapa es la función principal. Mostrar primero zona, amenaza, horizonte, nivel y vigencia; ampliar los detalles en la ficha. |
| Contexto visible | Mantener identificables la procedencia, el modo demostración y la estimación parcial. La divulgación progresiva no debe ocultar que faltan datos o que están vencidos. |
| Color y accesibilidad | Acompañar verde, amarillo, rojo y gris con etiquetas comprensibles. Revisar también la selección de celdas con lector de pantalla y una alternativa al gesto sobre el mapa. |
| Consistencia | Reutilizar `src/components/ui.tsx` y `src/theme/` de la app. Documentar cambios comunes de tipografía, espaciado, superficies táctiles e iconos antes de extenderlos a otras pantallas. |
| Reconocimiento | Usar iconos reconocibles con etiquetas. Conservar visibles la zona, amenaza y horizonte de una consulta; las respuestas anteriores mantienen su propio contexto. |
| Valores iniciales | Mantener 24 h como horizonte principal. Los valores de demostración, los parámetros provisionales y las preferencias de avisos conservan el significado acordado. |
| Retroalimentación | Diferenciar guardar localmente, enviar al servidor, revisar un reporte y entregar un aviso. Una confirmación de interfaz solo afirma la operación que realmente se comprobó. |
| Tiempo y urgencia | No añadir cuentas regresivas ni urgencia artificial. Las fechas de cálculo y vencimiento comunican vigencia real del dato y deben seguir disponibles. |
| Formularios y permisos | Revelar campos adicionales cuando sean pertinentes. Explicar por qué se pide cada permiso y permitir continuar con las funciones que no lo necesitan. |
| Rendimiento y aprendizaje | Facilitar que se explore con ayuda contextual, sin tutorial obligatorio. Revisar el mapa y las transiciones en dispositivos de recursos limitados y con movimiento reducido. |

Estos criterios de presentación acompañan al [contrato de datos](../contracts/risk-cells-v0.1.md). El diseño conserva la separación entre estimación, reporte ciudadano, revisión humana y escenario hipotético.

## Revisión antes de cerrar una pantalla

Usar íntegramente el checklist del documento de referencia y registrar el resultado en la [entrega del módulo](../team/HANDOFF_TEMPLATE.md). Para cada comprobación indicar **cumple**, **pendiente** o **no aplica**, con evidencia o motivo.

- Registrar pantalla, tarea evaluada, dispositivo o tamaño de ventana, plataforma y versión revisada.
- Revisar comprensión, acción principal, navegación, agrupación, consistencia y retroalimentación.
- Comprobar contraste, texto ampliado, etiquetas de lector de pantalla, superficies táctiles, áreas seguras y movimiento reducido.
- Recorrer los estados inicial, carga, vacío, éxito, error, sin conexión, permisos denegados y datos no disponibles cuando apliquen. Cada estado debe explicar qué ocurre y ofrecer una salida útil.
- Conservar las diferencias entre falta de internet, fallo del servicio, ausencia de estimación y vencimiento de datos. Ninguna se representa como nivel bajo.
- Anotar problemas de rendimiento observados y sus condiciones. Una exportación aprobada no demuestra usabilidad ni accesibilidad.

En las funciones aún sin conectar, como las notificaciones push, el estado de éxito queda sin comprobar hasta disponer de una operación real. La recepción de reportes tiene confirmación del servidor y pruebas de integración en H06; H07 registra la aceptación básica reportada por el usuario en Android e iPhone. Accesibilidad y rendimiento conservan su revisión específica. No se inventan confirmaciones para completar la lista.

## Siguiente revisión

El rediseño ciudadano del [issue 33](../project/milestones/33-experiencia-ciudadana-plan.md) aplica estas reglas a tres pestañas y al formulario progresivo. Su [entrega](../project/milestones/33-experiencia-ciudadana-entrega.md) separa las comprobaciones automatizadas de la aceptación física/usabilidad pendiente. Las correcciones técnicas no completan por sí solas el checklist.

H08 conserva su aceptación física de accesibilidad y rendimiento pendiente. Su [plan de implementación](../team/tasks/H08-accesibilidad-rendimiento.md) y los registros H07/H10 son antecedentes, no una afirmación de que H08 sea el próximo desarrollo. La [lista vigente de pendientes](../project/PENDING.md) incluye la comprensión de zonas/H3, la carga concurrente y la aceptación del candidato actual.
