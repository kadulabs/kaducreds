# diploma Specification

## ADDED Requirements

### Requirement: El diseño de cada universidad

La primera página del diploma debe (MUST) poder ser un diseño de la universidad, hecho con HTML y CSS, en A4 horizontal o vertical. Debe (MUST) usarse en todas las credenciales, se generen como se generen. Las
páginas de detalle debe (MUST) dibujarlas Kadu Creds, y el texto de la primera también debe (MUST) poder seleccionarse en el PDF.

#### Scenario: Un título con su diseño

- **GIVEN** una configuración con `institution.diploma`
- **WHEN** se generan las credenciales de un título en dos idiomas
- **THEN** la primera página de cada diploma es la del diseño, con los datos de esa persona en ese idioma, y detrás van las páginas de detalle

#### Scenario: Sin diseño

- **WHEN** la configuración no dice ninguno
- **THEN** el diploma es el de siempre

#### Scenario: Una foto de fondo

- **GIVEN** un diseño con una fotografía que ocupa toda la página
- **WHEN** se dibuja
- **THEN** la imagen se guarda sin perder sus colores, y la credencial sigue ocupando menos de 2 MB

### Requirement: Cada dato por su nombre

Un dato se debe (MUST) poder pedir con un nombre, sin saber dónde está en la credencial, y cualquier otro, por su sitio en ella. Lo que alguien puede no tener debe (MUST) poder quitarse con lo que lo rodea. Lo que
dice un dato no debe (MUST NOT) poder cambiar el diseño.

#### Scenario: Sin nota

- **GIVEN** un diseño con `{{#grade}}Calificación: {{grade}}{{/grade}}`
- **WHEN** se dibuja el diploma de un título, que no tiene calificación
- **THEN** no aparece ni el rótulo

#### Scenario: Un nombre con signos de HTML

- **WHEN** el título de un curso es «Programar en `<canvas>` & más»
- **THEN** se lee igual en el diploma

#### Scenario: Un nombre mal escrito

- **WHEN** el diseño pide `{{studnet}}`
- **THEN** es un error, que dice la línea y pregunta si se quería decir `{{student}}`

### Requirement: Nada estropea un diploma sin que se diga

Antes de generar la primera credencial se deben (MUST) comprobar todos los diplomas. Debe (MUST) ser un error un texto que se sale de la página o de su caja, uno que tapa a otro, una letra que no está en
ninguna fuente, un dato vacío y un fichero que falta. Se debe (MUST) decir de qué diploma es y qué dato es, sin decir el nombre de nadie, y una sola vez lo que pasa en todos.

#### Scenario: Un nombre que no cabe

- **GIVEN** veinte estudiantes, y uno con un nombre que no cabe en su sitio
- **WHEN** se generan las credenciales
- **THEN** no se genera ninguna, y se dice de quién es el diploma por su identificador

#### Scenario: Un nombre que empuja lo demás

- **GIVEN** un diseño donde un nombre largo ocupa dos líneas y baja todo lo que va detrás
- **WHEN** lo último se sale de la página
- **THEN** es un solo error, que dice que hay que mirar más arriba

#### Scenario: Una imagen que falta

- **WHEN** el diseño cita `fondo.jpg`, y no está en su carpeta
- **THEN** se dice una vez, aunque haya cien diplomas

### Requirement: Sólo su carpeta

Un diseño sólo debe (MUST) poder leer los ficheros de su carpeta. No debe (MUST NOT) descargarse nada de la red ni ejecutarse ningún programa que lleve, y si los tiene se debe (MUST) decir.

#### Scenario: Una letra de internet

- **WHEN** el diseño enlaza una hoja de estilos de otra web
- **THEN** no se descarga, y se dice que hay que poner la letra en la carpeta
