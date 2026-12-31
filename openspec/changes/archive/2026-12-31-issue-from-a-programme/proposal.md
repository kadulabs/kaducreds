# Propuesta

## Why

Kadu Creds sella y comprueba credenciales, pero hay que traerlas ya escritas. Escribir una a mano es rellenar un JSON-LD de mil líneas con
direcciones de vocabularios europeos, y un título con cuatro partes y treinta estudiantes son más de cien. Lo que una universidad tiene de
verdad es la descripción del título y las notas de sus actas.

Es la [segunda etapa](../../../../docs/development/requirements.md#las-etapas), y con ella el recorrido queda entero hasta el sello.

Al revisar el prototipo del que sale este código aparecieron cosas que no bastaba con traducir:

- **La hora de las fechas era siempre la de invierno.** Un acta del 1 de julio quedaba a las 23:00 del 30 de junio.
- **El título y sus microcredenciales no se podían relacionar.** Cada credencial inventaba sus identificadores, y nada decía que el logro que
  hay dentro del título es el mismo que el de la credencial suelta.
- **Las notas se calculaban con decimales binarios**, y en algún caso el redondeo podía dar una décima menos.
- **Un código de área de estudio inventado se daba por bueno**, y lo rechazaba después el emisor europeo.
- **Un fichero de Excel sin UTF-8 daba nombres rotos** (`Mart�nez`), que se habrían sellado así.

## What Changes

- `check` lee los datos de un título y, si se le dan, las notas. Dice todo lo que está mal, en qué línea y cómo se corrige, y qué ha superado
  cada estudiante (RF-GEN-01, RF-GEN-02).
- `issue` genera una credencial por cada microcredencial superada, y otra por el título, enlazadas (RF-GEN-03).
- Cada una lleva dentro el diploma en imagen, y va con un PDF (RF-GEN-04).
- La universidad se describe en `kaducreds.json`: nombre, color, logotipo y los datos legales que pide el modelo (RF-GEN-05).
- Todo se puede usar también como librería (RF-USO-01).

Está terminado cuando alguien clona el repositorio y, sin preparar nada, genera con el título de ejemplo las credenciales de unos estudiantes
inventados, las sella con el sello de prueba y las verifica; y cuando un error puesto a propósito en cualquiera de los dos ficheros se entiende
sin mirar el código.

**Queda fuera:** leer el título de un documento de Word, que es la etapa 3; una microcredencial que no es parte de ningún título; los textos
que añade el programa en otros idiomas que no sean castellano e inglés; y otras escalas que no sean de 0 a 10, o apto y no apto.

**Descartado:**

- *Leer hojas de cálculo.* Cualquiera guarda un `.csv`, y leer `.xlsx` añade una biblioteca grande para lo mismo.
- *Columnas y campos en castellano.* Son nombres técnicos, como los del resto del proyecto. Los valores de un acta sí se aceptan como se
  escriben: `SÍ`, `APTO` o `7,5`.
- *Corregir solo lo que parece un error*, como un peso que falta para llegar a 100. Es un documento oficial: se dice, y lo corrige alguien.

## Capabilities

### New Capabilities

- `programme-data`: los datos de un título y las notas, cómo se comprueban y qué ha superado cada estudiante.
- `issuing`: las credenciales que salen de esos datos.
- `diploma`: el diploma, en imagen y en PDF, con la imagen de cada universidad.

### Modified Capabilities

- `command`: las órdenes `check` e `issue`.

## Impact

Tres directorios nuevos en `packages/kaducreds/src`, una sección nueva en la configuración, y el ejemplo completo en `examples`. Dos bibliotecas
nuevas, con licencia MIT: `typebox`, que ya usa Kadu Forms, y `@napi-rs/canvas`, para dibujar. Los nombres de los vocabularios europeos pasan a
estar en un fichero que se descarga con un programa, y no copiados a mano.
