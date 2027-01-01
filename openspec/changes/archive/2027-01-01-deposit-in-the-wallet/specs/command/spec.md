# Comando

## ADDED Requirements

### Requirement: Entregar las de una promoción

`deposit` debe (MUST) aceptar varios ficheros, enviarlos de uno en uno y seguir con los demás si uno no se puede entregar. Junto a cada credencial entregada
debe (MUST) dejar un justificante, y lo que ya conste ahí no se debe (MUST NOT) volver a enviar: la misma credencial, al mismo destinatario y a la misma
cartera.

#### Scenario: Un lote que se corta

- **GIVEN** un lote en el que una no se pudo entregar
- **WHEN** se repite la misma orden
- **THEN** sólo se envía la que faltaba

#### Scenario: Una corregida

- **GIVEN** una credencial entregada, y otra nueva con el mismo nombre de fichero
- **WHEN** se deposita la nueva
- **THEN** se envía, y el justificante conserva las dos entregas

#### Scenario: Probar antes con una cartera propia

- **WHEN** se deposita una con `--to` y el correo de quien prueba
- **THEN** llega a esa cartera, y la entrega al estudiante sigue pendiente

#### Scenario: Ver qué se enviaría

- **WHEN** se usa `--dry-run`
- **THEN** se comprueba cada una y se dice si está lista, y no se envía ni se escribe nada

#### Scenario: El servicio no responde

- **WHEN** falla con dos credenciales seguidas
- **THEN** no se intenta con las demás, y se dice cuántas quedan y que basta con repetir la orden
