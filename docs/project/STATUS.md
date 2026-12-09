# Estado del proyecto · integración local v1

Actualizado el 8 de diciembre de 2026. La app integra FastAPI, el motor exploratorio del Damas y la recepción y consulta de reportes provinciales. Este es un hito de integración local; la aceptación visual en teléfonos sigue pendiente. [Traspaso y comprobaciones de H06](milestones/H06-integracion-local-v1.md).

| Área | Disponible | Límite actual |
| --- | --- | --- |
| Prevención | Cuatro capas del Damas, 78 hexágonos, fuentes, fechas y cobertura | Reconstrucción exploratoria con parámetros provisionales; no avisos operativos |
| Actualización | Worker horario en el backend; consulta móvil cada minuto en primer plano y al regresar | Requiere los servicios locales activos y conexión; conserva la vigencia original ante errores |
| Gestión | Mapa provincial con categorías, listado paginado, selección de zona y envío confirmado | Ubicación aproximada; recepción no equivale a revisión ni atención |
| Datos de prueba | Modo obligatorio por reporte, filtros separados y base demo distinta por defecto | Filas antiguas sin marca quedan sin clasificar y fuera de ambos listados |
| Avisos | La API y la pantalla informan que la emisión no está habilitada | Sin reglas de emisión implementadas ni push |
| Consulta y favoritas | Explicaciones con plantillas y favoritas locales | Sin API de IA; no evalúa rutas ni garantiza seguridad |

Se mantienen 12 respuestas nuevas de Open-Meteo para reproducir el motor y el caso histórico. Los 16 originales anteriores siguen ausentes y su auditoría permanece documentada. [H05B](milestones/H05B-recaptura-reproducible.md) · [Política de datos](../data/repository-data.md).

La suite geográfica obtuvo 77 pruebas aprobadas. Las comprobaciones de dominio y ciclo de primer plano obtuvieron 52 aprobadas y las de transporte 6, también ejecutadas con Node 22.21.0. TypeScript, Ruff, integridad de evidencia y exportaciones web y Android se comprobaron. La exportación Android genera el bundle; no es un APK instalado. El recorrido HTTP utilizó el repositorio real del front contra FastAPI con bases temporales y reloj de prueba; no certifica operación meteorológica en vivo.

La revisión visual automática no pudo iniciarse por un fallo del entorno de navegador/escritorio. No se declara aprobada la interacción en Android o iPhone, Expo Go, lectores de pantalla ni rendimiento en un teléfono. H06 incluye el recorrido manual pendiente.

Supabase, despliegue, APIs de IA, simulador, fotos, revisión humana y notificaciones tienen fases posteriores. La recepción local de reportes no debe presentarse como una plataforma completa de respuesta a emergencias.

- [Preparar el backend y los servicios locales](../../apps/api/README.md).
- [Abrir la app en el celular](../team/MOBILE_DEMO.md).
- [Continuar el front](../team/START_HERE.md).
- [Historial inicial de interfaz H02](milestones/H02-mobile-foundation.md).
