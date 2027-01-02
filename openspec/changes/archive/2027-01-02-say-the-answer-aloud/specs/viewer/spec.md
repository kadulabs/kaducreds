# Visor

## MODIFIED Requirements

### Requirement: Para cualquier persona y en cualquier pantalla

El visor debe (MUST) poder usarse en español y en inglés, sólo con el teclado, con un lector de pantalla, en un móvil de 320 píxeles de ancho y en los
navegadores con motor de Chrome, de Firefox y de Safari, y cumplir las WCAG 2.2 en el nivel AA. La respuesta y los problemas deben (MUST) decirse con un
lector de pantalla en cuanto llegan, sin que la persona los busque.

#### Scenario: Sólo con el teclado

- **WHEN** alguien abre una credencial sin usar el ratón
- **THEN** llega al resultado, y el lector de pantalla se lo dice

#### Scenario: Lo que tiene el foco desaparece

- **GIVEN** una credencial que se comprueba en un momento
- **WHEN** llega la respuesta
- **THEN** lo que tenía el foco sigue en la página, y el foco pasa a la respuesta

#### Scenario: Un problema

- **WHEN** se abre algo que no es una credencial
- **THEN** el lector de pantalla dice qué ha pasado y qué se puede hacer

#### Scenario: En un móvil

- **WHEN** se abre una credencial en una pantalla de 320 píxeles
- **THEN** se lee sin desplazarse hacia los lados
