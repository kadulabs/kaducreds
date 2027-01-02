# Verificación

## MODIFIED Requirements

### Requirement: Quien la emite es quien la sella

La organización que dice la credencial debe (MUST) ser la del certificado, por su identificador y por su nombre. Si los identificadores coinciden y los
nombres no se parecen, debe (MUST) decir que no se sabe, con los dos nombres. El nombre que se enseña como el de quien la ha sellado debe (MUST) ser el
del certificado. Si no se confía en el sello, no se debe (MUST NOT) decir que coinciden.

#### Scenario: Otra universidad

- **GIVEN** una credencial que dice que la emite la Universidad de Ejemplo
- **WHEN** lleva el sello auténtico de otra universidad
- **THEN** no es válida, y dice los dos nombres

#### Scenario: El nombre de otra, con el número propio

- **GIVEN** una empresa con un sello auténtico
- **WHEN** sella una credencial con su número y el nombre de la Universidad de Ejemplo
- **THEN** no está verificada: dice que los nombres no se parecen, y cuáles son

#### Scenario: El mismo nombre, con sus siglas

- **WHEN** el certificado es de la «UNIVERSIDAD DE EJEMPLO (UEJ)» y la credencial, de la «Universidad de Ejemplo», con el mismo número
- **THEN** está verificada

#### Scenario: El certificado no es de confianza

- **WHEN** el certificado dice que es de la Universidad de Ejemplo, pero no lo da nadie de confianza
- **THEN** no aparece que quien la emite sea quien la ha sellado
