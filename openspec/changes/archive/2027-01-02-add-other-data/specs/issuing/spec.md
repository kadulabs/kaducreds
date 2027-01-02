# Generar credenciales

## ADDED Requirements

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
