# issuing Specification

## Purpose

De los datos de un título y las notas de sus estudiantes a las credenciales que hay que sellar, en el modelo europeo.

## Requirements

### Requirement: Una credencial por cada cosa superada

De un título y sus notas debe (MUST) salir una credencial por cada microcredencial que ha superado cada estudiante, y otra por el título si lo
obtiene. No se debe (MUST NOT) generar ninguna de lo que no ha superado. El proyecto final no tiene la suya: cuenta para el título.

#### Scenario: Una promoción

- **GIVEN** un título con tres microcredenciales y un proyecto final, una estudiante que supera todo y otro que supera una microcredencial
- **WHEN** se generan
- **THEN** la primera tiene cuatro credenciales y el segundo una

### Requirement: Cumple las reglas europeas

Toda credencial que se genera debe (MUST) cumplir las reglas de la Comisión Europea, y se comprueba antes de escribirla. Su emisor debe (MUST) llevar
el identificador fiscal de la universidad, que es con el que se compara el sello.

#### Scenario: De los datos al sello

- **GIVEN** los ejemplos y un sello de prueba a nombre de la misma universidad
- **WHEN** se generan, se sellan y se verifican
- **THEN** todas están verificadas, y las emite quien las sella

### Requirement: Enlazadas entre sí

La credencial de una microcredencial que es parte de un título debe (MUST) decir de cuál, y la del título, llevar dentro cada parte. El logro de un estudiante
debe (MUST) tener el mismo identificador en las dos.

#### Scenario: El título y una de sus partes

- **WHEN** se comparan la credencial del título y la de una de sus microcredenciales, del mismo estudiante
- **THEN** el logro de la segunda está dentro de la primera, con su identificador
- **AND** el título del que la segunda dice ser parte es el de la primera

### Requirement: En los idiomas del título

Los textos deben (MUST) ir en todos los idiomas que tenga el título, también los que añade el programa. Una nota se escribe como en cada idioma.

#### Scenario: En castellano y en inglés

- **GIVEN** un título con los dos idiomas y una nota de 8,5
- **WHEN** se genera la credencial
- **THEN** en castellano dice «8,5 / 10» y en inglés «8.5 / 10»

### Requirement: Las fechas son del día que dicen

Una fecha debe (MUST) empezar a las cero horas de la zona horaria de la universidad, también con el horario de verano.

#### Scenario: Un acta de julio

- **WHEN** la fecha del acta es el 1 de julio
- **THEN** en la credencial es `2026-07-01T00:00:00+02:00`

### Requirement: Una microcredencial suelta

De una microcredencial que no es de ningún título debe (MUST) salir la misma credencial, con su diploma, que diga que es independiente. No debe (MUST NOT)
nombrar ningún título.

#### Scenario: La supera uno de dos

- **GIVEN** una microcredencial suelta, que un estudiante supera y otro no
- **WHEN** se generan
- **THEN** hay una credencial, que cumple las reglas europeas y dice que no es parte de ningún título

### Requirement: Los otros datos, en su sitio del modelo europeo

Los otros datos de un título deben (MUST) ir en la credencial como notas con rótulo: lo que es igual para todos, con la descripción de lo que se acredita, y lo de
cada estudiante, con lo que ha conseguido. La credencial debe (MUST) seguir cumpliendo las reglas europeas.

#### Scenario: El del título y el de una parte

- **GIVEN** un título con quién lo aprobó y una microcredencial con quién colabora
- **WHEN** se generan las credenciales de quien lo ha superado todo
- **THEN** la del título dice los dos, cada uno en lo suyo, y la de esa microcredencial, sólo el suyo

#### Scenario: Lo que dicen las notas

- **WHEN** un estudiante tiene una mención en las notas de un título en dos idiomas
- **THEN** su rótulo está en los dos, y lo que dice, como se escribió
