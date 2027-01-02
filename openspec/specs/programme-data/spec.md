# programme-data Specification

## Purpose

Los datos de un título y las notas de una promoción, que preparan personas: qué se comprueba, cómo se dicen los errores y qué ha superado cada
estudiante.

## Requirements

### Requirement: Los datos de un título se comprueban enteros

Antes de usar los datos de un título se deben (MUST) comprobar todos, y decir de una vez todo lo que está mal: en qué línea, en qué parte y
cómo se corrige. No se debe (MUST NOT) generar nada con un título que tenga algún error.

#### Scenario: Varios errores a la vez

- **GIVEN** un título al que le falta un campo, con un nombre de campo mal escrito y con un valor que no existe
- **WHEN** se comprueba
- **THEN** se dicen los tres, cada uno con su línea

#### Scenario: Lo que no cuadra

- **WHEN** los créditos de las partes no suman los del título, los pesos de una evaluación no suman 100, un código está repetido o una parte
  cita un resultado de aprendizaje que no existe
- **THEN** se dice cuál es y cuánto suma, o cuáles hay

#### Scenario: Un código europeo que no existe

- **WHEN** el área de estudio o el idioma no está en el vocabulario europeo
- **THEN** es un error del título, y no de la credencial

#### Scenario: Traducido a medias

- **GIVEN** un título con algún texto en inglés
- **WHEN** a otro le falta la traducción
- **THEN** se dice cuál es

### Requirement: Las notas se comprueban con el título

Cada fila de las notas se debe (MUST) comprobar con lo que dice el título de esa parte: cómo se evalúa, con qué escala y qué requisitos tiene. Los
errores deben (MUST) decir la línea del fichero, como la muestra un editor o una hoja de cálculo.

#### Scenario: Una nota que falta y otra imposible

- **GIVEN** unas notas donde una fila no tiene una de las notas de su parte, y otra tiene un 11
- **WHEN** se comprueban
- **THEN** se dicen las dos, cada una con su línea

#### Scenario: Datos que se contradicen

- **WHEN** un estudiante aparece con dos nombres, o con dos filas de la misma parte
- **THEN** se dicen las dos líneas

#### Scenario: Una fecha que aún no ha llegado

- **WHEN** la fecha del acta es posterior a hoy
- **THEN** se dice, porque la credencial no valdría hasta ese día

#### Scenario: Guardado por una hoja de cálculo

- **WHEN** el fichero usa `;` o `,`, comillas, la coma decimal o `SÍ` y `APTO`
- **THEN** se entiende

#### Scenario: Con los acentos rotos

- **WHEN** el fichero no está en UTF-8
- **THEN** no se lee, y se dice cómo guardarlo

### Requirement: Qué ha superado cada estudiante

Una parte está superada si se cumplen sus requisitos y la nota llega a la mínima. La nota final debe (MUST) ser la media según los pesos,
redondeada a una décima, y es la redondeada la que se compara. El título se obtiene con todas sus partes superadas y, si el título lo pide, con la
titulación de acceso acreditada.

#### Scenario: Justo en el límite

- **GIVEN** una nota mínima de 5 y una media de 4,95
- **WHEN** se calcula
- **THEN** la nota es 5,0 y la parte está superada

#### Scenario: Falta algo

- **GIVEN** un estudiante con todo superado menos una parte, y otro sin acreditar la titulación de acceso
- **WHEN** se calcula
- **THEN** ninguno obtiene el título, y se dice por qué en cada caso
- **AND** los dos conservan las microcredenciales que han superado

### Requirement: Leer un título de un documento de Word

Los datos de un título se deben (MUST) poder leer de un documento de Word con las tablas de la plantilla, con el mismo resultado que si se escriben en
JSON, y comprobados con las mismas reglas. Lo que hay fuera de esas tablas no se debe (MUST NOT) tomar por un dato, y de una tabla que no se conoce se
debe (MUST) decir que no se ha leído.

#### Scenario: El ejemplo

- **WHEN** se lee el ejemplo escrito en Word
- **THEN** los datos son iguales que los del ejemplo en JSON

#### Scenario: Guardado por otro programa

- **WHEN** otro programa abre el ejemplo y lo vuelve a guardar
- **THEN** los datos no cambian

#### Scenario: Dentro de otro documento

- **GIVEN** las tablas pegadas en otro orden en una memoria que tiene las suyas
- **WHEN** se lee
- **THEN** los datos son los mismos, y se dice qué tablas no se han leído

#### Scenario: Con cambios sin aceptar

- **GIVEN** un documento con el control de cambios activado
- **WHEN** se lee
- **THEN** cuenta el texto que quedaría al aceptarlos

#### Scenario: En un solo idioma

- **WHEN** las tablas sólo tienen la columna «Castellano», o la de «Inglés» está vacía
- **THEN** el título queda en castellano, y no falta ninguna traducción

### Requirement: Los errores de un documento se dicen como se ve en Word

Cada error de un documento debe (MUST) decir en qué tabla y en qué fila está, con sus rótulos, y cómo se corrige. No se debe (MUST NOT) nombrar los campos
del JSON.

#### Scenario: Varios errores en un documento

- **GIVEN** un documento sin los créditos de una microcredencial, con una fecha imposible y con una prueba de una microcredencial que no existe
- **WHEN** se lee
- **THEN** se dicen los tres, cada uno con su tabla y su fila

#### Scenario: Un rótulo mal escrito

- **WHEN** una fila se llama «Creditos ETCS»
- **THEN** se dice que no se conoce y cuál se parece, y no se ignora

#### Scenario: Lo que no es un documento de Word

- **WHEN** el fichero es un `.doc` antiguo, tiene contraseña o está dañado
- **THEN** se dice, y cómo guardarlo

### Requirement: Los rótulos se pueden cambiar

Una universidad debe (MUST) poder decir en su configuración cómo se llaman en su documento los rótulos y los valores de la plantilla.

#### Scenario: En catalán

- **GIVEN** una configuración que dice que «Créditos ECTS» es «Crèdits ECTS» y «Sí» es «Sí, cal»
- **WHEN** se lee un documento con esos rótulos
- **THEN** se entiende, y los errores los nombran como están en el documento

#### Scenario: Uno que no existe

- **WHEN** la configuración cambia un rótulo que la plantilla no tiene
- **THEN** se dice cuál es

### Requirement: Lo que se dice de ESCO es lo que dice ESCO

Cada capacidad y cada ocupación de ESCO que cita un título se debe (MUST) comparar con la versión vigente de la clasificación: su dirección tiene que
estar en ella, y su nombre tiene que ser el oficial en cada idioma. Lo que no cuadra es un error del título. Las mayúsculas y los espacios no cuentan.

#### Scenario: Una dirección que no está en ESCO

- **WHEN** una dirección tiene la forma correcta y ESCO no la tiene, porque está mal copiada o porque la ha retirado
- **THEN** se dice cuál es y en qué línea o celda está

#### Scenario: El nombre de otra capacidad

- **GIVEN** una dirección que existe, con un nombre que no es el suyo en uno de los idiomas
- **WHEN** se comprueba el título
- **THEN** se dice cuál es el nombre oficial

#### Scenario: Todo a la vez

- **GIVEN** un título con un error de ESCO y otro de sus créditos
- **WHEN** se comprueba
- **THEN** se dicen los dos

### Requirement: ESCO se consulta sin conexión

ESCO se debe (MUST) descargar entero, del servicio oficial de la Comisión Europea, y se debe guardar una copia que sirva sin conexión para siempre. Así no
se dice a nadie qué títulos se preparan. Una descarga a medias no se debe (MUST NOT) tomar por ESCO.

#### Scenario: La segunda vez

- **GIVEN** una máquina que ya ha descargado ESCO
- **WHEN** se comprueba un título sin conexión
- **THEN** se compara con la copia

#### Scenario: Un título sin nada de ESCO

- **WHEN** un título no cita ESCO
- **THEN** no se descarga nada

#### Scenario: Faltan páginas

- **WHEN** el servicio da menos conceptos de los que dice tener
- **THEN** no se guarda la copia, y se dice que no se ha podido consultar

### Requirement: Los datos pueden no ser de un título

Si no hay nada que sea sólo del título, las microcredenciales deben (MUST) leerse como sueltas, en JSON y en Word. Con cualquiera de esos datos, los demás que
necesita un título no deben (MUST NOT) faltar.

#### Scenario: Sin título

- **WHEN** los datos no tienen ni código, ni tipo, ni nombre, ni créditos de un título
- **THEN** valen, y `check` dice que la microcredencial es suelta

#### Scenario: Con medio título

- **WHEN** falta el nombre del título, y están sus créditos o su proyecto final
- **THEN** se dice todo lo que le falta al título, cada cosa una vez

### Requirement: Otros datos, los que quiera la universidad

Un título y cada una de sus partes deben (MUST) poder tener otros datos, tantos como haga falta, cada uno con su rótulo. Su texto es el mismo para todos, o lo
dicen las notas de cada estudiante en una columna. Uno que no dice nada, o que lo dice de las dos maneras, es un error del título.

#### Scenario: El mismo para todos

- **GIVEN** un título con el dato «Aprobado por» y su texto
- **WHEN** se comprueba
- **THEN** está bien, y su rótulo y su texto tienen que estar en los mismos idiomas que lo demás

#### Scenario: Una columna que ya es de otra cosa

- **WHEN** la columna de un dato es la de una prueba, la de la fecha o la de otro dato que puede estar en la misma fila
- **THEN** se dice cuál es, antes de leer ninguna nota

#### Scenario: En Word

- **WHEN** una fila de la tabla «Otro dato de» nombra el título y dos microcredenciales, y dice «Aprobado por: el rectorado»
- **THEN** los tres tienen el dato, con su rótulo y su texto

### Requirement: A nadie le falta un dato sin que se diga

Si el dato de un estudiante está vacío y va a tener la credencial que lo lleva, debe (MUST) ser un error de las notas. Quien no lo tiene se dice con un guion. De
quien no va a tener esa credencial no se debe (MUST NOT) pedir.

#### Scenario: Falta el número de registro

- **GIVEN** un título con el número de registro de cada diploma, y dos estudiantes sin él, uno que ha terminado y otro que no
- **WHEN** se comprueban las notas
- **THEN** sólo se dice del que ha terminado, con su línea

#### Scenario: Uno que no lo tiene

- **WHEN** la celda de una mención es un guion
- **THEN** la credencial de ese estudiante se genera sin ese dato

#### Scenario: Dos filas que no dicen lo mismo

- **WHEN** dos filas de un estudiante tienen dos números de registro del mismo título
- **THEN** se dicen las dos líneas
