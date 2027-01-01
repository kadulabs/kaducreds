# Los datos de un título

## ADDED Requirements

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
