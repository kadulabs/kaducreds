# command Specification

## Purpose

Cómo se usa Kadu Creds desde un terminal, desde otro programa y como librería.

## Requirements

### Requirement: La respuesta, para personas y para programas

`validate` y `verify` deben (MUST) decir el resultado en castellano o, con `--json`, con códigos que no cambian. El comando debe (MUST) terminar
con `0` si todo está bien, `1` si la credencial no es válida, `2` si no se ha podido hacer lo que se pedía y `3` si no se ha podido comprobar
todo.

#### Scenario: Otro programa lo usa

- **GIVEN** una credencial que alguien ha cambiado
- **WHEN** se verifica con `--json`
- **THEN** la respuesta lleva `rejected` y `broken`, y el comando termina con `1`

### Requirement: Un error dice qué hacer

Una orden mal escrita, una opción que no existe o un fallo de la configuración deben (MUST) decir cuál es. No se debe (MUST NOT) ignorar una
opción desconocida.

#### Scenario: Una opción mal escrita en la configuración

- **WHEN** la configuración tiene una opción que no existe
- **THEN** no se sella nada, y el error dice cuál es y en qué fichero

### Requirement: Muchas credenciales

`sign` debe (MUST) aceptar varios ficheros, abrir la clave una sola vez y seguir con los demás si uno falla.

#### Scenario: Una está mal

- **WHEN** se sellan cuatro, y a una le falta algo y otra no existe
- **THEN** se sellan las otras dos, se dice qué ha pasado con cada una y el comando termina con `2`

### Requirement: No se pierde nada

El resultado de sellar debe (MUST) ir a otro fichero, y no debe (MUST NOT) escribirse encima de uno que ya exista.

#### Scenario: Se sella dos veces

- **WHEN** se sella otra vez una credencial cuyo resultado ya está en el directorio
- **THEN** no se sella, el fichero que había no cambia y el error lo dice

### Requirement: Lo mismo desde una librería

Todo lo que hace el comando debe (MUST) poder hacerse desde TypeScript o JavaScript, con los mismos resultados. Los errores que puede resolver una
persona tienen un código.

#### Scenario: Se instala el paquete

- **GIVEN** el paquete, tal como se publica
- **WHEN** se instala en una máquina que no tiene el repositorio
- **THEN** el comando sella una credencial, que se verifica desde el repositorio
