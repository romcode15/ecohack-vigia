# 0012 · Estados, avisos y bandeja F3

Decisión registrada antes de ejecutar las pruebas de F3, el 10 de diciembre de 2026 (Ecuador).

Se implementará una bandeja privada con credenciales F2 y una cola durable, todavía sin proveedor push. Publicar una ejecución operativa insertará su trabajo de evaluación en la misma transacción. Un comando independiente recuperará los pendientes tras una caída; los vencidos se registrarán sin generar avisos retrospectivos. Los replays no crearán esos trabajos.

Los parámetros `damas-alerts-1` son de ingeniería y provisionales, no calibrados: entrada alto 70 e intermedio 35, iguales a las escalas del motor; salida alto por debajo de 65 e intermedio por debajo de 30, dejando cinco puntos de histéresis para reducir oscilaciones. La bajada exige dos referencias meteorológicas nuevas y un intervalo mínimo de horizonte/36 (10 minutos para 6 h, 40 para 24 h). Una consulta repetida, otro run con la misma referencia o un gris no confirman un descenso. La pausa ordinaria será 60 minutos por instalación/amenaza; una escalada a alto o prioritario la supera. Estos valores se congelan con la versión, sin ajustarlos al resultado de la demostración.

Por defecto se seleccionará rojo a 24 h y rojo prioritario a 6 h; intermedio de 24 h requiere preferencia explícita. Cada instalación recibirá un registro agrupado por amenaza y ejecución; el prioritario tendrá precedencia si también cumple el preventivo. Las amenazas conservarán episodios separados, y no se mezclarán modos. Los nombres personales no saldrán del dispositivo.

La cobertura de una favorita es parcial: el motor procesa una parte del sector del Damas, nunca toda la celda provincial. Se conservarán conteos y causas de falta de estimación. La suscripción nueva mostrará el estado actual, sin recibir una ráfaga de versiones previas; su fecha de alta será parte del criterio de destinatario.

No se alargará la vigencia para facilitar un mensaje de descenso: F1 vence al finalizar la hora de referencia. Con la cadencia horaria actual, el aviso anterior normalmente ya habrá vencido antes de confirmar la bajada. En ese caso solo cambia la consulta de condiciones, sin mensaje de descenso. Esto es un límite conocido de la política, no un permiso para fabricar vigencia.

Eventos y versiones serán inmutables. La bandeja mostrará versión original, historial autorizado y condiciones actuales separadas; vencido o gris no significan seguridad. El registro de apertura será opcional e idempotente, sin equipararlo a lectura. Se conservará historial personal como máximo 30 días, con limpieza en evaluación/consulta; revocar la instalación borrará destinatarios, trabajos, intentos y aperturas por cascada. Los eventos técnicos no contendrán etiquetas personales ni credenciales.

La cola reclamará trabajos con lease y token, verificará de nuevo vigencia, preferencias, suscripción, modo y sustitución antes de completar. El adaptador de F3 será exclusivamente de prueba, registrará `test_only`, no contacto con proveedores. Se distinguirán temporal, permanente y ambiguo; el ambiguo no se reintentará automáticamente. Los textos y el recordatorio del 911 requieren revisión externa en F6 antes de habilitar envíos reales.

Pruebas: repetición y concurrencia, transacción de publicación, recuperación, integridad/vencimiento, histéresis/persistencia, gris, aislamiento de modo/instalación, agrupación, preferencias actuales, alta tardía, revocación, lease/reintentos y navegación de bandeja. Las entradas controladas se identificarán como pruebas; no se utilizarán para afirmar precisión predictiva.
