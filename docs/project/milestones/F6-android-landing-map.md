# Distribución Android, landing y mapa web

Trabajo del 11 de diciembre de 2026. Continúa [F5](F5-despliegue-entrega.md), sin cerrar anticipadamente push o aceptación física de F6/F7.

## Implementación

- Mapas web como recursos propios estáticos, sin origen opaco y con Referer limitado al origen. Ante teselas fallidas se retira el fondo sin perder zonas. Regresión de Referer/403 en navegador; etiquetas como texto, sin ejecutar contenido ciudadano.
- Identidad Android `com.vigia.app`, versión 0.1.0, configuración única y certificado propio retenido privadamente. Build con dependencias fijadas, firma, verificación y assets de release con hash.
- Publicación mediante dos workflows explícitos, condicionados al CI del SHA; proyecto Vercel separado para la landing y enlace a la app web existente.
- Landing con Android y web, cobertura preventiva y provincial diferenciadas, tamaño/compatibilidad reales y descarga deshabilitada hasta verificar la release. Declara la disponibilidad de avisos dentro de la app y el push pendiente.

## Aceptación

**Distribución y corrección web comprobadas.** APK `0.1.0`, paquete `com.vigia.app`, versionCode 1, Android API 24 o superior, arquitecturas arm64-v8a/x86_64; 54 171 855 bytes. La firma y el JavaScript incluido se verificaron con herramientas Android; las muestras sintéticas canónicas no están en el bundle público. Las comprobaciones no equivalen a instalarlo y recorrerlo en un teléfono físico.

- [CI inicial completo](https://github.com/romcode15/ecohack-vigia/actions/runs/48732241920): 87 pruebas de dominio/mapa, tres de distribución, TypeScript, Astro, backend e integración; dos regresiones nuevas de navegador comprueban Referer y fallo 403.
- [Compilación y firma aprobadas](https://github.com/romcode15/ecohack-vigia/actions/runs/48733015040): el job `build` pasó. Su publicador inicial falló por permisos de `target_commitish`; el resultado global de ese run no se presenta como exitoso.
- [Publicación recuperada sin recompilar](https://github.com/romcode15/ecohack-vigia/actions/runs/48736028580): comprobó artefacto, CI, etiqueta, identidad y hash y publicó la [release v0.1.0](https://github.com/romcode15/ecohack-vigia/releases/tag/v0.1.0). No se amplió el token de Actions ni se almacenó el del propietario en Secrets.
- [Despliegue del mapa corregido](https://github.com/romcode15/ecohack-vigia/actions/runs/48732774457): comprobación posterior real en el dominio público, con teselas OpenStreetMap 200, Referer de origen, atribución y geometrías visibles; sin interceptar API/proveedor ni crear reportes.
- [Primera publicación de la landing](https://github.com/romcode15/ecohack-vigia/actions/runs/48736235925): https://vigia-descargas.vercel.app. La descarga pública completa coincidió con el tamaño y SHA-256 del manifiesto. Dos tamaños de navegador, 390 y 1280 px, comprobaron botones, enlace web, imagen, canonical y ausencia de desbordamiento. No equivale a Safari o teléfonos físicos.

[Recibo saneado de la aceptación inicial](F6-distribution-evidence.json). APK y web/API usan la revisión aceptada `6a86ccba9320c8dbf2e02a416255d1613c7392b6`; correcciones del publicador y documentación posteriores no cambian ese binario firmado. El SHA de la landing se consulta en su meta `vigia:revision` y el del servicio en `/api/v1/release`.

Se corrigieron dos problemas detectados al ejecutar servicios reales: el paquete `tools` retirado del SDK, y los permisos de creación de releases al indicar una revisión que difiere en workflows de `main`. El publicador final exige etiqueta ligera revisada, verifica su SHA y omite `target_commitish`. El campo `build_run_id` permite recuperar solo la publicación; las releases publicadas no se sobreescriben. La clave privada retenida se conserva para futuras actualizaciones.

## Diseño y traspaso

Se conservaron los colores, geometrías, amenaza, horizonte y vigencia del mapa. Error con mensaje y salida utilizable; sin nuevas decisiones obligatorias ni permisos para consultar. La landing mantiene identidad, botones con texto, acceso web visible y distribución adaptable. Revisar capturas de móvil/escritorio, navegación, foco y ausencia de desbordamiento antes de publicar. Lectores y dispositivos físicos siguen pendientes del candidato.

[Guía de continuación, firma y recuperación](../../team/ANDROID_LANDING.md). No se incluyen datos privados ni reportes ficticios en la entrega.
