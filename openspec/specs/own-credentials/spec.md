# own-credentials Specification

## Purpose

Que una universidad pueda emitir cualquier credencial del modelo europeo, aunque Kadu Creds no sepa generarla: la escribe con su programa, y aquí se completa, se
mira y se sella.

## Requirements

### Requirement: Lo que falta se pone, y se dice

Antes de sellar, a una credencial se le debe (MUST) poner lo que exige el modelo europeo y no depende de lo que acredita, si no lo tiene: el contexto, las
reglas que cumple, el identificador, las fechas, el título, el idioma y el diploma. Se debe (MUST) decir qué se ha puesto. Lo que no se puede saber, como qué se
acredita o quién la emite, no se debe (MUST NOT) inventar.

#### Scenario: Lo mínimo

- **GIVEN** una credencial que sólo dice quién la emite, a quién y qué acredita
- **WHEN** se sella
- **THEN** se verifica, cumple el modelo europeo y lleva el diploma dentro
- **AND** se ha dicho qué le faltaba

#### Scenario: No dice quién la emite

- **WHEN** se intenta sellar una credencial sin quien la emite
- **THEN** no se sella, y el error lo dice

### Requirement: Lo que tiene no cambia

Lo que la credencial ya dice no se debe (MUST NOT) cambiar ni quitar, tampoco su propio diploma ni dónde mirar si está anulada.

#### Scenario: Una completa

- **GIVEN** una credencial a la que no le falta nada
- **WHEN** se sella
- **THEN** lo sellado es exactamente lo que había

#### Scenario: Ya está sellada

- **WHEN** se intenta completar una credencial que ya está sellada
- **THEN** es un error que lo dice, y no cambia nada

### Requirement: Se puede ver antes

Una persona debe (MUST) poder ver cómo queda una credencial antes de sellarla, con su diploma en PDF. Lo que se sella después debe (MUST) ser lo que ha visto.

#### Scenario: Se prepara y se sella

- **WHEN** se prepara una credencial, y se sella el resultado
- **THEN** la sellada dice lo mismo y lleva el mismo diploma que la preparada

#### Scenario: Está mal

- **WHEN** se prepara una credencial que no cumple el modelo por algo que no se puede poner solo
- **THEN** no se escribe ningún fichero, y se dice qué está mal

### Requirement: También se pueden anular

Si la configuración dice dónde se publica la lista de anuladas, una credencial que no dice dónde mirarlo debe (MUST) recibir esa dirección y un sitio, apuntado en el
registro.

#### Scenario: De que se sella a que se anula

- **GIVEN** una universidad con una lista, y una credencial hecha con otro programa
- **WHEN** se sella, se anula y se publica la lista
- **THEN** no es válida, porque está anulada

### Requirement: Muchas, con un modelo y una tabla

Una credencial con huecos es un modelo. Con una tabla que tiene una columna por hueco, se debe (MUST) generar una credencial por cada fila, completa y con su diploma. Cada una
debe (MUST) tener su propio identificador. Una fecha se escribe en la tabla como un día, y debe (MUST) empezar a las cero horas de donde está la universidad.

#### Scenario: La asistencia a un taller

- **GIVEN** el modelo de un certificado y una tabla con tres personas
- **WHEN** se generan
- **THEN** hay tres credenciales que cumplen el modelo europeo, cada una con los datos de su fila y su diploma

#### Scenario: Un nombre con comillas

- **WHEN** en una celda hay comillas, llaves u otro hueco
- **THEN** en la credencial se lee lo mismo que en la celda, y nada más cambia

### Requirement: Lo que no todos tienen

Un hueco puede (MAY) ser opcional. Con la celda vacía, el dato no debe (MUST NOT) quedar en la credencial, ni lo que sólo estaba para decirlo.

#### Scenario: Sin correo

- **GIVEN** un modelo con `mailto:{{correo?}}` en los datos de contacto, y una persona sin correo
- **WHEN** se genera su credencial
- **THEN** no tiene datos de contacto

### Requirement: Nadie recibe los datos de otra persona

En un modelo, el nombre, los identificadores, la fecha de nacimiento y el contacto de la persona deben (MUST) tener un hueco, o no estar. De la credencial con la que se hizo el modelo
no debe (MUST NOT) quedar lo que era sólo suyo: su identificador, su fecha de emisión, su diploma y su sitio en la lista de anuladas.

#### Scenario: Se olvida un hueco

- **GIVEN** un modelo en el que los apellidos están escritos
- **WHEN** se comprueba
- **THEN** es un error, que dice en qué línea y que serían los mismos para todos

#### Scenario: Se intenta sellar el modelo

- **WHEN** se prepara o se sella un modelo como si fuera una credencial
- **THEN** no se hace, y se dice cómo generar las credenciales

### Requirement: Todo lo que está mal, de una vez

Antes de generar la primera se debe (MUST) decir todo lo que está mal en la tabla, con su línea y sin los datos de la persona. Lo que está mal en todas las filas, porque es del modelo,
se debe (MUST) decir una vez.

#### Scenario: Tres errores

- **GIVEN** una tabla con una celda vacía, una fecha mal escrita y un identificador repetido
- **WHEN** se comprueba
- **THEN** se dicen los tres, cada uno con su línea, y no se genera ninguna credencial
