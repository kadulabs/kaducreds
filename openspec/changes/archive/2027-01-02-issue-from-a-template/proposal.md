# Propuesta

## Why

Con una credencial propia se puede emitir cualquier cosa, pero hay que escribir una por persona. De un taller salen cuarenta certificados que sólo se diferencian en el
nombre y en unas horas, y quien los organiza no tiene un programa que los escriba: tiene una hoja de cálculo con la asistencia.

## What Changes

- Una credencial puede tener **huecos**, como `{{nombre}}`. Es un modelo, y con una tabla sale una credencial por cada fila (RF-LIB-05).
- Se usa con las órdenes que ya hay: `kaducreds check modelo.jsonld tabla.csv` dice todo lo que está mal, y `kaducreds issue modelo.jsonld tabla.csv` las genera, con su
  diploma.
- Un dato que no todos tienen se escribe `{{correo?}}`. Con la celda vacía, desaparece de esa credencial con lo que sólo estaba para decirlo.
- `readTemplate`, `readRecords` e `issueFromTemplate` hacen lo mismo desde TypeScript.
- Un modelo no se puede sellar por error.

Está terminado cuando de una hoja de asistencia con tres personas salen tres certificados que se sellan y se verifican, y cuando cada error de la tabla dice su línea
sin decir de quién es.

**Queda fuera:** condiciones y cálculos en el modelo, leer `.xlsx`, y partes que se repiten, como una lista de asignaturas distinta para cada persona. Para eso está el
programa de cada universidad.

**Descartado:**

- *Un lenguaje de plantillas completo*, como Handlebars. Con condiciones y bucles, el modelo deja de ser una credencial que se puede abrir y comprobar.
- *Poner los huecos en el texto del fichero.* Unas comillas en un nombre romperían el JSON, o cambiarían lo que dice. Se ponen cuando ya está leído.
- *Órdenes nuevas.* Serían las mismas dos, para otro tipo de fichero, y el fichero ya dice de qué tipo es.
- *Decir en otro fichero qué columna va en qué sitio.* Son tres ficheros que mantener de acuerdo, y con el hueco se ve en el sitio en el que va.

## Capabilities

### Modified Capabilities

- `own-credentials`: un modelo con huecos y una tabla.
- `command`: `check` e `issue` también admiten un modelo.

## Impact

Dos órdenes admiten otro tipo de fichero, y hay tres funciones nuevas en la librería. No cambia nada para quien genera credenciales con los datos de un título.

Se corrige además un error al completar una credencial: si citaba un idioma con otro nombre, por ejemplo «Español» en vez de «español», quedaba con los dos y dejaba de
ser válida.
