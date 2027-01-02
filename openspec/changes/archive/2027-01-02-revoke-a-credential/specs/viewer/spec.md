## ADDED Requirements

### Requirement: Una anulada lo dice

De una credencial anulada se debe (MUST) decir que la emitió quien dice, que después la anuló y qué hacer. De la que no lo está se debe (MUST) decir también,
junto a su vigencia.

#### Scenario: Está anulada

- **WHEN** alguien abre una credencial que su universidad ha anulado
- **THEN** ve que no es válida, que la han anulado y que puede preguntar si hay otra que la sustituya

#### Scenario: No se sabe

- **WHEN** la lista no contesta
- **THEN** se dice que no se sabe si la han anulado, y se puede volver a intentar
