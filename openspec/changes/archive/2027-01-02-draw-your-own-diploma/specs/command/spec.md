# command Specification

## ADDED Requirements

### Requirement: Ver el diseño antes

`preview` debe (MUST) dejar en un PDF cómo queda la primera página del diploma de un título, de una credencial o de un modelo, con una persona de nombre corriente y otra de nombre muy largo, en cada idioma. Debe (MUST)
decir lo que está mal, y dejar el PDF aunque lo haya. La segunda vez debe (MUST) poder escribir encima del PDF anterior, y nunca de otro tipo de fichero.

#### Scenario: Mientras se diseña

- **GIVEN** un diseño en el que no cabe un nombre largo
- **WHEN** se ejecuta `kaducreds preview titulo.json`
- **THEN** hay un PDF donde se ve, se dice qué no cabe, y la orden termina con 1

#### Scenario: Después de corregir el diseño

- **WHEN** se corrige el diseño y se repite la orden
- **THEN** el PDF es el nuevo

#### Scenario: Un fichero que no es la vista previa

- **WHEN** se escribe por error `--output notas.csv`
- **THEN** no se toca, y se dice
