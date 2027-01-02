# own-credentials Specification

## ADDED Requirements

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
