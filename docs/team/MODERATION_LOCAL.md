# Continuar usuarios y moderación en local

La app ciudadana tiene Inicio, Reportar y Mis zonas. El personal utiliza un panel web separado, desde Mis zonas → Acceso para personal de moderación. Los reportes ciudadanos siguen sin cuenta. El [issue 33](CITIZEN_LOCAL.md) separa canales; no cambia roles, esquema ni configuración pendiente de Gemini.

## Actualizar y preparar

1. Preparar o actualizar desde `dev` siguiendo [LOCAL_SETUP](LOCAL_SETUP.md), incluidas las dependencias `geo` y `postgres` cuando se usa el motor. La ubicación del reporte utiliza `expo-location`, sin seguimiento en segundo plano.
2. Con PostgreSQL local activo, [respaldar antes de migrar](BACKUP_LOCAL.md). `api:db:migrate -- --dry-run` muestra lo que falta en **esa base**: actualmente debe completarse hasta `0003`; una base 0002 muestra solo 0003 y una ya actualizada no muestra pendientes. `api:db:migrate` aplica los archivos que faltan. No borrar `data/runtime` ni recrear el cluster. Para SQLite el esquema 5 agrega tablas al iniciar sin aprobar registros anteriores.
3. Solo si todavía no existe administrador, crearlo con el comando interactivo siguiente. La contraseña se escribe oculta, dos veces, entre 12 y 128 caracteres. No tiene valor predeterminado, no va en la URL ni en el front.

```powershell
npm.cmd run api:admin:create -- --username admin
```

La primera cuenta administra; el panel solo crea moderadores. Si ya existe administrador, el comando lo rechaza. Guardar la contraseña en un gestor personal; no publicarla en issues, capturas ni archivos del repo. No hay recuperación por correo en esta entrega.

4. Reiniciar la API con el código nuevo después de migrar. El motor puede continuar en su terminal independiente como antes.

```powershell
npm.cmd run api:serve -- --host 0.0.0.0
```

En la computadora, abrir `http://127.0.0.1:8000/admin`; en teléfono de la misma red, usar la IP LAN. El botón de Favoritas usa el servidor principal configurado, nunca el respaldo del mapa. Este panel es para pruebas locales; no compartir el servidor HTTP fuera de la red de confianza. Una sesión dura ocho horas; cerrar sesión elimina el acceso. Al desactivar o reactivar un moderador se invalidan sus sesiones anteriores.

## Recorrido del equipo

1. Ingresar como Administrador y crear un Moderador. Comprobar que este puede revisar y que no aparece la sección de gestión de cuentas en su sesión.
2. Para prácticas usar **Demostración** y conservar esa etiqueta. Los reportes reales solo se usan cuando corresponden a declaraciones reales: no inventar incidentes en la base de desarrollo para probar publicación. El comando HTTP aislado de abajo cubre pruebas sintéticas de modo real sin contaminar esa base.
3. En el panel seleccionar pendientes/real o demostración según corresponda. Leer descripción, categoría, zona y fechas; escribir motivo antes de aprobar, rechazar o retirar. El historial identifica al revisor y conserva las decisiones. Una aprobación de contenido no confirma el hecho.
4. Revisar en el cliente que una publicación real aprobada aparece como contenido permitido, con el hecho sin verificar. Pendientes, rechazados y retirados no están en el listado público real. Las descripciones se mantienen privadas; el mapa muestra metadatos.
5. Con dos sesiones, intentar decidir la misma versión: la segunda debe pedir actualizar. Desactivar un moderador y comprobar que pierde el acceso. Volver a iniciar después de una desactivación requiere reactivar la cuenta primero.
6. Reportar → Usar mi ubicación: aceptar/denegar permiso, confirmar propuesta, corregirla tocando el mapa/lista y probar fuera de la provincia. No enviar hasta confirmar. Verificar también teclado, texto ampliado y lector; registrar teléfono/OS/Expo/commit y resultados. Son pruebas físicas pendientes de equipo, no aprobadas por una exportación.

En navegador la ubicación depende del contexto seguro permitido por el navegador; una URL HTTP LAN puede impedirla. El usuario conserva mapa/lista como alternativa. Expo Go puede mostrar su propio nombre al solicitar permiso; las descripciones propias de la app se aplican en una compilación que incluya su configuración. No se solicita permiso al abrir la app ni se guarda un recorrido.

## Gemini queda listo para configurar después

Sin configuración, los reportes reales esperan revisión humana. No se activa un modelo ficticio como respaldo. El líder eligió dejar la clave para una fase posterior.

Cuando se autorice la prueba real, definir únicamente en `apps/api/.env.local` `GEMINI_API_KEY` y `VIGIA_GEMINI_MODEL`, con un modelo disponible en la cuenta y compatible con `generateContent`/JSON estructurado. No usar variables `EXPO_PUBLIC_*` para claves. Reiniciar el worker si cambian.

```powershell
npm.cmd run api:moderate -- --limit 20
# Opcional, proceso separado que revisa lotes cada 30 segundos:
npm.cmd run api:moderate -- --watch --limit 20
```

Solo se envían categoría y texto al proveedor; no identidad, zona, coordenadas, sesión de gestor ni acceso SQL. Puede haber datos personales dentro del texto ciudadano: la configuración real requiere revisar el tratamiento del proveedor e informar ese procesamiento. Fotografías todavía no se reciben.

El worker registra `approved`, `pending` o `rejected` según resultado válido; conserva motivos enumerados y procedencia. Un fallo deja pendiente. La etiqueta "Gemini" indica moderación de contenido, no verificación del incidente. La revisión humana puede cambiar cualquier decisión y bloquea sobrescrituras automáticas. Los casos ambiguos se evalúan con el equipo antes de ajustar la política; no bajar umbrales para conseguir publicaciones en una demostración.

Referencias consultadas para la integración: [generateContent](https://aistudio.google.com/api-reference/generate-content), [salida estructurada](https://aistudio.google.com/docs/structured-output), [Expo Location](https://docs.expo.dev/versions/latest/sdk/location/).

## Contrato y comprobaciones

- Público: `POST /api/v1/reports` conserva recibo e idempotencia, con `publication_status`; `GET /api/v1/reports?data_mode=real` solo devuelve aprobados.
- Gestión: `/api/v1/staff/login`, `/me`, `/logout`, `/users`, `/users/{id}/active`, `/reports`, `/reports/{id}/decision`, `/reports/{id}/audit`. Login por JSON; escrituras autenticadas con cookie y `X-Vigia-CSRF` obtenido de login/me. Las cuentas se crean sin parámetro de rol: siempre Moderador.
- Las listas privadas muestran hasta 100 elementos por selección en esta versión; aprobar/rechazar pendientes los retira de esa selección. Búsqueda y paginación de archivo de moderación quedan como mejora antes de grandes volúmenes operativos.
- `publication_status` se exporta también en el dataset privado de declaraciones de H09. No se exportan cuentas, sesiones ni auditoría al dataset público. Importar SQLite v3/v4/v5 conserva declaraciones, sin trasladar credenciales, sesiones ni aprobaciones de otro sistema.

```powershell
npm.cmd run api:lint
npm.cmd run api:test:geo
npm.cmd run api:check:moderation
npm.cmd run test:moderation-mobile
npm.cmd run mobile:typecheck
```

Las pruebas PostgreSQL necesitan una base exclusiva `vigia_test*` en `VIGIA_TEST_DATABASE_URL`; nunca apuntar las pruebas a `vigia_dev`. El recorrido HTTP crea SQLite y contraseñas aleatorias solo en `tmp/`, se apaga al terminar y guarda un resultado sin secretos. Es cliente HTTP simulado, no teléfono físico. Las pruebas Gemini usan transporte controlado: no prueban calidad de clasificación ni conectividad real al proveedor.
