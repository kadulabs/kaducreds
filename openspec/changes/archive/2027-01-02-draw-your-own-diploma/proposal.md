# Propuesta

## Why

El diploma tiene un solo diseño. Cada universidad puede cambiar el nombre, el color y el logotipo, pero no la disposición, la letra, los textos ni el fondo. Casi todas
tienen ya un diploma propio, aprobado y con años de uso, y con el nuestro su credencial no parece suya.

Europass y CertiDigital lo resuelven con una plantilla HTML. En ella, cada dato se busca por su posición dentro de la credencial, como
`${credential.credentialSubject.hasClaim[0].provenBy[0].grade.noteLiteral}`, y CertiDigital necesita un manual de veinte páginas sólo para encontrarlas.

## What Changes

- Cada universidad puede poner **su diseño** en la primera página del diploma (RF-GEN-08): un fichero HTML con su CSS, en una carpeta con sus imágenes y sus letras. Se dice en la configuración,
  con `institution.diploma`, y sirve para todas las credenciales: las de un título, las propias y las de una tabla.
- **Los datos tienen nombre**: `{{student}}`, `{{title}}`, `{{grade}}`. Cualquier otro se pide por su sitio en la credencial, como `{{credential.credentialSubject.identifier}}`.
- **Lo que no todos tienen** va entre `{{#grade}}` y `{{/grade}}`, y desaparece entero.
- **`kaducreds preview`** enseña cómo queda, con una persona de nombre corriente y otra de nombre larguísimo, y dice qué está mal (RF-GEN-09).
- **Antes de generar la primera credencial se comprueban todas.** Un texto que no cabe, que tapa a otro o que tiene una letra que no está, un dato vacío y una imagen que falta son un error.
- Las páginas de detalle las sigue dibujando Kadu Creds, para que el diploma diga todo lo que dice la credencial.

Está terminado cuando con el diseño del ejemplo se generan, se sellan y se verifican las credenciales de un título, y cuando cada cosa que puede estropear un diploma se dice antes de generar ninguna.

**Queda fuera:** las páginas de detalle, otros tamaños que no sean A4, un diseño distinto para cada título en la misma configuración, y leer los de Europass.

**Descartado:**

- *Más opciones para el diseño que hay*, como la letra o la orientación. Nunca serían suficientes.
- *Word*, que necesita otro programa para dibujarse y no se ve igual en todas partes, y *un SVG de Illustrator o de Figma*, que cada programa exporta a su manera. Como imagen de fondo, sirven los dos.
- *Chromium para dibujar.* Es la referencia, pero son cientos de megas que instalar y diez veces más lento.
- *Avisar sólo en la vista previa.* Un nombre que no cabe aparece con los datos de verdad, y una credencial sellada no se corrige.
- *Dejar en blanco un dato que no está.* Nadie lo vería hasta que lo enseñara el estudiante.
- *Programas dentro del diseño.* Cada diploma dependería de lo que hicieran, y un diseño puede venir de cualquiera.

## Capabilities

### Modified Capabilities

- `diploma`: el diseño de cada universidad, y qué se comprueba de él.
- `command`: la orden `preview`.

## Impact

Una opción en la configuración, una orden y una función en la librería. Sin la opción, no cambia nada.

Una biblioteca nueva, `@takumi-rs/core`, con licencia MIT o Apache 2.0, que convierte HTML y CSS en una imagen (D38).

Una imagen con una foto o un degradado se guarda en JPEG, porque con 256 colores se vería mal.
