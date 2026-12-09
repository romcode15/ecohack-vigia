# Decisión 0004 · Cierre local de H09

Fecha: 9 de diciembre de 2026. Responsable de la decisión de alcance: líder del proyecto.

Durante la implementación del cierre de H09, el líder indicó: **«todavía no usemos Supabase, todo local por ahora»**. Esta instrucción reemplaza la aceptación en nube prevista originalmente en #22 para esta entrega. No equivale a haber probado Supabase ni Vercel.

## Alcance aceptado para H09 local

- PostgreSQL en un cluster propio del proyecto y limitado a localhost, conservando SQLite para desarrollo y pruebas.
- Integridad e identidad de instantáneas bajo concurrencia; reportes con claves de envío para reintentos.
- Importación explícita, simulada por defecto y reanudable, desde SQLite v3/v4; conserva IDs, modos y fechas.
- Fuentes, capturas, ejecuciones, cuatro capas, trazas y exportaciones trazables en PostgreSQL y objetos locales.
- Publicación completa, fallo, recuperación, exclusión entre workers y vigencia original de una hora.
- Integración HTTP con el repositorio móvil real, reinicio del servidor y separación real/demostración.

## Aplazado para la preparación de H11

Supabase PostgreSQL/Storage, permisos y conectividad de ese proveedor, API HTTPS, alojamiento del cliente web, automatización remota, recepción desde redes independientes y aceptación física del despliegue. La distribución Android/web y la promoción de una versión pública se decidirán en H11. No se crean servicios, cuentas ni workflows de despliegue en esta entrega.

La aceptación física de accesibilidad de H08 y la validación científica de H10 siguen siendo trabajos independientes. H09 no los cierra ni afirma capacidad predictiva.

## Consecuencia para el seguimiento

El cierre de #22 debe indicar **H09 local** y enlazar esta decisión. Su objetivo original de nube queda aplazado, con sus criterios conservados en el issue y en la lista de pendientes de H11; no se marcarán como comprobados. El registro de H09 distingue pruebas automáticas, clientes HTTP simulados y recorridos físicos.
