# Caminata de regeneración · visor local

Capa opcional del menú **Actividad territorial** del mapa de Tecámac, habilitada en el tablero y en la vista SP. El itinerario es municipal; los polígonos SP siguen limitados al sector del usuario. No consulta ni escribe ciudadanía, asignaciones, credenciales ni otras actividades. Al cerrar la capa se recuperan los filtros territoriales previos.

Los 30 puntos originales se conservan. Centro tiene cuatro referencias (10a La Legua, 10b Av. 5 de Mayo / La Principal, 10c kiosco, 10d La Nopalera), por lo que se dibujan 33 referencias. Todas son puntos de paso: **0 minutos de estancia**, sin agregar comida ni descansos al tiempo en movimiento.

## Opciones del recorrido

- **Todo a pie:** geometría peatonal del visor investigado previamente; 57.66 km, unos 16 h 28 min a 3.5 km/h.
- **Mixto sugerido:** reemplaza únicamente las seis conexiones peatonales de más de 3 km por rutas vehiculares calculadas independientemente. El siguiente tramo más largo mide 2.47 km y permanece a pie. Las líneas a pie son guinda continuas; las vehiculares son azules discontinuas.
- **Dos días a pie:** conserva todos los tramos peatonales y divide la duración en el punto existente más cercano a la mitad, sin partir el conjunto de referencias del Centro. Día 1 en guinda y día 2 en verde petróleo. El mismo punto cierra el primer día y abre el segundo; ningún tramo se omite ni se cuenta dos veces.

Con la geometría original y salida propuesta a las **08:00** en ambas jornadas:

| Jornada | Inicio | Fin | Caminata | Llegada estimada |
|---|---|---|---:|---:|
| Día 1 · Norte | San Juan Pueblo Nuevo | San Mateo Tecalco | 8 h 06 min | 16:06 |
| Día 2 · Centro y sur | San Mateo Tecalco | Parque Lineal | 8 h 22 min | 16:22 |

La diferencia es de 16 minutos. Este reparto equilibra tiempo en movimiento, no número de referencias. Las horas de salida pueden ajustarse por jornada; también se muestran horas de llegada en los planes de un día. Si una llegada pasa medianoche, aparece `(+1 día)`. No se añaden descansos ni estancias automáticamente.

Los botones **Ambos días / Día 1 / Día 2** aparecen únicamente en la opción de dos días. El filtro comparte una única vista derivada para el mapa y el panel: puntos, tramos, totales, horarios y navegación anterior/siguiente corresponden a la jornada elegida. Al cambiar de día se limpia el punto seleccionado y se encuadra la jornada completa. **Ver jornada** recupera ese encuadre sin quitar el filtro. El punto compartido San Mateo Tecalco aparece en ambas jornadas con su papel de cierre o inicio. Los horarios mantienen el índice del día real, incluso al mostrar solamente el segundo.

| Desde | Hasta | A pie original | Ruta en auto | Auto estimado* |
|---|---|---:|---:|---:|
| San Juan Pueblo Nuevo | Xolox | 3.04 km / 52 min | 2.78 km | 8 min |
| Reyes Acozac | San Pedro Pozohuacán | 3.40 km / 58 min | 3.56 km | 11 min |
| San Jerónimo | Rancho La Luz | 3.70 km / 63 min | 5.85 km | 18 min |
| Villa del Real | Ozumbilla | 4.40 km / 75 min | 5.56 km | 17 min |
| San Pedro Atzompa | Ojo de Agua | 3.28 km / 56 min | 3.32 km | 10 min |
| Urbi | Jardines | 3.22 km / 55 min | 3.34 km | 10 min |

\* Máximo entre la duración de OSRM y la distancia vehicular a 20 km/h; valores redondeados aquí. El cálculo conserva decimales y agrega aproximadamente 4 minutos de enlaces peatonales cortos entre las referencias y el acceso vial. Cada desplazamiento a dicho acceso es inferior a 38 m; es una aproximación por distancia, no una banqueta verificada. La suma mixta es aproximadamente **11 h 45 min en movimiento**: 10 h 32 min a pie y 1 h 13 min en vehículo. No incluye tráfico, abordaje, espera, estacionamiento ni descansos.

La opción mixta requiere transporte para todo el grupo en cada conexión. Sigue siendo una jornada extensa; la cartografía no verifica accesibilidad ni seguridad. Confirmar en campo los accesos a Rancho La Luz, Haciendas del Bosque y el cruce de Plan de San Luis. Haciendas conserva una referencia aproximada del conjunto, y Parque Lineal un acceso propuesto. No se han cambiado las referencias aceptadas por el usuario.

## Procedencia y mantenimiento

- Trayecto peatonal: recorrido del visor público investigado sobre OpenStreetMap, conservado en `src/data/caminataRegeneracion.json`.
- Trayectos vehiculares: respuestas del [servicio OSRM con perfil automóvil](https://routing.openstreetmap.de/), consultadas el 30 de noviembre de 2026; geometrías, vías y metodología en `src/data/caminataRegeneracionAuto.json`. Todas las instrucciones obtenidas corresponden a modo `driving`; no se reutilizan senderos peatonales como rutas de auto.
- [Documentación de OSRM](https://project-osrm.org/docs/v5.24.0/api/#route-service) y [atribución OpenStreetMap](https://www.openstreetmap.org/copyright).
- Referencias de plazas: [ubicaciones municipales](https://tecamac.gob.mx/docs/2025/Homepage/UBICACIONES%20CASILLAS.pdf), más las referencias del visor confirmadas por el usuario.

Las tres opciones funcionan inicialmente con archivos locales. No consultan rutas al abrir la capa. Los tiempos se derivan de los tramos en `src/utils/caminataRegeneracion.js`; el panel y el mapa reciben el mismo plan para evitar diferencias entre geometría, modo y duración.

## Ajustes del planificador

El tablero permite editar el nombre, referencia y coordenadas de un punto. El marcador ámbar es un borrador arrastrable: los cambios se aplican al pulsar **Guardar**, y **Cancelar** conserva el itinerario anterior. La vista de consulta y la vista SP no habilitan edición de ubicaciones. Los horarios son configuraciones de la vista.

Cambiar solo un texto no necesita internet. Al guardar una nueva ubicación se recalculan únicamente sus conexiones vecinas a pie y, cuando corresponda, en auto, usando los perfiles separados de OSRM / FOSSGIS. Se envían solo coordenadas públicas del recorrido, sin nombres ni datos de ciudadanía. Se respeta el [límite del servicio de una petición por segundo](https://routing.openstreetmap.de/about.html). Se valida geometría, modo de transporte y proximidad a la calle; si cualquier tramo falla se conserva todo el recorrido anterior. El servicio tiene un límite de espera de 30 segundos. Los pequeños accesos entre el punto y la calle son aproximaciones cartográficas y se incluyen en tiempo y distancia.

Los ajustes se conservan únicamente en este navegador (`mgapp:caminata-planner:v1`), no en Supabase, MongoDB ni Git. Se puede restaurar el trazado original desde el panel. Mover un punto actualiza las tres propuestas y vuelve a equilibrar las dos jornadas; cambiar solo un horario no recalcula geometrías ni desplaza la cámara.

## Fichas de puntos y enlaces externos

Al seleccionar una referencia se muestra un croquis SVG de sus tramos vecinos guardados, su referencia de encuentro, calidad cartográfica y coordenadas. El croquis es un esquema del recorrido real, **no una fotografía**. No se añaden imágenes de lugares distintos ni se presenta una foto como verificada sin fuente.

**Abrir en Google Maps** y **Copiar enlace** se generan directamente de la latitud y longitud actuales con [Maps URLs](https://developers.google.com/maps/documentation/urls/guide), sin SDK, claves ni consultas a la API de Google. El visor permanece en Leaflet. Durante un arrastre o edición manual, la ficha utiliza las coordenadas del borrador y las identifica como no guardadas. Cancelar restaura el enlace anterior; guardar conserva el nuevo. Con coordenadas incompletas no se genera un enlace. Si el navegador deniega el portapapeles, se muestra el texto para copiarlo manualmente.

La ficha ofrece **Street View**, ligado también a las coordenadas, y una búsqueda de **lugar y fotos** por nombre/referencia. Esa búsqueda es distinta al pin exacto y debe verificarse, especialmente después de moverlo. Los enlaces por coordenadas no garantizan una ficha comercial ni fotografías, y Street View depende de la cobertura disponible. No se descargan ni incrustan fotos de Google.
