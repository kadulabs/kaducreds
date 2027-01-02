# Comando

## ADDED Requirements

### Requirement: Si no se puede consultar ESCO, se dice

Si un título cita ESCO y no se puede consultar, `import`, `check` e `issue` deben (MUST) hacer lo demás, decir que ESCO está sin comprobar y por qué, y
terminar con `3`. La universidad debe (MUST) poder decir en su configuración que no se compruebe.

#### Scenario: Sin conexión y sin copia

- **WHEN** se comprueba el ejemplo en una máquina sin conexión que nunca ha descargado ESCO
- **THEN** se ve el resumen del título, se dice que ESCO no se ha podido comprobar y termina con `3`

#### Scenario: Desactivado

- **GIVEN** una configuración que dice que no se compruebe ESCO
- **WHEN** se comprueba el mismo título
- **THEN** no se intenta descargar nada, y termina con `0`

#### Scenario: Con errores y sin ESCO

- **WHEN** el título tiene otros errores, y además no se puede consultar ESCO
- **THEN** se dicen los errores y termina con `1`
