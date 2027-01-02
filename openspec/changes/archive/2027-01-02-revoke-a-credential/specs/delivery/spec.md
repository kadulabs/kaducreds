## ADDED Requirements

### Requirement: Una anulada no se entrega

No se debe (MUST NOT) enviar una credencial anulada, ni una que dice dónde mirarlo si no se ha podido mirar. La que no dice nada sí se entrega.

#### Scenario: La lista no está publicada

- **WHEN** se entrega una credencial cuya lista todavía no está en su dirección
- **THEN** no se envía nada, y se dice que no se ha podido comprobar
