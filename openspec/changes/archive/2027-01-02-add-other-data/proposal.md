# Propuesta

## Why

Cada universidad quiere que sus credenciales digan algo que el modelo europeo no tiene: qué órgano aprobó el título, con qué número se registró el
diploma, qué mención lleva. Hoy los datos de un título son una lista cerrada, y quien necesita uno más tiene que dejar este camino y
[escribir la credencial entera](../../../../docs/own-credentials.md), con todo lo que aquí se hace solo: calcular las notas, enlazar las microcredenciales con el título y
traducir los rótulos.

El modelo tiene un sitio para eso, las notas con rótulo, y el visor de Europass y el nuestro ya las enseñan. Sólo faltaba poder escribirlas.

## What Changes

- Un título, cada microcredencial y el proyecto pueden tener otros datos, `otherData`, tantos como haga falta. Cada uno es un rótulo y un texto.
- Si el dato cambia con cada estudiante, en lugar del texto se dice en qué columna de las notas está.
- En Word van en una tabla nueva, «Otro dato de». Los documentos hechos con la plantilla de antes siguen valiendo.
- Salen en la credencial, en las páginas de detalle del diploma y en los visores. Una portada propia puede poner uno (`{{note.Mención}}`) o todos (`{{#notes}}`).
- El ejemplo lleva tres.

Está terminado cuando el ejemplo, con sus tres datos, cumple las reglas europeas, y cuando la falta del dato de un estudiante se dice antes de generar nada.

**Queda fuera:** traducir lo que dicen las notas de cada estudiante.

**Descartado:**

- *Trozos de ELM dentro del título.* Quien sabe escribirlos ya puede escribir la credencial entera, y nadie los ha pedido.
- *Un aviso cuando falta el dato de un estudiante.* Con el aviso se sellaría, y una credencial sellada no se corrige. Quien no lo tiene se dice con un guion.
- *Un código para cada dato.* Sólo haría falta para la portada, y allí se entiende mejor el rótulo.
- *Dos tablas de Word, una para el rótulo y otra para el texto.* «Aprobado por: Consejo de Gobierno» es como se escribe en cualquier documento.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `programme-data`: los otros datos de un título y los de cada estudiante.
- `issuing`: dónde van en la credencial.
- `diploma`: dónde se leen, y cómo los pide una portada.

## Impact

Un campo nuevo y opcional en los datos del título, en la plantilla de Word y en el esquema para los editores. `StudentRecord` y `UnitResult` tienen un dato más, `ownData`.
Ninguna biblioteca nueva.
