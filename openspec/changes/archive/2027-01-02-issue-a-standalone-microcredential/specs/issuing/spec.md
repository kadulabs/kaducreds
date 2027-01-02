## ADDED Requirements

### Requirement: Una microcredencial suelta

De una microcredencial que no es de ningún título debe (MUST) salir la misma credencial, con su diploma, que diga que es independiente. No debe (MUST NOT)
nombrar ningún título.

#### Scenario: La supera uno de dos

- **GIVEN** una microcredencial suelta, que un estudiante supera y otro no
- **WHEN** se generan
- **THEN** hay una credencial, que cumple las reglas europeas y dice que no es parte de ningún título

## MODIFIED Requirements

### Requirement: Enlazadas entre sí

La credencial de una microcredencial que es parte de un título debe (MUST) decir de cuál, y la del título, llevar dentro cada parte. El logro de un estudiante
debe (MUST) tener el mismo identificador en las dos.

#### Scenario: El título y una de sus partes

- **WHEN** se comparan la credencial del título y la de una de sus microcredenciales, del mismo estudiante
- **THEN** el logro de la segunda está dentro de la primera, con su identificador
- **AND** el título del que la segunda dice ser parte es el de la primera
