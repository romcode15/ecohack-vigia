# Continuar el front de Vigía

Esta entrega incorpora las cinco pestañas con ejemplos sintéticos incluidos. Para ejecutar la demo en un celular se seguirá [MOBILE_DEMO.md](MOBILE_DEMO.md). Se mantendrá el modo **Ejemplos incluidos** en Favoritas durante el trabajo de pantallas.

La guía contempla navegador móvil y [Expo Go con SDK 58](MOBILE_DEMO.md#abrir-con-expo-go). La primera modalidad está comprobada por compilación y HTTP. La revisión de interacción en Expo Go desde un teléfono sigue pendiente.

## Dónde trabajar

| Trabajo | Archivos en `apps/mobile/` |
| --- | --- |
| Navegación inferior | `app/(tabs)/_layout.tsx` |
| Mapa y ficha de zona | `src/features/risk/` |
| Pantalla de avisos | `src/features/alerts/` |
| Formulario de práctica | `src/features/reports/` |
| Consulta guiada | `src/features/assistant/` |
| Favoritas | `src/features/favorites/` |
| Estilos y elementos compartidos | `src/theme/` y `src/components/ui.tsx` |
| Lectura de datos | `src/services/risk-repository.ts` |
| Estado entre pantallas | `src/state/AppProvider.tsx` |

Las carpetas `components/` y `constants/` de la raíz móvil conservan auxiliares de la plantilla Expo. El desarrollo principal de Vigía utiliza los módulos de `src/`.

## Datos de demostración

Los cuatro archivos de `fixtures/risk-cells/` representan inundación y deslizamiento con horizontes de 6 y 24 horas. Cada combinación contiene seis hexágonos para explorar niveles, cobertura parcial y vencimiento. Sus fuentes e índices están marcados como sintéticos.

`npm run mobile:sync` valida los originales y genera las copias de uso interno y los recursos de Leaflet. Los archivos en `apps/mobile/src/generated/` se reemplazan en cada sincronización. Cualquier modificación de los mocks se realizará en sus archivos originales y respetará el contrato. [Contrato GeoJSON](../contracts/risk-cells-v0.1.md)

La interfaz utiliza un repositorio común para cargar datos. Cuando se incorpore el backend se implementará y comprobará su conexión en ese punto. El cálculo preventivo corresponde al servidor.

## Comprobar los cambios

```sh
npm run validate
npm test
npm run mobile:typecheck
npm run demo
```

La revisión de diseño seguirá las [reglas completas de UX/UI](../design/mobile-ux-design.md), [su aplicación](../design/README.md) y la [plantilla de traspaso](HANDOFF_TEMPLATE.md). Se registrará el dispositivo y el recorrido comprobado.

Antes de compartir cambios, se recorrerán las cinco pestañas, se cambiará amenaza y horizonte, se guardará y eliminará una favorita y se comprobará que una respuesta anterior conserve su zona. También se revisarán el texto ampliado, la legibilidad y las superficies táctiles.
