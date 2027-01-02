# Los datos de un título

## ADDED Requirements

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
