# El diploma

## ADDED Requirements

### Requirement: Los otros datos se leen en el diploma

Los datos con rótulo que tenga una credencial deben (MUST) leerse en las páginas que van detrás de la portada, una sola vez y con su rótulo. Una portada propia debe
(MUST) poder pedir uno por su rótulo, en cualquiera de sus idiomas, o todos.

#### Scenario: Uno en la portada

- **GIVEN** una portada con `{{note.Mención}}` y un título en dos idiomas
- **WHEN** se generan los diplomas
- **THEN** la mención está en la portada en los dos

#### Scenario: Alguien no lo tiene

- **WHEN** la portada pide una mención que un estudiante no tiene, y no dice qué hacer entonces
- **THEN** no se genera ninguno, y se dice de quién es y cómo se corrige
