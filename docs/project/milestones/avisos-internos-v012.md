# Avisos internos y Mis reportes · 0.1.2

Entrega del 11 de diciembre de 2026. [Contrato y actualización](../../contracts/report-receipts-v1.md). Se conserva el trabajo del equipo integrado hasta PR #62: explicación de zonas, formulario y landing.

## Resultado y límites

Un aviso autorizado puede aparecer desde cualquier pantalla mientras la aplicación esté activa. Reportar añade un comprobante privado del dispositivo; Mis reportes muestra pendiente, publicado, rechazado o retirado. El aviso enlaza al detalle y se puede cerrar. No cambia el índice territorial ni interpreta aprobación como confirmación del incidente.

La bandeja global usa las preferencias y suscripciones existentes. El mapa conserva su consulta cada cinco minutos. Avisos elegibles se consultan cada minuto; estados propios pendientes cada quince segundos. Ambas consultas se suspenden al ocultar la app y se recuperan al regresar. No se habilitan Firebase, push con app cerrada, envío automático a Telegram, fotos ni moderación Gemini en esta entrega.

Web usa cookie HttpOnly y CSRF; Android/iOS SecureStore. No requiere cuenta ni nombres personales. Solo el hash se guarda en la base, ligado durante la primera inserción. Los reportes antiguos no se pueden reclamar por conocer su ID o clave de envío. Los motivos privados de personal no se exponen.

## Comprobaciones locales

- 113 pruebas de dominio/transporte con `npm test`, aprobadas.
- 35 pruebas de persistencia, comprobantes y migraciones en PostgreSQL local aislado, aprobadas antes de añadir la comprobación específica de transición 0006/0007.
- 18 recorridos de navegador aprobados: aviso desde otra pantalla, pausa al ocultar, recuperación, aprobación y rechazo, acceso privado, ausencia de repeticiones al recargar y regresiones del flujo ciudadano.
- TypeScript y Ruff aprobados. Exportación pública construida y sin fixtures sintéticos canónicos.
- Las decisiones usadas en navegador y pruebas HTTP son interceptadas o de bases aisladas; no se publicaron incidentes ficticios en cloud.

La compilación Android 0.1.2 usa `versionCode: 3`, el mismo paquete y firma. Publicación HTTPS, APK, landing y migración cloud se registrarán en el recibo de esta entrega tras ejecutarse. Estas pruebas no acreditan aceptación física de la nueva versión, vibración ni entrega con app cerrada.

## Revisión UX y continuidad

Se reutilizan botones, tarjetas, tipografía y navegación. El aviso no bloquea acciones, no desaparece por tiempo y comunica origen/estado con texto además del color. Su región anuncia el contenido al lector de pantalla; conserva botón para cerrar y abrir detalle. Se distingue recepción de publicación y se conserva la última consulta ante errores. Pendiente probar TalkBack, VoiceOver y texto ampliado en dispositivos reales con esta versión.

Continuar con: configurar la política Gemini y fotos de forma separada; revisar sus errores de metadatos; decidir proveedores push si se requiere recepción con app cerrada. Telegram sigue con el saludo autorizado y sin automatización conectada. No reemplazar la clasificación de contenido por verificación del fenómeno.
