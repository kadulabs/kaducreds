# diploma Specification

## ADDED Requirements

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
