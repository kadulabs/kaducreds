# Comando

## REMOVED Requirements

### Requirement: Ver el diseño antes

**Reason**: se llama portada, y `preview` enseña también las demás páginas.

**Migration**: «Ver el diploma antes».

## ADDED Requirements

### Requirement: Ver el diploma antes

`preview` debe (MUST) dejar en un PDF cómo queda el diploma de un título, de una credencial o de un modelo: primero la portada, con una persona de nombre corriente y otra de nombre muy largo, en
cada idioma, y detrás las demás páginas. Debe (MUST) decir lo que está mal, y dejar el PDF aunque lo haya. Debe (MUST) poder probarse una portada sin ponerla en la configuración. La segunda vez debe (MUST) poder
escribir encima del PDF anterior, y nunca de otro tipo de fichero.

#### Scenario: Mientras se diseña

- **GIVEN** una portada en la que no cabe un nombre largo
- **WHEN** se ejecuta `kaducreds preview titulo.json`
- **THEN** hay un PDF donde se ve, se dice qué no cabe, y la orden termina con 1

#### Scenario: Después de corregir la portada

- **WHEN** se corrige la portada y se repite la orden
- **THEN** el PDF es el nuevo

#### Scenario: Para elegir una

- **WHEN** se ejecuta `kaducreds preview titulo.json --cover portada/cover.html`
- **THEN** se ve con esa portada, y la configuración no cambia

#### Scenario: Un fichero que no es la vista previa

- **WHEN** se escribe por error `--output notas.csv`
- **THEN** no se toca, y se dice
