# 0011 · Identidad anónima y sincronización consentida

Fecha: 10 de diciembre de 2026. Implementación F2 local, continuación de la [ruta de release](../project/release-v1/README.md).

Las favoritas se siguen guardando en el dispositivo. Compartir sus celdas aproximadas requiere una acción explícita y usa una identidad técnica de instalación; no se añade registro ciudadano con contraseña ni se condiciona la consulta o los reportes a iniciar sesión. Las etiquetas personales no salen del dispositivo.

Se adopta credencial opaca emitida por el servidor, almacenada como hash en base. Android/iOS utilizan SecureStore; web utiliza cookie HttpOnly con origen/CSRF y sin credencial legible por JavaScript. Los secretos están separados por servidor y de las sesiones de personal. [SecureStore oficial](https://docs.expo.dev/versions/latest/sdk/securestore/) documenta su almacenamiento cifrado y el posible mantenimiento de Keychain tras reinstalación iOS; se añade marcador local para evitar reutilización automática.

La sincronización usa versiones, DTOs cerrados y reintentos idempotentes. Un conflicto se muestra y requiere intervención; no se resuelve silenciosamente con una sobrescritura. La baja se confirma solamente después del acuse del servidor; si falta red queda pendiente y se conserva la capacidad de reintentar. Se añade rotación en dos pasos para no invalidar una credencial antes de persistir su reemplazo.

La persistencia usa PostgreSQL 0004 o SQLite 6, sobre las bases existentes. No se inventan usuarios, roles o datos de amenazas. Las instalaciones no se exportan al dataset público. La inactividad admitida es de 30 días; la candidatura de rotación vence en cinco minutos. Son parámetros operativos de identidad, no umbrales de amenaza o calibración.

F2 implementa favoritas; no se añade ubicación en segundo plano ni una suscripción temporal de última ubicación. F3/F6 implementarán estados, avisos, canales, permisos y entrega. Las preferencias almacenadas no autorizan notificaciones del sistema ni prueban que se hayan enviado.

Para la web desplegada, API y front deberán compartir sitio/origen efectivo para la cookie estricta. Esa condición se incorpora al diseño F5 antes de elegir dominios, evitando depender de cookies de terceros en iPhone. [Contrato y reglas](../contracts/installations-v1.md) · [Guía de equipo](../team/F2_INSTALLATIONS_LOCAL.md).
