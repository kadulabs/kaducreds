# Propuesta

## Why

Para generar las credenciales de un título hacen falta sus datos en JSON: nombres de campo en inglés, llaves, comillas y comas. Quien conoce el
título es quien lo dirige o lo gestiona, que trabaja en Word. Hoy alguien técnico tiene que copiar a mano sus cuatro páginas, y volver a hacerlo
con cada corrección.

Es la otra mitad de la [tercera etapa](../../../../docs/development/requirements.md#las-etapas) (RF-IMP-01).

El prototipo del que sale este código leía la memoria de títulos de una universidad: buscaba sus rótulos y sus frases, y lo que no encontraba quedaba
vacío, con un aviso. No sirve para otra: cada una tiene su memoria. Lo que sí es común es lo que necesita una credencial, y cabe en unas pocas tablas.

## What Changes

- Una **plantilla de Word**, con una tabla por cada cosa: el título, los resultados de aprendizaje, cada microcredencial, sus pruebas… Y el título de
  ejemplo, escrito en ella.
- `import` la lee y escribe el JSON. Si falta o sobra algo, lo dice todo de una vez, por el nombre de la tabla y de la fila, como se ven en Word.
- Sólo se leen las tablas de la plantilla, estén donde estén. Una universidad puede pegarlas al final de la memoria que ya usa. De las demás tablas
  se dice que no se han leído.
- Una universidad puede cambiar los rótulos, por ejemplo para tenerlos en catalán, y decirlo en `kaducreds.json`.
- Se puede usar también como librería (RF-USO-01).

Está terminado cuando el ejemplo escrito en Word da exactamente los mismos datos que el ejemplo en JSON, también después de que otro programa lo abra
y lo vuelva a guardar; y cuando un error puesto a propósito se entiende sin saber qué es un JSON.

**Queda fuera:** leer un `.doc` antiguo, un PDF o un `.odt`; las notas, que salen de un programa de gestión y no de un documento; y escribir un Word a
partir de un JSON.

**Descartado:**

- *Entender cualquier memoria con inteligencia artificial.* Lo que sale se sella con el nombre de la universidad: un crédito mal leído se convierte
  en un título con un crédito mal. Y el documento tendría que salir de la máquina.
- *Usar el Word directamente para generar*, sin el JSON. El JSON es lo que se revisa, se guarda con los títulos ya emitidos y usan otros programas.
  Un Word cambia sin que nadie lo note.
- *Escribir el JSON aunque falten cosas*, para completarlo a mano. Habría dos sitios que corregir, y el siguiente `import` perdería lo escrito en uno.
- *Leer los rótulos en cualquier orden fuera de tablas*, como «Créditos: 12» en un párrafo. Una frase cualquiera se podría confundir con un dato.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `programme-data`: los datos de un título también se leen de un documento de Word.
- `command`: la orden `import`.

## Impact

Un directorio nuevo, `word`, y dos documentos en `examples`. Una biblioteca más en la lista, `@rubensworks/saxes`, para leer XML, con licencia ISC: ya se
instalaba, porque la usa la que lee las reglas europeas. Los mensajes de error de un título dejan de dar por hecho que está en JSON.
