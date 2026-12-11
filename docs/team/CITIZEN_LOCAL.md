# Probar y continuar la experiencia ciudadana · issue 33

Guía especializada de canales y aceptación. Para instalar dependencias, preparar PostgreSQL y arrancar API/worker/Expo, seguir primero [LOCAL_SETUP](LOCAL_SETUP.md). El hito 33 es histórico; las instrucciones siguientes se usan con el código actual de `dev` y sus migraciones.

## Qué se distingue

La app tiene Inicio, Reportar y Mis zonas. La prevención sigue siendo exploratoria para sectores del Damas; los reportes cubren la provincia. El canal no cambia la naturaleza de fuentes ni convierte el replay en predicción validada.

- **Interno:** configuración en Mis zonas → Herramientas internas, ejemplos incluidos, reloj sintético y controles de demostración. Todo ejemplo conserva su etiqueta.
- **Público:** API explícita, sin fixtures ni respaldo demo, sin editor de URL/reloj y reportes reales sujetos a moderación. Un servicio sin datos muestra indisponibilidad, nunca verde por defecto.
- **Personal:** Mis zonas → Acceso para personal de moderación → panel externo `/admin`. Requiere cuenta y permisos del servidor, también al entrar directamente por URL.

Las antiguas rutas `/assistant` y `/alerts` redirigen a Inicio. `/internal` también redirige en público. Al abandonar herramientas/gestión existe un botón para regresar. Los canales no sustituyen la autenticación; PostgreSQL debe estar actualizado hasta 0003. No se presupone un despliegue cloud.

## Desarrollo interno

Desde la raíz, con las dependencias instaladas:

```powershell
$env:EXPO_PUBLIC_VIGIA_CHANNEL='interno'
$env:EXPO_PUBLIC_VIGIA_PUBLIC_MODE='false'
npm.cmd run mobile:sync
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082 --clear
```

La API por defecto se obtiene del host de desarrollo. Para cambiar origen/dirección/reloj: Herramientas internas. Los reportes usan exclusivamente la API principal, nunca el respaldo preventivo. Sin backend, utilizar ejemplos para explorar; no se confirman envíos. Las prácticas de incidentes van en Demostración.

## Canal público en Expo Go

En otra terminal, ajustar la dirección a la IP LAN de la computadora que ejecute la API. No usar `127.0.0.1` en un teléfono:

```powershell
$env:EXPO_PUBLIC_VIGIA_CHANNEL='publico'
$env:EXPO_PUBLIC_VIGIA_API_URL='http://IP-LAN-DE-LA-COMPUTADORA:8012'
npm.cmd run mobile:sync
npm.cmd --prefix apps/mobile run start -- --go --lan --port 8082 --clear
```

Cambiar variables requiere reiniciar Metro. Mantener la misma Wi-Fi y escanear el QR con Expo Go compatible con SDK 58. Para uso publicado futuro se exigirá HTTPS; esta dirección HTTP es solo LAN de pruebas, sin exposición a Internet.

El canal público no permite cambiar API en pantalla ni elegir ejemplos. Si se omite la URL o se escribe un canal desconocido, se muestra un error de configuración. `EXPO_PUBLIC_VIGIA_PUBLIC_MODE=true` antiguo sigue forzando público y no debe dejarse activo al volver al interno.

### API pública aislada para reportes ficticios de aceptación

**No enviar incidentes ficticios como reales a la base habitual.** Para probar el contrato público con datos sintéticos, crear un entorno local de aceptación separado, sin importar sus reportes al dataset. Desde una nueva terminal sin variables de conexión heredadas:

```powershell
New-Item -ItemType Directory -Force tmp | Out-Null
@'
VIGIA_CHANNEL=publico
VIGIA_RISK_MODE=operational
VIGIA_DB_PATH=data/runtime/issue33-acceptance.sqlite3
VIGIA_DATABASE_URL=
VIGIA_DEV_ORIGINS=http://localhost:8082,http://127.0.0.1:8082
'@ | Set-Content -Encoding utf8 tmp/issue33-acceptance.env
$env:VIGIA_ENV_FILE=(Resolve-Path tmp/issue33-acceptance.env).Path
npm.cmd run api:serve -- --host 0.0.0.0 --port 8012
```

La nueva base no tiene usuarios ni ciclos meteorológicos; falta de estimación es el resultado esperado hasta preparar fuentes/publicaciones reales en ese entorno. No se copia una base privada ni se promueven fixtures a reales para llenar el mapa. Para aceptar las acciones del personal, crear un administrador con el mismo archivo de entorno siguiendo MODERATION_LOCAL.md. La contraseña nunca va al chat, capturas ni código.

Para estados de gris/parcial/vencido reproducibles pueden usarse los ejemplos **internos** identificados. Registrar canal y naturaleza del dato en la aceptación; lo no comprobado físicamente en el candidato queda pendiente.

## Pruebas reproducibles

```powershell
npm.cmd test
npm.cmd run test:mobile-network
npm.cmd run test:moderation-mobile
npm.cmd run test:citizen
npm.cmd run test:dataset
npm.cmd run mobile:typecheck
npm.cmd run api:lint
npm.cmd run api:test:geo
npm.cmd run api:check:citizen
npm.cmd run test:citizen:build
npm.cmd run test:citizen:web
```

Las pruebas de paridad necesitan `VIGIA_TEST_DATABASE_URL` hacia una base exclusiva `vigia_test*`, nunca `vigia_dev`. El recorrido HTTP público crea SQLite/credenciales aleatorias en `tmp`, comprueba restricciones reales de canal y moderación, reinicia su servidor y lo apaga al terminar.

Las pruebas web usan un bundle **exclusivamente de prueba**, API interceptada y reloj controlado; no hacen POST a la API habitual. En Windows utilizan Edge instalado; CI instala Chromium. En otro sistema local se puede ejecutar con `CI=1` tras `npx playwright install chromium`. No son pruebas de Safari/iPhone ni de TalkBack/VoiceOver.

No ejecutar `mobile:sync` o `mobile:typecheck` al mismo tiempo que una exportación: comparten recursos generados. La sincronización pública excluye los cuatro datasets sintéticos del bundle; una sincronización interna posterior los restituye para desarrollar. Los scripts de sincronización leen variables del proceso; al usar archivos `.env` para Expo, exportar también el canal en la terminal de sincronización. Los nombres de variables no son secretos. No publicar `dist-citizen-test` como versión de la app.

## Guion de aceptación física y usabilidad

Registrar SHA, fecha, canal, naturaleza de datos, modelo/OS, versión Expo Go/build, red, persona y evidencia. Completar también [H08/H10](H08_H10_PHYSICAL.md). No marcar «aprobado» si falta dispositivo o solo hay exportación.

1. Leer nivel, amenaza, horizonte, fuente, referencia, cobertura y vigencia sin abrir detalles. Distinguir reconstrucción histórica de condiciones actuales y gris de seguridad. Elegir otra zona por mapa y por lista.
2. Inicio → explicación → cambiar amenaza/horizonte → comprobar «otra selección». Guardar/renombrar/eliminar favorita y revisar el alcance parcial de su resumen.
3. Reportar → Nuevo reporte → situación → ubicación manual o GPS → confirmar → descripción → volver → comprobar borrador → enviar a entorno aislado → comprobar recibo pendiente de moderación, no publicación inmediata.
4. GPS denegado, lento y fuera de provincia: salida manual; abandonar el paso/pantalla no deja una posición tardía que cambie la selección. No hay seguimiento de fondo.
5. Cortar/reponer red y regresar del segundo plano: error sin falsa confirmación, contexto correcto, recuperación y fechas originales. Usar integración automatizada para simular respuesta perdida después de guardar.
6. Android con TalkBack, iPhone con VoiceOver y texto ampliado: navegación, foco, lectura de gris/parcial y formulario completos. Web con teclado y zoom 200 %. Usar alternativa de lista y ocultar visor cartográfico.
7. Público sin herramientas, modo demo ni respaldo automático. Entrar a gestión requiere sesión; no llamar al 911 durante pruebas.

Probar además tres tareas con 3–5 personas ajenas al desarrollo: interpretar una zona, encontrar/enviar un reporte y guardar una favorita. Anotar ayuda necesaria y confusiones, sin extrapolar porcentajes a toda la población.

| Aceptación | Resultado | Evidencia / siguiente acción |
| --- | --- | --- |
| Android físico + TalkBack/texto/GPS | Pendiente | Equipo: indicar modelo, OS y resultado por recorrido |
| iPhone físico + VoiceOver/texto/GPS | Pendiente | Equipo: indicar modelo, OS y resultado por recorrido |
| Web automatizada estrecha/teclado/zoom | Ver entrega | No equivale a lector físico ni Safari |
| Carga y rendimiento físico | Pendiente | Medir en el dispositivo; benchmark Node no basta |
| 3–5 participantes externos | Pendiente | Registrar tareas, observaciones y ajustes |

## Continuar sin perder el contexto

Leer el [plan](../project/milestones/33-experiencia-ciudadana-plan.md), la [decisión de canales](../decisions/0007-canales-ciudadanos.md) y la [entrega](../project/milestones/33-experiencia-ciudadana-entrega.md). Las pruebas están identificadas por CAN/DAT/REP/SEC/NAV/MAP/A11Y/REG. Un cambio posterior debe actualizar la evidencia afectada. Este hito no activa Gemini, fotos, push, rutas ni servicios cloud.
