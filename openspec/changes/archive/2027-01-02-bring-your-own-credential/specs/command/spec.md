# command Specification

## ADDED Requirements

### Requirement: Credenciales de otro programa

`prepare` y `sign` deben (MUST) aceptar credenciales que no ha hecho Kadu Creds. `prepare` debe (MUST) dejar cada una, sin sellar, con su diploma en PDF. Si a una
credencial sólo le falta lo que se pone antes de sellar, `validate` debe (MUST) decirlo: sigue sin ser válida.

#### Scenario: Sólo le falta lo que se pone solo

- **GIVEN** una credencial sin diploma ni fechas
- **WHEN** se valida
- **THEN** no es válida, y se dice que lo que le falta lo pone `sign`

#### Scenario: Ya hay un resultado

- **WHEN** se prepara dos veces la misma credencial
- **THEN** la segunda no escribe nada, y el error dice qué fichero ya existe
