# command Specification

## ADDED Requirements

### Requirement: Un modelo, con las mismas órdenes

`check` e `issue` deben (MUST) admitir un modelo y su tabla en el lugar de un título y sus notas. `check` debe (MUST) decir qué columnas necesita la tabla, y cuáles pueden tener celdas vacías.
Una columna que el modelo no usa se dice, y no es un error.

#### Scenario: Antes de hacer la tabla

- **WHEN** se comprueba sólo el modelo
- **THEN** se dicen las columnas que hacen falta

#### Scenario: Se generan

- **WHEN** se ejecuta `issue` con un modelo `asistencia.jsonld` y su tabla
- **THEN** de la persona `0201` salen `0201-asistencia.jsonld` y `0201-asistencia.pdf`
