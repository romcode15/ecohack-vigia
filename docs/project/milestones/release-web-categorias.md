# Actualización web de accesibilidad y reportes

La revisión del PR #66 incorpora modo oscuro, opciones de lectura, un formulario de tres pasos y las categorías «Socavón» y «Otro». La web solicita `categories_version=2` al consultar reportes. El listado real sin ese parámetro conserva las tres categorías del APK 0.1.1 para que siga abriendo su mapa cuando se publique un reporte nuevo. La paginación se aplica después de filtrar las categorías.

La base de producción parte del marcador 0006 con la columna de comprobantes preparada. Para esta entrega se prepara también la restricción de categorías de 0008 en una transacción, conservando los marcadores hasta comprobar la web y el worker del mismo SHA. El nuevo backend comprueba la columna y la restricción antes de aceptar ese estado transitorio. Tras la comprobación se aplican 0007 y 0008 con el migrador habitual. Para instalaciones locales, respaldar antes de ejecutar `npm run api:db:migrate`.

La publicación web utiliza `deploy-service.yml`. Esta entrega conserva la descarga Android anterior. El flujo de revisión del personal sigue disponible para los reportes reales.
