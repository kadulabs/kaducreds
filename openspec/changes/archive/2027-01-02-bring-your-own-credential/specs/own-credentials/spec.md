# own-credentials Specification

## Purpose

Que una universidad pueda emitir cualquier credencial del modelo europeo, aunque Kadu Creds no sepa generarla: la escribe con su programa, y aquí se completa, se
mira y se sella.

## ADDED Requirements

### Requirement: Lo que falta se pone, y se dice

Antes de sellar, a una credencial se le debe (MUST) poner lo que exige el modelo europeo y no depende de lo que acredita, si no lo tiene: el contexto, las
reglas que cumple, el identificador, las fechas, el título, el idioma y el diploma. Se debe (MUST) decir qué se ha puesto. Lo que no se puede saber, como qué se
acredita o quién la emite, no se debe (MUST NOT) inventar.

#### Scenario: Lo mínimo

- **GIVEN** una credencial que sólo dice quién la emite, a quién y qué acredita
- **WHEN** se sella
- **THEN** se verifica, cumple el modelo europeo y lleva el diploma dentro
- **AND** se ha dicho qué le faltaba

#### Scenario: No dice quién la emite

- **WHEN** se intenta sellar una credencial sin quien la emite
- **THEN** no se sella, y el error lo dice

### Requirement: Lo que tiene no cambia

Lo que la credencial ya dice no se debe (MUST NOT) cambiar ni quitar, tampoco su propio diploma ni dónde mirar si está anulada.

#### Scenario: Una completa

- **GIVEN** una credencial a la que no le falta nada
- **WHEN** se sella
- **THEN** lo sellado es exactamente lo que había

#### Scenario: Ya está sellada

- **WHEN** se intenta completar una credencial que ya está sellada
- **THEN** es un error que lo dice, y no cambia nada

### Requirement: Se puede ver antes

Una persona debe (MUST) poder ver cómo queda una credencial antes de sellarla, con su diploma en PDF. Lo que se sella después debe (MUST) ser lo que ha visto.

#### Scenario: Se prepara y se sella

- **WHEN** se prepara una credencial, y se sella el resultado
- **THEN** la sellada dice lo mismo y lleva el mismo diploma que la preparada

#### Scenario: Está mal

- **WHEN** se prepara una credencial que no cumple el modelo por algo que no se puede poner solo
- **THEN** no se escribe ningún fichero, y se dice qué está mal

### Requirement: También se pueden anular

Si la configuración dice dónde se publica la lista de anuladas, una credencial que no dice dónde mirarlo debe (MUST) recibir esa dirección y un sitio, apuntado en el
registro.

#### Scenario: De que se sella a que se anula

- **GIVEN** una universidad con una lista, y una credencial hecha con otro programa
- **WHEN** se sella, se anula y se publica la lista
- **THEN** no es válida, porque está anulada
