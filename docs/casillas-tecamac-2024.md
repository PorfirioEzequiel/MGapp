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

## Histórico RC y actas, consulta local

En desarrollo, la pestaña «RC y actas 2024» cruza la base completa de representantes con los dos cortes de evidencias y los nombres de los PDFs de actas. La plantilla Avance RC conserva su captura independiente; los registros históricos no se convierten en altas de 2027.

Preparación (Python 3, sin dependencias adicionales):

```sh
python3 scripts/import-defensa-voto-historico.py --source-dir '/ruta/ALE GALINDO MG'
npm start
```

Reiniciar `npm start` al añadir `src/setupProxy.js`. El importador escribe exclusivamente en `.local/defensa-voto/` (ignorada por Git, permisos privados); conserva los originales y no consulta bases ni abre enlaces. Los PDFs se leen desde su carpeta original por una clave de casilla permitida. Los dos endpoints `/api/local/defensa-voto/historico` y `/api/local/defensa-voto/actas/:casillaId` existen solo en el servidor CRA de desarrollo y rechazan conexiones/orígenes ajenos a loopback. La página mantiene la sesión administrador/master existente. No incorpora nombres, claves electorales ni enlaces personales en `src/data`, `public` o el build de producción; publicar estos datos requeriría diseñar autorización de servidor.

Reglas del cruce:

- La base COMPLETO es la autoridad. Los dos CSV distritales se comparan con ella, sin sumarlos de nuevo.
- Ambos cortes de evidencias se conservan. Solo coinciden automáticamente nombre normalizado, sección, casilla y RC. Se normalizan acentos/espacios y B1/B; no se usan similitudes ni alias históricos del mapa.
- «Con evidencia registrada» exige una coincidencia exacta y un enlace válido en FOTO DE ASISTENCIA EN LA CASILLA. No verifica la fotografía. Varias evidencias de una persona cuentan un RC.
- «Sin confirmar» no significa inasistencia. Acreditación, estatus sin observaciones y disponibilidad de un acta no prueban quién asistió. Las fuentes revisadas no tienen un campo explícito de inasistencia.
- Los nombres o asignaciones distintos se conservan para revisión. No se reasignan personas; el detalle muestra el dato de evidencia y los registros relacionados de la base.
- El ámbito inicial incluye las 599 casillas de Tecámac. Lista de representantes permite consultar los registros fuera del catálogo y sin asignación. Las actas de Mesa 9999 quedan sin asignar.

Cruce del 23/11/2026: 3,434 RC en la base (2,396 en catálogo, 932 fuera y 106 sin casilla). De los 2,396 de Tecámac, 592 tienen evidencia registrada y 1,804 quedan sin confirmar. Los cortes suman 834 filas: 593 coincidencias exactas (592 RC), 112 con mismo nombre/otra asignación y 129 con otro nombre en el cargo. Las 599 actas coinciden con el catálogo; dos PDFs adicionales corresponden a Mesa 9999. No se modificó la base original.

Pruebas del importador y del servidor local:

```sh
PYTHONDONTWRITEBYTECODE=1 python3 -m unittest discover -s scripts -p 'test_import_defensa_voto_historico.py'
node --test scripts/defensa-voto-local-server.test.cjs
```
