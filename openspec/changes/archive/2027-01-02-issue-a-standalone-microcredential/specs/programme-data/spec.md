## ADDED Requirements

### Requirement: Los datos pueden no ser de un título

Si no hay nada que sea sólo del título, las microcredenciales deben (MUST) leerse como sueltas, en JSON y en Word. Con cualquiera de esos datos, los demás que
necesita un título no deben (MUST NOT) faltar.

#### Scenario: Sin título

- **WHEN** los datos no tienen ni código, ni tipo, ni nombre, ni créditos de un título
- **THEN** valen, y `check` dice que la microcredencial es suelta

#### Scenario: Con medio título

- **WHEN** falta el nombre del título, y están sus créditos o su proyecto final
- **THEN** se dice todo lo que le falta al título, cada cosa una vez
