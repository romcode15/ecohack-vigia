# Issue 33 · Plan e inventario del rediseño ciudadano

Base: `330a50effe8cc2a27b8a5655804752a9fdab2e2b`. Responsable: romcode15. Sin plazo de tres días.

| Antes | Destino | Motivo |
| --- | --- | --- |
| Mapa: controles, actualización, mapa, índice al final | Inicio: selección breve, resultado, explicación, mapa/lista | Resultado antes de exploración |
| Índice grande y códigos técnicos | Detalle ampliable | Nivel, cobertura y fechas son lo principal |
| Avisos sin emisión | Nota en Inicio; ruta antigua redirigida | No aparentar emisión |
| Consultar como pestaña | Explicación contextual en Inicio | Evitar repetir la ficha |
| Reportar: modo, mapa, zona y formulario juntos | Situación → ubicación → descripción/revisión/envío | Una tarea por paso, conservar mapa/listado provincial |
| Favoritas con API y reloj | Mis zonas; configuración en `/internal` | Nombres privados y tareas ciudadanas separadas |
| Gestión en configuración | Acceso secundario de personal | Autorización siempre en backend |

## Fases

1. Contrato de canales y pruebas negativas de repositorio/API.
2. Navegación de tres pestañas, resumen y formulario progresivo; reutilizar GPS, mapas, moderación y favoritos.
3. Regresiones, controles de CI, exportaciones y evidencia reproducible.
4. Aceptación Android/iPhone/web y usabilidad con 3–5 personas: pendiente de pruebas del equipo. No cerrar #33, H08 ni H10 sin la evidencia requerida.

## Boceto funcional

Inicio: zona seleccionada → amenaza/6–24 h → nivel escrito + naturaleza/fecha/cobertura → explicación → mapa/lista → guardar zona/reportes provinciales. Carga/error/desactualizado no eliminan la indicación de falta de estimación.

Reportar: consultar publicaciones provinciales o iniciar reporte → situación → confirmar ubicación manual/GPS → descripción obligatoria y resumen → recepción pendiente de moderación. Volver no borra el borrador. Reintentar conserva la identidad del envío mientras no cambie.

Mis zonas: nombres locales → contexto de amenaza/horizonte → cobertura de la muestra → abrir/renombrar/eliminar. Gestión y herramientas son accesos secundarios separados.

La revisión técnica no acredita accesibilidad física ni usabilidad. Registrar cada comprobación y su pendiente en la entrega.
