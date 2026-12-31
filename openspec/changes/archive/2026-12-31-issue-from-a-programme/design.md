# Diseño

## Context

Los formatos de los dos ficheros son lo que verá quien use esto, y cambiarlos después obliga a todos. El modelo europeo es grande: una
credencial de una microcredencial son unas mil líneas, y la del título, varias veces más.

## Goals / Non-Goals

**Goals:** que los dos ficheros los pueda escribir una persona con un editor y una hoja de cálculo; que lo que se genera pase las reglas europeas
siempre, y no sólo con el ejemplo; que la imagen no pueda decir algo distinto que la credencial.

**Non-Goals:** cubrir todo el modelo europeo. Quien necesite otra cosa puede escribir la credencial y sellarla.

## Decisions

### Un fichero para el título y otro para las notas

El título se escribe una vez y vale para todas sus ediciones; las notas llegan con cada acta. El primero es JSON, con un esquema que un editor
entiende y que sale del mismo código que lo comprueba. Las notas son un `.csv`, con una fila por estudiante y parte.

### Los textos, en uno o varios idiomas

Un texto es una cadena, en el idioma principal, o un objeto con uno por idioma (`{ "es": "…", "en": "…" }`). Si un texto está traducido, tienen
que estarlo todos: si no, la versión inglesa del diploma saldría a medias, y nadie lo vería hasta abrirla. Los datos de la universidad son la
excepción, porque los nombres propios no se traducen.

### La credencial, y de ella la imagen

El diploma se dibuja leyendo la credencial, y no los datos del título. Así la imagen no puede decir una nota que la credencial no diga.

### Los identificadores, compartidos

Lo que es igual para todos los estudiantes (el título y cada parte) tiene un identificador fijo, que sale de sus códigos y del identificador de
la universidad. El logro de un estudiante se identifica una vez, y es el mismo en la microcredencial y dentro del título.

### Las notas, con enteros

Las notas se guardan en centésimas y los pesos en enteros que suman 100, así que la media es exacta. Se redondea a una décima, y después se
compara con la mínima: un 4,95 es un 5,0. Es lo que ve el estudiante, y es como lo hacen las actas.

### Una biblioteca para la imagen y el PDF

`@napi-rs/canvas` dibuja las dos cosas con el mismo código, y en el PDF el texto sigue siendo texto. Descartado: `satori` y `resvg`, los del
prototipo, que sólo hacen la imagen, obligan a otras dos bibliotecas para el PDF y tienen licencia MPL-2.0. La imagen se guarda con una paleta de
256 colores, porque va dentro de la credencial, y el diploma entero ocupa así menos de la mitad.

### Los vocabularios, descargados

`scripts/update_vocabularies.ts` descarga de la Unión Europea los conceptos que se usan, con su nombre oficial en castellano y en inglés, y los
deja en `resources/vocabularies.json`. Un código que no esté ahí es un error del título.

## Risks / Trade-offs

- **`@napi-rs/canvas` es un programa compilado de 35 MB**, uno por sistema. No se compila al instalar. Dentro lleva piezas de otros, cuatro de
  ellas con licencia MPL-2.0, sin cambios.
- **El diploma aumenta el tamaño de la credencial.** Medido, y con un límite en las pruebas.
- **El modelo europeo cambiará.** Lo que se genera se valida antes de escribirlo, así que un cambio de reglas se ve al generar, y no al sellar.
