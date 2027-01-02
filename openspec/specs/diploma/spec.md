# diploma Specification

## Purpose

La cara visible de una credencial: un diploma con la imagen de cada universidad, dentro de la credencial y en PDF. Es una copia para personas, y
no demuestra nada.

## Requirements

### Requirement: Dentro de la credencial y en PDF

Cada credencial debe (MUST) llevar dentro su diploma en imagen, en cada idioma, con las páginas de detalle que hagan falta. Además debe (MUST) haber un
PDF en el que el texto se pueda seleccionar.

#### Scenario: En dos idiomas

- **GIVEN** un título en castellano y en inglés
- **WHEN** se genera una credencial
- **THEN** lleva las imágenes en los dos idiomas, y hay un PDF con los dos

### Requirement: Dice lo mismo que la credencial

El diploma debe (MUST) sacarse de la credencial. Debe (MUST) avisar de que la imagen y el PDF no demuestran nada, y de que lo que vale es el fichero
sellado.

#### Scenario: El contenido

- **WHEN** se lee el texto del PDF
- **THEN** están el nombre del estudiante, lo que ha superado, la nota, la universidad y el aviso

### Requirement: Con la imagen de cada universidad

El nombre, el color y el logotipo deben (MUST) ser opciones, y los tres pueden (MAY) ser cualesquiera: un color muy claro no debe (MUST NOT) dejar un
texto que no se lea, y un logotipo no se deforma. Sin color ni logotipo también tiene que haber un diploma digno.

#### Scenario: Un color muy claro

- **GIVEN** una universidad con un amarillo claro
- **WHEN** se dibuja el diploma
- **THEN** todos los textos tienen un contraste de al menos 4,5 a 1

#### Scenario: Un fichero que no es una imagen

- **WHEN** el logotipo no es SVG ni PNG, o pasa de 500 kB
- **THEN** se dice al leer la configuración

### Requirement: Nada se corta

Un nombre o un título largo no debe (MUST NOT) cortarse, salirse de la página ni taparse con otro texto. Lo que no cabe en una página sigue en la
siguiente.

#### Scenario: Muy largo

- **GIVEN** un título de 140 letras, con doce partes y catorce resultados de aprendizaje
- **WHEN** se dibuja
- **THEN** en el texto del PDF está todo

### Requirement: Ocupa poco

La credencial de una microcredencial como la del ejemplo, en dos idiomas, no debe (MUST NOT) pasar de 2 MB.

#### Scenario: El ejemplo

- **WHEN** se genera la credencial de una microcredencial del ejemplo
- **THEN** su fichero ocupa menos de 2 MB

### Requirement: De cualquier credencial

El diploma debe (MUST) poder sacarse de cualquier credencial del modelo europeo, también de una que no ha generado Kadu Creds: un curso, una actividad, un título o
un derecho. Debe (MUST) llevar lo que dice de lo que acredita, con sus partes y sus pruebas, en los idiomas que tenga. Los rótulos están en castellano o en inglés, que
es el que se usa con los demás idiomas.

#### Scenario: Un certificado de asistencia

- **GIVEN** una credencial de una actividad de ocho horas, sin créditos ni nota
- **WHEN** se dibuja
- **THEN** dice que la persona ha participado, en qué, cuántas horas y cuándo, y no hay ningún hueco donde irían la nota o los créditos

#### Scenario: Un dato que no es del modelo

- **GIVEN** una nota con el rótulo «Organiza»
- **WHEN** se dibuja
- **THEN** se lee con su rótulo, como los demás datos

#### Scenario: En un idioma sin rótulos propios

- **GIVEN** una credencial sólo en catalán
- **WHEN** se dibuja
- **THEN** sus textos están en catalán, y los rótulos, en inglés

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
