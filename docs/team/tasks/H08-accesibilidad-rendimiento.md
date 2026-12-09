# H08 · Accesibilidad y rendimiento en Android e iOS

**Responsable previsto:** [@HenryPaul11](https://github.com/HenryPaul11), Henry. **Rama de implementación sugerida:** `feat/h08-accesibilidad-rendimiento`. **Base y destino del PR:** `dev`.

## Problema y resultado esperado

H07 cerró la recepción y consulta de reportes, separación de modos, desconexión, recuperación y regreso desde segundo plano. El usuario confirmó esos recorridos en Android e iPhone. Falta comprobar que las cinco pestañas se puedan usar con lector de pantalla y texto ampliado, y que el mapa y el listado mantengan una interacción fluida al acumular reportes.

Este hito debe entregar correcciones concretas de accesibilidad y rendimiento, una comparación antes/después y un traspaso reproducible. No basta con aprobar TypeScript ni exportar los bundles. No se certifica compatibilidad con todos los dispositivos ni conformidad WCAG completa.

## Referencias obligatorias

- [Aceptación H07](https://github.com/romcode15/ecohack-vigia/blob/dev/docs/project/milestones/H07-aceptacion-funcional-local.md).
- [Reglas de diseño móvil](https://github.com/romcode15/ecohack-vigia/blob/dev/docs/design/mobile-ux-design.md) y [aplicación a Vigía](https://github.com/romcode15/ecohack-vigia/blob/dev/docs/design/README.md).
- [Guía móvil](https://github.com/romcode15/ecohack-vigia/blob/dev/docs/team/MOBILE_DEMO.md), [backend local](https://github.com/romcode15/ecohack-vigia/blob/dev/apps/api/README.md) y [plantilla de traspaso](https://github.com/romcode15/ecohack-vigia/blob/dev/docs/team/HANDOFF_TEMPLATE.md).
- [Accesibilidad de React Native](https://reactnative.dev/docs/accessibility) y [rendimiento](https://reactnative.dev/docs/performance). Consultar las API correspondientes a React Native 0.88 usado por el proyecto.
- [Contraste de texto WCAG 2.2](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) y [tamaño de objetivos web](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html). Los píxeles CSS del criterio web no se equiparan a unidades nativas.

## Alcance y límites

Revisar Mapa, Favoritas, Consultar, Reportar y Avisos en Android e iOS, incluyendo estados inicial, carga, vacío, error, sin conexión, éxito comprobado, gris y vencimiento. Conservar las diferencias entre prevención, reportes y demostración.

No incluye Supabase, Vercel, despliegues, API de IA, fotos, nuevos permisos, emisión de notificaciones, revisión de incidentes ni ajustes del motor. No actualizar Expo, React Native o el contrato territorial como parte de una optimización sin justificarlo y coordinarlo previamente. El piloto preventivo continúa en el Damas; los reportes conservan su alcance provincial.

## 1. Preparación y línea base

- [ ] Crear la rama desde `dev` actualizado y registrar el commit evaluado. Conservar cualquier trabajo local antes de cambiar de rama.
- [ ] Instalar dependencias conforme a los README y ejecutar `mobile:sync` y `mobile:typecheck`.
- [ ] Registrar al menos un Android y un iPhone disponibles: modelo, sistema, versión de Expo Go o compilación, SDK, tipo de build y configuración de red. Indicar limitaciones si falta un dispositivo; no marcarlo aprobado.
- [ ] Repetir los recorridos H07 como punto de partida, solo con reportes de Demostración.
- [ ] Crear `docs/project/milestones/H08-accesibilidad-rendimiento.md` con una matriz por pantalla y dispositivo. Cada fila debe indicar problema, reproducción, impacto, propuesta y evidencia.
- [ ] Medir antes de optimizar, manteniendo iguales dispositivo, datos, build y condiciones de red en la comparación. Separar tiempo de red, renderizado y carga de teselas.

## 2. Componentes compartidos y accesibilidad

Empezar por `apps/mobile/src/components/ui.tsx`, `src/theme/`, la navegación en `app/(tabs)/` y los formularios. Corregir los componentes comunes antes de duplicar soluciones por pantalla.

- [ ] Revisar orden de lectura, encabezados, `accessibilityLabel`, roles, ayudas y estados seleccionado/deshabilitado con **TalkBack** y **VoiceOver**. Evitar agrupaciones que oculten botones hijos o lecturas duplicadas de iconos y texto.
- [ ] Hacer identificables los selectores de amenaza, horizonte, modo de reportes y categoría. El lector debe anunciar selección y cambios de contexto.
- [ ] Asociar etiquetas a campos, explicar errores junto al campo y hacer reconocibles carga, error y confirmación. Anunciar los resultados importantes sin repetir cada actualización del reloj o del sondeo.
- [ ] Probar tamaño de texto normal, aproximadamente 200 % y el máximo disponible en cada teléfono. Conservar contenido esencial y acceso a acciones mediante ajuste y desplazamiento; no resolver recortes desactivando el escalado.
- [ ] Verificar contraste de texto: 4.5:1 como referencia para texto normal y 3:1 para texto grande, registrando los pares medidos y las excepciones pertinentes. Comprobar también estados deshabilitados, foco, etiquetas y fichas.
- [ ] Adoptar como objetivo interno zonas táctiles de al menos 48 unidades lógicas de React Native en las acciones principales. Medir botones, pestañas, selectores y controles de mapas; usar espacio o `hitSlop` sin crear solapamientos ambiguos. Este objetivo no equivale a declarar cumplimiento de un criterio web.
- [ ] Mantener texto además de color para niveles, gris, cobertura parcial y categorías. Nunca transformar gris o error de red en nivel bajo.
- [ ] Probar áreas seguras, teclado abierto, navegación atrás y movimiento reducido. Consultar `AccessibilityInfo` cuando una animación o anuncio lo requiera; no añadir animación innecesaria.

## 3. Mapas y alternativa accesible

Revisar `features/risk/RiskMap.tsx`, `RiskMap.web.tsx`, `map-document.ts`, `CellCard.tsx` y los equivalentes `features/reports/ReportMap*` y `report-map-document.ts`.

- [ ] Comprobar que un usuario de lector pueda seleccionar una zona, conocer su contexto y volver a los controles de la app sin quedar atrapado en WebView/iframe.
- [ ] Ofrecer una alternativa nativa de selección y consulta que no dependa de tocar una geometría. Reutilizar el listado de zonas, la ficha y la selección por coordenadas cuando sirvan; no exigir GPS ni geocodificar con IA. No usar solo identificadores H3 sin una explicación comprensible.
- [ ] Verificar equivalencia entre selección accesible y selección cartográfica: misma zona, amenaza, horizonte, fechas, procedencia y estado. Conservar el contexto al filtrar o cambiar de pestaña.
- [ ] Mantener visible que los símbolos de reportes representan categorías y recepción pendiente de revisión; no son niveles preventivos ni incidentes confirmados.
- [ ] Manejar fallo de teselas conservando zonas y fichas. Medir por separado el fondo OSM; no atribuir al motor una latencia de internet.

## 4. Rendimiento del mapa, listado y actualizaciones

Revisar primero `features/reports/ReportScreen.tsx`, `state/AppProvider.tsx`, `state/useForegroundRefresh.ts` y los documentos del mapa. Son puntos de inspección, no fallos de rendimiento ya demostrados.

- [ ] Preparar conjuntos sintéticos deterministas de 10, 100, 500 y 1 000 reportes, distribuidos en varias zonas y categorías. Usar transporte simulado o una base temporal aislada; mantener `data_mode: demonstration`. No sembrarlos en la base que usa el equipo durante la demostración ni copiar descripciones reales.
- [ ] Medir primera presentación, filtrado, selección de zona, scroll, cambio de amenaza/horizonte y actualización. Separar primer arranque de arranque caliente y usar varias repeticiones; registrar mediana y p95 cuando la muestra lo permita.
- [ ] Revisar la lista actual dentro de `ScrollView`. Si las mediciones muestran costo de montar todas las tarjetas, usar `FlatList`/`SectionList` u otra solución con virtualización, claves por `report_id` y paginación conservada. Evitar listas virtualizadas anidadas dentro de otro scroll vertical.
- [ ] Revisar los mensajes del mapa: actualmente transportan el territorio y reconstruyen capas. Evaluar inicializar geometría estática una vez, actualizar selección y símbolos por identificadores y enviar solo los cambios necesarios. Conservar validación de mensajes y escape de contenido.
- [ ] Reutilizar `display_point`, geometrías y búsquedas por celda; evitar recalcular límites o recorrer todas las zonas para cada tarjeta/render si el perfilador muestra que es relevante. Aplicar memoización solo con una dependencia estable y una medición que la justifique.
- [ ] Mantener posición y zoom del mapa al sondear, actualizar o cargar otra página. Cambiar de selección puede centrarla; una actualización rutinaria no debe quitar el lugar que explora el usuario.
- [ ] Comprobar desmontaje y limpieza de temporizadores, listeners y solicitudes. No introducir sondeo adicional en segundo plano, respuestas fuera de orden ni reinicios de vigencia al reconectar.

### Presupuesto inicial de rendimiento

Antes de optimizar, registrar en H08 el dispositivo de referencia, la línea base y los límites acordados. Como propuesta inicial de proyecto: respuesta visual de selección/filtro p95 menor o igual a 300 ms y presentación caliente del mapa/listado de 100 reportes menor o igual a 3 s, excluyendo red y teselas. Con 1 000 reportes, comprobar paginación, desplazamiento y actualización sin bloqueo interactivo sostenido mayor a 1 s ni crecimiento de memoria sin estabilización tras diez ciclos.

Estos valores son objetivos de ingeniería propuestos, no resultados medidos ni garantías de producción. Si el entorno exige modificarlos, justificar y registrar el presupuesto antes de comparar optimizaciones, con revisión del líder. En Expo Go o builds de desarrollo, documentar el costo de ese entorno. La evaluación de una build de producción tendrá su evidencia propia cuando esté disponible; no comparar directamente sus cifras con una build distinta.

## 5. Validación y regresiones

```powershell
npm.cmd test
npm.cmd run test:mobile-network
npm.cmd run mobile:typecheck
npm.cmd run mobile:export:web
npm.cmd run mobile:export:android
```

Si cambia un contrato o comportamiento compartido con backend, ejecutar además `npm.cmd run api:test:geo`. `npm.cmd run api:check:v1` comprueba el recorrido HTTP aislado; necesita el puerto 8001 libre y nunca debe cerrar servicios ajenos para obtenerlo.

- [ ] Repetir H07 en Android e iPhone después de los cambios: envío y listado de demostración, filtros, separación de modos, pérdida de red, recuperación y regreso de segundo plano.
- [ ] Probar H3 gris/parcial y captura vencida, listado vacío, fallo del backend y respuesta inválida. Conservar fuente, fechas y motivo del respaldo demo.
- [ ] Probar cambio rápido de amenaza, horizonte, modo y filtros, incluida una respuesta tardía de la selección anterior.
- [ ] Añadir regresiones solo para fallos relevantes encontrados, como selección incorrecta, pérdida de contexto, paginación duplicada o actualización fuera de orden. Evitar snapshots cosméticos y pruebas que solo repitan la implementación.

## 6. Entregables y criterios para cerrar

- [ ] PR desde `feat/h08-accesibilidad-rendimiento` hacia `dev`, enlazando este issue y describiendo el problema concreto y el comportamiento final.
- [ ] Matriz de cinco pestañas por Android/iOS con TalkBack/VoiceOver, texto ampliado, foco, teclado, zonas táctiles y contraste. Cada comprobación indica **cumple**, **pendiente** o **no aplica**, con evidencia.
- [ ] Al menos un recorrido completo de consulta preventiva y otro de recepción/consulta de reporte de demostración realizables con lector, sin depender exclusivamente del mapa.
- [ ] Tabla antes/después por carga y dispositivo, con tiempos, condiciones, tamaño de muestra y limitaciones. Cumplir el presupuesto registrado o documentar los bloqueos pendientes con tareas vinculadas antes de acordar el cierre.
- [ ] Evidencia reproducible en `docs/project/milestones/H08-accesibilidad-rendimiento.md` y, si corresponde, `data/evidence/mobile-ux/`, usando solo datos sintéticos y capturas sin información personal. No subir videos grandes, credenciales, bases de usuario ni ubicaciones exactas.
- [ ] Pruebas y exportaciones pertinentes aprobadas, sin perder los recorridos H07. Una exportación Android es un bundle, no prueba de instalación de un APK.
- [ ] Actualizar `docs/project/STATUS.md`, las guías afectadas y el checklist de `docs/team/HANDOFF_TEMPLATE.md`. El líder revisa el PR antes de integrar.

## Orden recomendado de trabajo

1. Registrar línea base y barreras de acceso por pantalla.
2. Corregir componentes comunes y alternativa accesible de mapas.
3. Optimizar los costos demostrados por mediciones, empezando por reportes y transferencia de geometría.
4. Repetir los recorridos físicos y automáticos, comparar resultados y entregar el PR con documentación.
