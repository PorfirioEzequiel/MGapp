# Catálogo histórico de casillas de Tecámac

El módulo `/admin/defensa-voto` consulta información pública del proceso ordinario de 2024. Es independiente de Control MGS, del catálogo judicial 2025 y de los registros personales de Supabase. No realiza escrituras en bases de datos.

## Procedencia

- Fuente: [IEEM, SIGE 2024, Ubicación de casillas](https://dorganizacion.ieem.org.mx/SIGE2024/ubicacion/casillas.php).
- Consulta: 13 de noviembre de 2026.
- Tabla pública utilizada por el sitio: `POST https://dorganizacion.ieem.org.mx/SIGE2024/ubicacion/php/extraerTablaUC.php`, parámetros `MG=IDMUN&PADRE=IDMUN&ID=82`.
- Registro de procedencia, fecha y SHA-256 del HTML original: `src/data/casillasTecamac2024.json`.
- Datos guardados: sección, clave y tipo de casilla, distrito local y domicilio histórico. No se importan integrantes de mesas ni representantes.

El listado contiene 599 claves únicas de sección/casilla en 197 secciones: 197 básicas, 376 contiguas, 4 extraordinarias, 20 extraordinarias contiguas y 2 especiales. Los distritos locales 22 y 33 contienen 325 y 274 casillas, respectivamente.

La [memoria municipal del IEEM](https://www.ieem.org.mx/memoelec/2024/M/JM082_VF.pdf), página impresa 23, tiene un total inconsistente de 607. Sus componentes suman 599 y la página 94 informa 599 instaladas, coincidiendo con el listado individual. Las 24 extraordinarias del resumen incluyen las 20 extraordinarias contiguas.

## Reproducción

Descargar la respuesta pública de la tabla y convertirla, conservando la fecha real de consulta:

```sh
curl -fLsS --data 'MG=IDMUN&PADRE=IDMUN&ID=82' 'https://dorganizacion.ieem.org.mx/SIGE2024/ubicacion/php/extraerTablaUC.php' -o /tmp/casillas-tecamac-2024.html
python3 scripts/import-casillas-ieem-2024.py /tmp/casillas-tecamac-2024.html --consultado YYYY-MM-DD --salida src/data/casillasTecamac2024.json
```

El importador falla ante duplicados, municipio incorrecto, tipos desconocidos o discrepancias con los conteos históricos verificados. Si cambia la fuente, revisar la diferencia antes de actualizar los controles.

## Referencias 2027

El visor enlaza el [Acuerdo INE/CG469/2026](https://sidof.segob.gob.mx/notas/docFuente/5796656), en particular los considerandos 16–22, y el [comunicado del INE sobre acreditaciones](https://centralelectoral.ine.mx/2026/10/22/aprueba-ine-modelo-para-acreditar-representaciones-de-partidos-politicos-y-candidaturas-independientes-en-el-proceso-electoral-2026-2027/). Fecha de revisión: 13 de noviembre de 2026. El catálogo permanece identificado como histórico; la plantilla administrativa de captura no constituye una aprobación de casillas ni una acreditación para 2027.

La restricción de navegación a administrador/master sigue la sesión manual existente. El catálogo es público; esta restricción del navegador no es autorización de servidor para datos personales. El módulo no añade claves, endpoints ni consultas a ciudadanía.

## Visor de captura RC

La pestaña inicial «Avance RC» muestra la plantilla solicitada: propietario 1, propietario 2, suplente 1 y suplente 2 por casilla. La configuración está centralizada en `CARGOS_RC`, en `src/utils/defensaVoto.js`; es una plantilla operativa, no un cálculo automático de requisitos legales. No se implementó el formulario de registro.

- El formulario futuro debe suministrar registros `{id, casillaId, cargoId, nombre, status}` al componente `DefensaVotoRC`. Actualmente se usa un listado vacío explícito: todos los espacios empiezan en cero capturados. No se consulta una tabla inexistente ni se transforma un error de carga de personas en cero.
- `casillaId` corresponde a la clave estable del catálogo, por ejemplo `4188-B`; `cargoId` corresponde a uno de los cuatro identificadores de la plantilla. Sólo se cuentan registros activos con nombre y cargo válidos. Una asignación duplicada al mismo espacio se señala y no se cuenta como cubierta.
- El avance es espacios capturados / espacios de la plantilla. Las metas, pendientes, porcentajes y conteos por cargo se agregan desde las mismas casillas filtradas. La gráfica, tabla, navegación y exportación CSV comparten ese cálculo.
- La persistencia futura necesitará autorización de servidor, validación de casilla/cargo y reglas de unicidad de asignaciones. Este visor no guarda personas ni añade permisos de escritura.

## Cruce sección → sector

La llave es el número de sección, normalizado como entero; la relación de MGapp está en `secciones.seccion → secciones.pologono`. El visor consulta únicamente esas dos columnas con el cliente normal de Supabase. Si falla la red, conserva la última lectura o el respaldo incluido, con fecha y aviso de reintento. El respaldo se actualiza con `node scripts/export-territorio-casillas.mjs` (Node con `node:util.parseEnv`).

Resultado del cruce del 13/11/2026: 226 secciones actuales, 193 coincidencias con las 197 históricas; las cuatro sin coincidencia son 4191, 4208, 4213 y 4228. Se conservan 76 casillas en «Sin sector». Hay 33 secciones actuales sin casillas en este histórico; no se les asignan metas por aproximación. Tampoco se aplican los alias del mapa para repartir casillas antiguas entre secciones nuevas.

Control de sumas: sectores 1–8 = 55, 69, 59, 54, 76, 60, 50 y 100 casillas; «Sin sector» = 76. Total = 599 casillas, 2,396 espacios RC (1,198 propietarios y 1,198 suplentes). Las 76 casillas sin sector aportan 304 espacios al total, sin duplicarlos en los sectores.
