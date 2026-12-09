# H10 · Plan de aceptación local integrado

Registrado el 9 de diciembre de 2026, antes de ejecutar la aceptación integrada. Base: `7a37327` (H09 local). El modelo, parámetros, umbrales e inventario no cambian. La referencia espacial correcta es H3 r8; r10 en el protocolo v1.0 era un error documental.

## Tres ciclos consecutivos de ejecución en reconstrucción

Se recorrerán secuencialmente tres capturas reales ya conservadas, con referencias `2026-12-09T01:00Z`, `03:00Z` y `14:00Z`. Para cada una se verifica la captura, se recalculan las cuatro capas y se publica mediante el worker PostgreSQL de H09 en una base de aceptación nueva. Se registran referencia, recuperación de fuente, cálculo/publicación reales, calidad y disponibilidad bajo reloj de reproducción.

Son tres ejecuciones consecutivas del entorno local, **no tres horas contiguas observadas en vivo**. Las referencias no son adyacentes y la disponibilidad a la hora histórica sigue sin acreditarse. No se trasladan resultados a la base de desarrollo ni se usa esa prueba para afirmar capacidad predictiva. La observación de un programador remoto permanece fuera del alcance local acordado.

El programa debe rechazar una base no local o cuyo nombre no empiece por `vigia_test_h10_`, y rechazar tablas con datos previos. No borra esquemas ni bases. Conservará objetos bajo una ruta de aceptación propia y evidencias con hashes.

## Fallos y recuperación

- Inyectar una fuente caída antes del segundo ciclo, sin interrumpir servicios reales.
- Comprobar que un reintento del ciclo publicado no vuelve a ejecutar el productor.
- Comprobar indisponibilidad al llegar al límite de vigencia, sin renovar fechas ni sustituir por demostración.
- Repetir las regresiones de fuente/solicitud lenta, entrada incompleta, objeto ausente, error de almacenamiento, concurrencia y contratos. Son fallos controlados; las pruebas físicas se registran por separado.

## Evidencia histórica

Reproducir el caso del catálogo `recapture-1` y comparar el reporte conservado, con la misma máscara y referencia de lluvia sola. Cero incidentes admisibles y cero episodios independientes impiden calcular aciertos, precisión o anticipación. Se mantiene la salida descriptiva del protocolo, sin ajustar umbrales al mirar el resultado.

## Aceptación física y cierre

El líder eligió incluir la aceptación física ahora: el equipo probará y confirmará Android/iPhone antes del cierre. Registrar commit, dispositivo, sistema, cliente, lector, texto al 200 %, tareas realizadas y resultado. Los tests de hooks/puentes, el benchmark Node y los bundles no la sustituyen.

Después de integrar las correcciones técnicas, H09 conserva su cierre local. H08/H10 quedan listos para cerrar solo cuando se incorpore la confirmación física solicitada, con sus límites explícitos. Supabase y HTTPS continúan aplazados por la decisión 0004.
