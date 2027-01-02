# Visor

## ADDED Requirements

### Requirement: Abrir una credencial que está en una dirección

Si la dirección del visor acaba en `#from=` y la de una credencial, el visor debe (MUST) traerla y comprobarla como si se hubiera elegido el fichero, y
dejar descargarla. Sólo debe (MUST) traer las que están en las webs de la configuración, por HTTPS y sin seguir una redirección. Si no hay ninguna web en la
configuración, no debe (MUST NOT) traer nada.

La dirección de la credencial no debe (MUST NOT) ir donde los servidores web apuntan lo que se les pide: quien la tiene puede leerla.

#### Scenario: Un enlace

- **GIVEN** una configuración con `https://example.org/credenciales/`
- **WHEN** se abre el visor con la dirección de una credencial que está ahí
- **THEN** dice si es auténtica, sin elegir ningún fichero

#### Scenario: De otra web

- **WHEN** la dirección es de una web o de una carpeta que no está en la configuración, también si lo disimula con `..`
- **THEN** el servidor no la pide, y el visor dice que no abre credenciales de ahí

#### Scenario: Ya no está

- **WHEN** en esa dirección no hay nada
- **THEN** lo dice, y propone pedir el fichero a quien envió el enlace

#### Scenario: Después se elige un fichero

- **WHEN** se ha abierto una desde una dirección y se elige un fichero
- **THEN** la dirección de la página deja de llevar la anterior, para que nadie comparta la que no es
