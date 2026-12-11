# 0009 · Servicio territorial y preparación del despliegue

Fecha: 10 de diciembre de 2026. Estado: alcance acordado; implementación pendiente por fases.

Vigía se preparará como una aplicación real: prevención para el sector delimitado del río Damas en Alluriquín y gestión de reportes en Santo Domingo de los Tsáchilas. El área de prevención será la geometría efectivamente procesada y aceptada, no toda Alluriquín ni toda la provincia por asociación del nombre. Gestión provincial significa recepción, moderación y consulta de reportes; no garantiza atención institucional, evaluación de rutas ni cobertura del motor fuera del sector.

El número reducido de usuarios no elimina la necesidad de datos vigentes, manejo de fallos, moderación, privacidad y notificaciones reales. Por decisión del líder, una prueba de 50 clientes simultáneos no será condición de esta entrega. Se comprobarán los recorridos y recursos con los dispositivos que efectivamente utilizarán el servicio.

## Lo que cambia

- Avisos persistentes y notificaciones pasan a ser trabajo necesario para la versión desplegada. La consulta del mapa en primer plano no los reemplaza.
- Se necesita un camino operativo del motor. La configuración `operational` del servidor no cambia la naturaleza `historical_replay` de sus salidas actuales.
- Android tendrá una compilación propia. Para iPhone se propone web instalable con Web Push; una página abierta en Safari no basta para prometer avisos con la aplicación cerrada.
- Los ejemplos quedan como herramientas internas/pruebas aisladas. El canal público no recurrirá a ellos cuando falle la API.
- El lenguaje del producto describirá su cobertura y límites de forma comprensible. No se conservará «demo» como identidad pública por comodidad técnica, ni se eliminarán las advertencias científicas para cambiar esa identidad.

La entrega se divide en [fases de implementación](../project/release-v1/README.md), con [contrato de avisos](../contracts/avisos-notificaciones-v1.md) y [arquitectura de despliegue](../deployment/ARCHITECTURE.md). Estos documentos son el diseño del trabajo pendiente; no habilitan capacidades en el código.

## Lo que se conserva

Dos amenazas independientes: desbordamiento de ríos/quebradas y deslizamientos superficiales por lluvia. Horizontes de 6 y 24 horas, antecedentes de lluvia y máscara de calidad por amenaza. Gris no equivale a bajo. El índice es una estimación condicionada por datos y parámetros, no una probabilidad calibrada ni una garantía de seguridad.

Reportes e índice siguen separados. Moderar contenido no confirma un incidente. La revisión humana de evidencia necesaria para notificar un incidente será un proceso diferente. Gemini podrá ayudar en moderación después; no es requisito para publicar ni redactará pushes.

Se mantienen datos originales, hashes, versiones, reconstrucciones, protocolos y aceptación física pendiente. No se renombra retrospectivamente una reconstrucción como predicción operativa. Tampoco se presenta reproducibilidad como precisión predictiva demostrada.

## Relación con decisiones anteriores

La [decisión 0004](0004-h09-cierre-local.md) conserva el cierre local de H09; esta decisión autoriza preparar la etapa posterior, sin atribuir pruebas cloud a aquel hito. La [0008](0008-preparacion-remota.md) conserva la infraestructura ya preparada: objetos externos, leases, diagnóstico y paquetes reproducibles. La nueva etapa deberá cerrar sus brechas funcionales antes de declarar el servicio desplegable.

No se fijan fechas, cuotas gratuitas garantizadas ni credenciales. Crear recursos, verificar límites de las cuentas y aceptar proveedores reales corresponde a la fase de infraestructura. Las ramas y los hitos no cambian de estado por haber documentado este plan.
