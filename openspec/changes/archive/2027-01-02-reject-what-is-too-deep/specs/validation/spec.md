# Validación

## ADDED Requirements

### Requirement: Un fichero hecho para bloquear

Un fichero con más de cien niveles, unos dentro de otros, no se debe (MUST NOT) leer: se dice que no puede ser una credencial, y se responde en el acto.

#### Scenario: Miles de niveles

- **WHEN** se valida o se verifica un fichero con cinco mil objetos uno dentro de otro, sellado o no
- **THEN** es un error que dice cuántos niveles se admiten
