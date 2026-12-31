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
