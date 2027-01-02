# revocation Specification

## Purpose

Que una universidad pueda decir que una credencial que ya ha entregado no vale, sin contar en público de quién es.

## Requirements

### Requirement: La credencial dice dónde mirar si está anulada

Si la configuración dice dónde se publica la lista, cada credencial que se genera debe (MUST) llevar esa dirección y su sitio en ella, y debe (MUST) seguir
cumpliendo las reglas europeas. Dos credenciales no deben (MUST NOT) tener el mismo sitio. Si no lo dice, la credencial no lleva nada.

#### Scenario: Una promoción

- **WHEN** se generan las credenciales de una promoción, con la dirección de la lista en la configuración
- **THEN** cada una tiene un sitio distinto, al azar, y está apuntado en el registro

#### Scenario: La lista está llena

- **WHEN** no queda ningún sitio
- **THEN** no se genera la credencial, y el error dice cómo seguir con otra lista

### Requirement: Anular una credencial

`revoke` debe (MUST) dejar la lista sellada en nombre de la universidad, con esas credenciales anuladas y las que ya lo estaban. Se debe (MUST) poder decir una
con su fichero o con su identificador. Si una no se puede anular, no se debe (MUST NOT) anular ninguna.

#### Scenario: Deja de ser válida

- **GIVEN** una credencial que se verifica
- **WHEN** se anula, y se publica la lista
- **THEN** no es válida, porque está anulada, y las demás siguen igual

#### Scenario: Antes de entregar la primera

- **WHEN** se ejecuta sin decir ninguna credencial
- **THEN** la lista está sellada y lista para publicar, sin ninguna anulada más

#### Scenario: Una no se puede

- **WHEN** se anulan dos, y una se generó sin decir dónde mirarlo
- **THEN** no cambian ni el registro ni la lista, y se dice cuál es

#### Scenario: Con el sello de otra organización

- **WHEN** la clave de la configuración no es de la universidad
- **THEN** no se sella la lista, y se dice de quién es el sello

### Requirement: El registro no se pierde ni se estropea

Qué sitio tiene cada credencial debe (MUST) quedar apuntado antes de dar la credencial. El registro no debe (MUST NOT) tener datos de ninguna persona, y si
no se entiende entero no se debe (MUST NOT) usar.

#### Scenario: Dos credenciales en el mismo sitio

- **WHEN** en el registro hay dos con el mismo sitio, o una línea a medias
- **THEN** no se usa, y se dice qué línea es

### Requirement: La lista no dice de quién es cada sitio

Lo que se publica no debe (MUST NOT) llevar el identificador de ninguna credencial, ni quién la tiene, ni cuándo se anuló.

#### Scenario: La lee cualquiera

- **WHEN** alguien descarga la lista
- **THEN** puede contar cuántas hay anuladas, y no cuáles
