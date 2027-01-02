# Propuesta

## Why

Muchas universidades emiten microcredenciales que no son parte de ningún título: un curso de unas semanas, con sus créditos y su evaluación. Hoy los datos
piden siempre un título, así que para emitir una hay que inventarlo, y la credencial diría que es parte de él.

## What Changes

- Los datos de un título dejan de ser obligatorios. Sin ellos, cada microcredencial del fichero es suelta (RF-GEN-06), y comparten lo demás: quién las
  organiza, el nivel, la modalidad, los requisitos de acceso.
- Su credencial dice que es independiente, como pide la Recomendación del Consejo sobre microcredenciales, y no nombra ningún título.
- En la plantilla de Word se dejan en blanco esas casillas.
- Hay un ejemplo, `examples/microcredential.json`, con sus notas.

Está terminado cuando de ese ejemplo sale una credencial que cumple las reglas europeas, y cuando a un título a medias se le sigue diciendo todo lo que le
falta.

**Queda fuera:** que un título reconozca después una microcredencial que se cursó suelta. Eso lo decide la universidad, y en la credencial del título se
generan sus partes con sus notas.

**Descartado:**

- *Otro formato de fichero para una sola microcredencial.* Serían dos plantillas de Word, dos esquemas y dos guías para los mismos datos.
- *Un campo que diga que es suelta.* Podría contradecir al resto: un título con su nombre y sus créditos que dice que no lo es.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `programme-data`: los datos pueden no ser de un título.
- `issuing`: la credencial de una microcredencial suelta.

## Impact

Los ficheros que ya hay siguen valiendo igual. Quien usa la librería tiene que contar con que `Programme` puede no ser de un título: `isDegree` lo dice.
