# Comando

## ADDED Requirements

### Requirement: De Word a los datos del título

`import` debe (MUST) leer un documento de Word y escribir los datos del título en JSON, listos para `check` e `issue`. Con algún error no se debe (MUST NOT)
escribir nada, ni encima de un fichero que ya exista.

#### Scenario: Un documento sin errores

- **WHEN** se lee el ejemplo
- **THEN** queda el JSON junto al documento, se ve un resumen del título y termina con `0`

#### Scenario: Un documento con errores

- **WHEN** falta algo en el documento
- **THEN** se dice todo, no se escribe nada y termina con `1`

#### Scenario: Con la orden equivocada

- **WHEN** se usa `check` o `issue` con un documento de Word
- **THEN** se dice que antes hay que usar `import`
