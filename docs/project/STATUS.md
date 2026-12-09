# Estado de la entrega de front

Actualización de integración del 8 de diciembre de 2026. `dev` incorpora las ramas de backend, integración del motor, diseño móvil y página de descarga. Se integró el límite por petición para que una conexión sin respuesta permita intentar el respaldo. Se repitieron las capturas de la cuenca y del caso histórico, con **12 respuestas nuevas conservadas y 70 pruebas geográficas aprobadas**. Los 16 originales anteriores siguen ausentes y su auditoría se mantiene. [Recaptura y ruta para continuar](milestones/H05B-recaptura-reproducible.md) · [Política y auditoría de datos](../data/repository-data.md). Los apartados siguientes conservan el alcance de la entrega inicial de front.

El hito de interfaz incorpora una demo web de Vigía que se puede servir desde la computadora y abrir en el navegador de un celular conectado a la misma red. La información preventiva proviene de archivos sintéticos incluidos.

| Pantalla | Función disponible |
| --- | --- |
| Mapa | Selectores de amenaza y horizonte, hexágonos, ficha, fuentes y vigencia |
| Favoritas | Guardado, cambio de nombre y borrado local de hasta tres zonas |
| Consultar | Respuestas guiadas por plantillas con contexto fechado |
| Reportar | Categorías y descripción de práctica |
| Avisos | Pantalla informativa y estados preparados para integrar |

El simulador de lluvia, el envío de reportes, las fotografías, las notificaciones y la conexión con resultados del motor tendrán sus propias entregas.

La compilación web y los recursos servidos por HTTP se comprobaron. La comprobación de gestos, lectores de pantalla e interacción en teléfonos físicos continúa pendiente. El entorno de revisión automática del navegador no estuvo disponible.

- [Abrir la demo en el celular](../team/MOBILE_DEMO.md).
- [Empezar a modificar pantallas](../team/START_HERE.md).
- [Registro del hito](milestones/H02-mobile-foundation.md).
