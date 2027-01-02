## ADDED Requirements

### Requirement: Si está anulada

Si la credencial dice dónde mirar si está anulada, se debe (MUST) mirar, y una anulada o suspendida no debe (MUST NOT) ser válida. Sólo se debe (MUST) creer una
lista sellada, con un sello de confianza, por la misma organización que selló la credencial. Si no se puede saber, no se debe (MUST NOT) dar por buena.

#### Scenario: Está anulada

- **WHEN** su sitio en la lista está marcado
- **THEN** no es válida, y se dice que quien la emitió la ha anulado

#### Scenario: No dice dónde mirarlo

- **WHEN** la credencial no dice nada
- **THEN** se cuenta, y no cambia el resultado

#### Scenario: La lista es de otro

- **WHEN** en esa dirección hay una lista de otra organización, sin sellar, o que es de otra dirección
- **THEN** no se sabe si está anulada, diga lo que diga la lista

#### Scenario: La web no contesta

- **WHEN** no se puede descargar la lista, o se verifica sin conexión
- **THEN** no se sabe si está anulada

#### Scenario: El sello no es de confianza

- **WHEN** no se confía en quien ha sellado la credencial
- **THEN** no se visita la dirección de la lista

#### Scenario: Una lista hecha para hacer daño

- **WHEN** la lista ocupa muchísimo más al descomprimirse
- **THEN** se deja de leer, y no se sabe si está anulada
