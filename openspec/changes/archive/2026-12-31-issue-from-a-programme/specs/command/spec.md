# Comando

## ADDED Requirements

### Requirement: Comprobar antes de generar

`check` debe (MUST) comprobar un título, o un título y sus notas, sin escribir nada. Con las notas debe (MUST) decir qué recibiría cada estudiante, y
por qué no obtiene el título quien no lo obtiene.

#### Scenario: Con todo bien

- **WHEN** se comprueban los ejemplos
- **THEN** se ve qué ha superado cada estudiante, y termina con `0`

#### Scenario: Con errores

- **WHEN** hay algo mal en cualquiera de los dos ficheros
- **THEN** se dice todo, con el nombre del fichero y la línea, y termina con `1`

### Requirement: Generar las de una promoción

`issue` debe (MUST) dejar en un directorio las credenciales y sus PDF, con nombres que digan de quién y de qué son. Si alguno de esos ficheros ya existe, no
debe (MUST NOT) escribir ninguno.

#### Scenario: Listas para sellar

- **WHEN** se generan las del ejemplo
- **THEN** el directorio tiene un `.jsonld` y un `.pdf` por credencial, y `sign` las sella todas de una vez

#### Scenario: Otra vez

- **WHEN** se generan de nuevo en el mismo directorio
- **THEN** no cambia ningún fichero, y se dice por qué

#### Scenario: Sin universidad

- **WHEN** la configuración no dice cuál es la universidad
- **THEN** no se genera nada, y se dice qué falta y dónde se escribe
