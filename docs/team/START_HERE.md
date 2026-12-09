# Continuar el front de Vigía

El [hito de usuarios y moderación](MODERATION_LOCAL.md) añade el panel privado de gestión y la propuesta de ubicación del reporte. Las publicaciones reales se filtran por aprobación; conservar recibo, modo y estado sin afirmar que el hecho fue verificado. Gemini queda para configuración posterior y las fotos siguen pendientes.

La app tiene cinco pestañas y permite trabajar con ejemplos incluidos o con FastAPI local. Para modificar estilos sin backend se puede mantener **Ejemplos incluidos** en Favoritas. Para comprobar recepción y consulta de reportes o el motor, seguir los comandos del [backend](../../apps/api/README.md) y el [traspaso de integración H06](../project/milestones/H06-integracion-local-v1.md). Para abrir en un celular, seguir [MOBILE_DEMO.md](MOBILE_DEMO.md).

La guía contempla navegador móvil y [Expo Go con SDK 58](MOBILE_DEMO.md#abrir-con-expo-go). El usuario confirmó visualización, reportes, filtros, desconexión, recuperación y regreso de segundo plano en Android e iPhone. [H07](../project/milestones/H07-aceptacion-funcional-local.md) registra esa aceptación básica. Lectores de pantalla, texto ampliado y rendimiento con carga conservan su revisión pendiente.

## Dónde trabajar

| Trabajo | Archivos en `apps/mobile/` |
| --- | --- |
| Navegación inferior | `app/(tabs)/_layout.tsx` |
| Mapa y ficha de zona | `src/features/risk/` |
| Pantalla de avisos | `src/features/alerts/` |
| Mapa provincial y formulario de reportes | `src/features/reports/` |
| Consulta guiada | `src/features/assistant/` |
| Favoritas | `src/features/favorites/` |
| Estilos y elementos compartidos | `src/theme/` y `src/components/ui.tsx` |
| Lectura de datos | `src/services/risk-repository.ts` |
| Estado entre pantallas | `src/state/AppProvider.tsx` |

Las carpetas `components/` y `constants/` de la raíz móvil conservan auxiliares de la plantilla Expo. El desarrollo principal de Vigía utiliza los módulos de `src/`.

## Datos de demostración

Para compartir capturas y resultados reales del motor entre integrantes, utilizar el [dataset público del piloto](../../data/datasets/pilot/README.md). `dataset:add` actualiza sus tablas locales y agrupa repeticiones; el PR debe incluir también los originales seleccionados. GitHub comprueba la integridad, pero no sincroniza archivos que solo existan en otra computadora.

Los cuatro archivos de `fixtures/risk-cells/` representan inundación y deslizamiento con horizontes de 6 y 24 horas. Cada combinación contiene seis hexágonos para explorar niveles, cobertura parcial y vencimiento. Sus fuentes e índices están marcados como sintéticos.

`npm run mobile:sync` valida los originales y genera las copias de uso interno y los recursos de Leaflet. Los archivos en `apps/mobile/src/generated/` se reemplazan en cada sincronización. Cualquier modificación de los mocks se realizará en sus archivos originales y respetará el contrato. [Contrato GeoJSON](../contracts/risk-cells-v0.1.md)

La interfaz utiliza un repositorio común conectado a FastAPI. El cálculo preventivo corresponde al servidor. El mapa preventivo puede usar un respaldo demo; Reportar conserva siempre el servidor configurado en Favoritas. Las pruebas ciudadanas se hacen en modo Demostración y las capturas para el jurado deben conservar esa etiqueta.

## Comprobar los cambios

```sh
npm run validate
npm test
npm run mobile:typecheck
npm run demo
```

La revisión de diseño seguirá las [reglas completas de UX/UI](../design/mobile-ux-design.md), [su aplicación](../design/README.md) y la [plantilla de traspaso](HANDOFF_TEMPLATE.md). Se registrará el dispositivo y el recorrido comprobado.

Antes de compartir cambios, se recorrerán las cinco pestañas, se cambiará amenaza y horizonte, se guardará y eliminará una favorita y se comprobará que una respuesta anterior conserve su zona. También se revisarán el texto ampliado, la legibilidad y las superficies táctiles.
