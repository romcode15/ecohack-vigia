# Decisión 0005 · Integración técnica y cierre físico

Fecha: 9 de diciembre de 2026. Alcance: H08 y H10 sobre H09 local, base `7a37327`.

El líder solicitó corregir e integrar los hitos y eligió expresamente: **«Incluir la aceptación física ahora; el equipo la probará y confirmará antes del cierre»**.

Se integrará el candidato con comprobaciones técnicas aprobadas. H08 y H10 permanecerán pendientes hasta registrar la confirmación del equipo en Android e iPhone, con versión, dispositivo, lector, tamaño de texto, recorridos y carga. Las pruebas de Node, los puentes simulados y las exportaciones no sustituyen esa aceptación.

H09 conserva su cierre local conforme a la decisión 0004. Supabase, HTTPS y distribución pública quedan para despliegue. Las tres ejecuciones de H10 son reconstrucciones con referencias no contiguas; no acreditan monitorización horaria continua ni capacidad predictiva.

Se incorporan selectivamente las correcciones del mapa, textos y protocolo r8, conservando el formulario con reintentos idempotentes y el backend H09. No se fusiona el backend alternativo incompatible de la rama antigua.

El [guion de aceptación física](../team/H08_H10_PHYSICAL.md) contiene el registro a completar. Cualquier fallo relevante se corrige y se repite antes de cerrar los issues #21 y #23. Una confirmación del equipo se documentará como tal, sin presentarla como observación directa del asistente.
