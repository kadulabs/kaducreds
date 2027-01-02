# delivery Specification

## Purpose

Cómo llega una credencial sellada a la cartera Europass de un estudiante: qué se comprueba antes, cuándo consta como entregada y qué no se puede
saber de él por el camino.

## Requirements

### Requirement: Dejar una credencial en la cartera Europass

Una credencial sellada se debe (MUST) poder dejar en la cartera Europass del correo que lleva dentro, o en otra que se diga. La petición debe (MUST)
decir siempre si se avisa por correo al estudiante y si se crea una cartera temporal a quien no tiene: lo que hace el servicio si no se le
dice no es lo que dice su documentación.

#### Scenario: Con el correo del estudiante

- **GIVEN** una credencial sellada que lleva el correo del estudiante
- **WHEN** se deposita
- **THEN** la cartera la recibe tal cual, con ese correo, y se sabe con qué enlace se abre

#### Scenario: Sin correo

- **GIVEN** una credencial que no lleva ningún correo
- **WHEN** se deposita sin decir en qué cartera
- **THEN** no se envía nada, y se dice qué falta

#### Scenario: Quien no tiene cartera

- **GIVEN** una universidad que ha decidido no crear carteras temporales
- **WHEN** el correo no tiene cartera
- **THEN** se dice, y no cuenta como entregada

### Requirement: Lo que no se verifica no se envía

Antes de enviar una credencial se debe (MUST) verificar. No se debe (MUST NOT) enviar si algo está mal, si no se ha podido comprobar o, a la cartera
Europass, si en su sello sólo se confía por la configuración: la credencial ya no se puede retirar.

#### Scenario: Alguien la ha cambiado

- **WHEN** se deposita una credencial cuyo sello está roto
- **THEN** no se envía nada

#### Scenario: Con un sello de prueba

- **WHEN** se deposita en la cartera Europass una credencial sellada con el sello de prueba
- **THEN** no se envía, y se dice que esa cartera sólo admite sellos de las listas europeas

#### Scenario: No se ha podido comprobar

- **WHEN** no se pueden consultar las listas de confianza
- **THEN** no se envía nada, y se dice que no se ha podido comprobar

### Requirement: Sólo está entregada si la cartera lo dice

Una credencial sólo debe (MUST) constar como entregada si la cartera contesta con su identificador, o dice que ya la tenía. Un fallo pasajero del servicio
se debe (MUST) reintentar, cada vez con más espera; un rechazo, no.

#### Scenario: En mantenimiento

- **WHEN** el servicio contesta «200» con una página web
- **THEN** no consta como entregada, y se dice que la cartera no está disponible

#### Scenario: Un fallo pasajero

- **WHEN** el servicio falla dos veces y a la tercera la acepta
- **THEN** consta como entregada, y se ha esperado más la segunda vez que la primera

#### Scenario: La respuesta se pierde

- **GIVEN** un envío que llegó, pero cuya respuesta se perdió
- **WHEN** se reintenta y la cartera dice que ya la tiene
- **THEN** consta como entregada

#### Scenario: Un rechazo

- **WHEN** la cartera dice que el sello no le vale
- **THEN** no se reintenta, y se explica el motivo

### Requirement: Los datos del estudiante sólo van a su cartera

El correo del estudiante y su credencial no deben (MUST NOT) enviarse a otra dirección que la configurada, ni por una conexión sin cifrar, ni aparecer en un
error o en lo que escribe el comando.

#### Scenario: El servicio redirige a otro sitio

- **WHEN** contesta con una redirección
- **THEN** no se sigue, y no se envía nada a la otra dirección

#### Scenario: Falla la red

- **WHEN** no se puede llegar al servicio
- **THEN** el error dice qué ha pasado, sin el correo

### Requirement: Una anulada no se entrega

No se debe (MUST NOT) enviar una credencial anulada, ni una que dice dónde mirarlo si no se ha podido mirar. La que no dice nada sí se entrega.

#### Scenario: La lista no está publicada

- **WHEN** se entrega una credencial cuya lista todavía no está en su dirección
- **THEN** no se envía nada, y se dice que no se ha podido comprobar
