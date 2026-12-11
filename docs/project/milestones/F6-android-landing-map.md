# Distribución Android, landing y mapa web

Trabajo del 11 de diciembre de 2026. Continúa [F5](F5-despliegue-entrega.md), sin cerrar anticipadamente push o aceptación física de F6/F7.

## Implementación

- Mapas web como recursos propios estáticos, sin origen opaco y con Referer limitado al origen. Ante teselas fallidas se retira el fondo sin perder zonas. Regresión de Referer/403 en navegador; etiquetas como texto, sin ejecutar contenido ciudadano.
- Identidad Android `com.vigia.app`, versión 0.1.0, configuración única y certificado propio retenido privadamente. Build con dependencias fijadas, firma, verificación y assets de release con hash.
- Publicación mediante dos workflows explícitos, condicionados al CI del SHA; proyecto Vercel separado para la landing y enlace a la app web existente.
- Landing con Android y web, cobertura preventiva y provincial diferenciadas, tamaño/compatibilidad reales y descarga deshabilitada hasta verificar la release. Declara la disponibilidad de avisos dentro de la app y el push pendiente.

## Aceptación

La evidencia de compilación, publicación y HTTPS se registrará al ejecutar los workflows. No basta con que exista YAML o un enlace configurado. Las comprobaciones de certificado/manifest verifican el paquete; no equivalen a instalarlo y recorrerlo en un teléfono físico.

## Diseño y traspaso

Se conservaron los colores, geometrías, amenaza, horizonte y vigencia del mapa. Error con mensaje y salida utilizable; sin nuevas decisiones obligatorias ni permisos para consultar. La landing mantiene identidad, botones con texto, acceso web visible y distribución adaptable. Revisar capturas de móvil/escritorio, navegación, foco y ausencia de desbordamiento antes de publicar. Lectores y dispositivos físicos siguen pendientes del candidato.

[Guía de continuación, firma y recuperación](../../team/ANDROID_LANDING.md). No se incluyen datos privados ni reportes ficticios en la entrega.
