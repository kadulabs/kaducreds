# Generar credenciales

Para quien va a emitir los títulos o las microcredenciales de una universidad. Con los datos de un título y las notas de una promoción,
`kaducreds` prepara una credencial por cada microcredencial superada y otra por el título completo, con su diploma. Después sólo queda
[sellarlas](seal.md).

Hacen falta tres ficheros:

| Fichero | Quién lo prepara | Cada cuánto |
|---|---|---|
| [`kaducreds.json`](#la-universidad): qué universidad es | Quien instala el programa | Una vez |
| [El título](#el-título), o [la microcredencial suelta](#una-microcredencial-suelta), en Word o en JSON | Quien lo dirige o lo gestiona | Una vez, y al cambiar algo |
| [Las notas](#las-notas), en CSV | La secretaría, con lo que diga el acta | Con cada acta |

Los tres están en [`examples`](../examples), con una universidad, un título y unas personas inventados. Para probarlo con ellos, desde una copia
del repositorio:

```bash
pnpm kaducreds check examples/programme.json examples/grades.csv
pnpm kaducreds issue examples/programme.json examples/grades.csv --config examples/kaducreds.json
```

## La universidad

```json
{
  "institution": {
    "name": "Universidad de Ejemplo",
    "taxId": "Q0000000J",
    "country": "ES",
    "address": "Plaza Mayor, 1, 28000 Madrid",
    "website": "https://example.org",
    "color": "#7b1e3a",
    "secondaryColor": "#b07d2b",
    "logo": "logo.svg"
  }
}
```

| Opción | |
|---|---|
| `name` | El nombre oficial |
| `taxId` | El NIF. **Tiene que ser el del certificado del sello**: si no, `sign` no sella |
| `country`, `address`, `website` | El país, con dos letras, la dirección postal y la página web |
| `color` | Su color, con `#` y seis cifras o letras de la A a la F. Si no se dice, un azul |
| `secondaryColor` | Otro color, para los detalles. Si no se dice, el mismo |
| `logo` | Un fichero SVG o PNG, de hasta 500 kB, junto a la configuración. Si es apaisado (al menos dos veces y media más ancho que alto), se entiende que lleva el nombre dentro; si no, el nombre se escribe al lado |
| `logoForDark` | `true` si el logotipo está hecho para un fondo oscuro |
| `cover` | [Una portada propia](cover.md), hecha con HTML y CSS. Hay varias de ejemplo. Si no se dice, se pone la de serie |
| `quality` | El sistema interno de garantía de calidad: `name`, y su página en `website` |
| `timeZone` | La zona horaria. Si no se dice, `Europe/Madrid` |

El nombre, el color y el logotipo se llaman igual que en Kadu Forms, y sirven los mismos. Con ellos se hace el diploma entero: la portada y las páginas de detalle que van
detrás.

Para ver el diploma de un título antes de tener a quién dárselo:

```bash
kaducreds preview titulo.json    # escribe diploma-preview.pdf
```

## El título

Se escribe en Word o en JSON, y lleva lo mismo en los dos.

### En Word

Rellena [la plantilla](../examples/programme-template.docx). Explica cada dato, dice cuáles son obligatorios y no pide nada técnico.
[El ejemplo](../examples/programme.docx) ya está relleno:

![Una página del ejemplo: la tabla de la microcredencial COM-1, con su nombre en castellano y en inglés, sus créditos y sus horas](images/programme-in-word.png)

Después, conviértelo en los datos que usan las demás órdenes:

```bash
kaducreds import titulo.docx    # escribe titulo.json
```

Si algo está mal no escribe nada, y lo dice todo con los nombres que se ven en el documento:

```text
✘ titulo.docx: hay 3 errores
  - Título, Empieza: "31/2/2026" no vale. Lo que va aquí: una fecha, como «6 de octubre de 2025».
  - Prueba, fila 4 (SE 1), De: el título no tiene ninguna parte «COM-7». Tiene «COM-1», «COM-2», «COM-3», «PROYECTO».
  - Microcredencial COM-2: falta «Créditos ECTS»: los créditos ECTS, un número mayor que 0.
```

- **Corrige siempre el Word**, borra el `.json` y repite la orden. Guarda el `.json` con las credenciales que emitas: dice con qué datos salieron.
- **Cada dato se busca por su rótulo**, y no por su sitio. Puedes pegar las tablas en otro orden, o al final de la memoria de tu universidad. Las
  tablas que no son de la plantilla no se leen, y se dice cuáles son.
- **Si sólo lo quieres en castellano**, deja en blanco la columna «Inglés».
- **Con el control de cambios**, cuenta el texto que quedaría al aceptarlos.
- **Sirve también LibreOffice**, guardando como `.docx`. Un `.doc` antiguo o un documento con contraseña no se pueden leer.

Una universidad puede tener los rótulos a su manera, por ejemplo en catalán. Se dice en `kaducreds.json`, con el de la plantilla a la izquierda:

```json
{
  "word": {
    "labels": { "Créditos ECTS": "Crèdits ECTS", "Horas de trabajo": "Hores de treball" }
  }
}
```

### En JSON

Lo más fácil es copiar [el ejemplo](../examples/programme.json) y cambiarlo. Un editor como Visual Studio Code explica cada campo y marca los
errores si la primera línea dice dónde está [el esquema](../packages/kaducreds/resources/programme.schema.json), como en el ejemplo.

### Qué lleva

- **Lo general**: nombre, créditos, nivel europeo (`eqfLevel`: el grado es 6 y el máster, 7), área de estudio
  ([ISCED-F](http://data.europa.eu/snb/isced-f/25831c2)), modalidad, idioma y requisitos de acceso.
- **Los resultados de aprendizaje** (`learningOutcomes`), cada uno con un código. Se pueden relacionar con las capacidades de [ESCO](#esco).
- **Las microcredenciales** (`microcredentials`), y un proyecto final si lo hay (`finalProject`). El proyecto cuenta para el título y no tiene
  credencial propia.

Cada parte dice qué resultados de aprendizaje consigue y cómo se evalúa (`assessment`):

| `scale` | Cómo se califica |
|---|---|
| `0-10` | Con un número. Cada prueba tiene su peso, y entre todas suman 100. Se supera con un 5, o con lo que diga `minimum` |
| `pass-fail` | Apto o no apto. Se supera con todas las pruebas aptas |

Con las dos puede haber además `requirements`: lo que hay que cumplir y no puntúa, como asistir a un mínimo de clases.

### Otros datos

Lo que tu universidad quiere que diga la credencial y no tiene sitio en lo demás: quién aprobó el título, quién colabora, el número de registro del diploma.
Cada uno es un rótulo y un texto, y puedes poner los que hagan falta, en el título (`otherData`) y en cada una de sus partes:

```json
"otherData": [
  {
    "label": { "es": "Aprobado por", "en": "Approved by" },
    "text": { "es": "Consejo de Gobierno, el 12 de junio de 2025", "en": "Governing Council, on 12 June 2025" }
  },
  {
    "label": { "es": "Número de registro", "en": "Registration number" },
    "column": "REGISTRO"
  }
]
```

- **Si es lo mismo para todos**, pon su `text`.
- **Si cambia con cada estudiante**, pon en `column` cómo se llama su columna en [las notas](#las-notas).

En Word van en la tabla «Otro dato de», con el rótulo y el texto en la misma casilla, separados por dos puntos: «Aprobado por: Consejo de Gobierno».

Salen en la credencial, en las páginas del diploma que van detrás de la portada, en [el visor](viewer.md) y en el de Europass. Los del título van en la
credencial del título, y los de una microcredencial, en la suya.

### Una microcredencial suelta

Si no es parte de ningún título, no pongas nada que sea sólo de él: `code`, `kind`, `title`, `ects`, `description`, `graduateProfile`, `entryMustBeProven` y
`finalProject`. En Word, deja en blanco esas casillas de la tabla «Título» y la tabla del proyecto final. Lo demás se escribe igual.

Hay [un ejemplo](../examples/microcredential.json), con [sus notas](../examples/microcredential-grades.csv):

```bash
pnpm kaducreds check examples/microcredential.json examples/microcredential-grades.csv
```

```text
✔ Una microcredencial suelta, que no es de ningún título. Las credenciales salen en español e inglés.
  DATOS  2 ECTS  Publicar datos de investigación
```

La credencial dice que es independiente. En el mismo fichero puede haber varias, si comparten quién las organiza, el nivel, la modalidad y los requisitos de
acceso. Su código tiene que ser único en la universidad: con él se sabe que dos credenciales son de la misma microcredencial.

### ESCO

[ESCO](https://esco.ec.europa.eu/es) es el catálogo europeo de capacidades y ocupaciones, y lo que entienden los servicios de empleo de toda la Unión.
Relacionar un título con él es opcional. De cada capacidad u ocupación se copian su dirección, que empieza por `http://data.europa.eu/esco/`, y su
nombre en cada idioma.

Como se copian a mano, `import`, `check` e `issue` los comparan con ESCO:

```text
✘ titulo.json: hay 2 errores
  - Línea 84, learningOutcomes[1].esco[0].uri: «http://data.europa.eu/esco/skill/e210…» no está en ESCO v1.2.1. O está mal copiada, o ESCO la ha
    retirado. Búscala en https://esco.ec.europa.eu.
  - Línea 131, learningOutcomes[6].esco[0].label.es: en ESCO v1.2.1, esa dirección es la de «pensar de manera crítica», y no la de «evaluar la
    información».
```

- **La primera vez se descarga ESCO entero**, del servicio de la Comisión Europea. Tarda unos veinte segundos. La copia se queda en
  `~/.cache/kaducreds`, no caduca, y desde entonces no hace falta conexión.
- **No se le dice a nadie qué títulos preparas**: se descarga todo, y se compara en tu ordenador. Un título que no cita ESCO no descarga nada.
- **En un ordenador sin conexión**, copia ahí el fichero `esco-v1.2.1-es-en.json` de uno que lo tenga.
- **Si no se puede descargar**, se hace todo lo demás, se avisa y la orden termina con `3`.

Viene activado. Para quitarlo, o para usar otra versión de ESCO, se dice en `kaducreds.json`:

```json
{ "esco": { "check": false } }
```

```json
{ "esco": { "version": "v1.2.0" } }
```

### En varios idiomas

Un texto va tal cual, en el idioma principal (`language`), o en los dos que se admiten hoy, castellano e inglés:

```json
"title": { "es": "Comunicación de la ciencia", "en": "Science Communication" }
```

Si un texto está traducido, tienen que estarlo todos. La credencial y el diploma salen en los dos idiomas.

## Las notas

Un fichero con una fila por estudiante y parte del título. Se puede preparar en una hoja de cálculo y guardarlo como **CSV UTF-8**:

| id | givenName | familyName | email | unit | SE 1 | SE 2 | ASISTENCIA | date | entryProven | REGISTRO |
|---|---|---|---|---|---|---|---|---|---|---|
| 0001 | Marcos | Ejemplo Ejemplo | `marcos@example.org` | COM-1 | 7,75 | 9 | SÍ | 2025-12-04 | | |
| 0002 | Inés | Muestra Ejemplo | `ines@example.org` | PROYECTO | 8,5 | 9 | | 2026-07-01 | SÍ | 2026-0412 |

- **`id`** identifica al estudiante en la universidad, como el número de expediente. Va dentro de la credencial y en el nombre de los ficheros,
  así que mejor que no sea el DNI.
- **`email`** hace falta para [dejar la credencial en su cartera Europass](deliver.md). Es opcional.
- **`unit`** es el código de la microcredencial o del proyecto.
- **Las notas** van en columnas con el código de cada prueba o requisito. Una que no es de esa parte se deja vacía.
- **`date`** es la fecha del acta, y desde ella vale la credencial. No puede ser posterior a hoy.
- **`entryProven`** sólo cuenta si el título dice `entryMustBeProven`: es `SÍ` cuando consta que cumple los requisitos de acceso. Basta con una
  fila.

- **Los [otros datos](#otros-datos) de cada estudiante** van en la columna que diga el título. Los del título, en cualquiera de sus filas. Sólo hacen falta para
  quien va a tener esa credencial, y si no lo tiene, se escribe un guion: `-`. Salen como se escriben, sin traducir.

Quien no se presentó no lleva fila. Las líneas que empiezan por `#` no cuentan.

La nota final es la media según los pesos, redondeada a una décima, y **es la redondeada la que se compara con la mínima**: un 4,95 es un 5,0.

## Comprobar

```bash
kaducreds check titulo.json              # sólo el título
kaducreds check titulo.json notas.csv    # y qué ha superado cada estudiante
```

No escribe nada. Dice todo lo que está mal, con su línea:

```text
✘ notas.csv: hay 2 errores
  - Línea 3: falta la nota de «SE 1». Si no se presentó, no pongas la fila.
  - Línea 8: «01/07/2026» no es una fecha. Se escribe con el año delante, como 2026-01-20.
```

Los errores no llevan el nombre de nadie: el número de línea basta para encontrarlo.

## Generar

```bash
kaducreds issue titulo.json notas.csv --output credenciales
kaducreds sign credenciales/*.jsonld
```

De cada credencial salen dos ficheros, con el identificador del estudiante y el código de lo que ha superado:

| Fichero | Qué es |
|---|---|
| `0002-COM-1.jsonld` | La credencial, con el diploma dentro. **Es lo que hay que sellar**: sin sello no demuestra nada |
| `0002-COM-1.pdf` | El diploma, para imprimirlo o enseñarlo. Es una copia: no va firmado, y lo dice |

Si alguno ya existe, no se escribe ninguno.

> [!IMPORTANT]
> Mira un par de diplomas antes de sellar toda una promoción. Una credencial sellada no se corrige: sólo se puede [anular](revoke.md), y para eso hay
> que decir dónde **antes de generarla**.

Una persona puede tener la credencial de una microcredencial en diciembre y la del título en julio: las dos dicen que es el mismo logro.

> [!WARNING]
> Los ficheros tienen el nombre, el correo y las notas de los estudiantes. No los dejes en una carpeta compartida ni en un repositorio.

## Lo que no hace

- Otras escalas, como la de A a F. Una mención o una matrícula de honor se puede decir como [otro dato](#otros-datos), y no cambia la nota.
- Otros idiomas que no sean castellano e inglés.
- El diploma tiene letras latinas. Un nombre en cirílico o en griego sale con las fuentes del ordenador, si las tiene: hay que mirarlo antes de
  sellar. Con [una portada propia](cover.md) no sale si no hay una letra para él.

Si hace falta algo de esto, o un certificado que no es de un título ni de una microcredencial, [escribe tú la credencial](own-credentials.md): el diploma, el
sello y lo demás son los mismos.
