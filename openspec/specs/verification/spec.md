# verification Specification

## Purpose

Si una credencial es auténtica: que nadie la ha cambiado, que se puede confiar en quien la ha sellado y que es quien dice que la emite.

## Requirements

### Requirement: Tres respuestas

El resultado debe (MUST) ser que está verificada, que no es válida o que no se ha podido comprobar todo. Lo que no se ha podido comprobar no se
debe (MUST NOT) dar por bueno ni por malo.

#### Scenario: Todo está bien

- **WHEN** se verifica una credencial recién sellada
- **THEN** está verificada, y cada comprobación dice qué ha visto

#### Scenario: Un servicio no responde

- **GIVEN** una credencial de nivel `T`
- **WHEN** no se puede preguntar si su certificado está revocado
- **THEN** la respuesta es que no se ha podido comprobar todo, y dice por qué

### Requirement: Cualquier cambio se nota

Una credencial en la que ha cambiado algo desde que se selló debe (MUST) ser rechazada, también si el cambio está en el sello o en lo que lleva
añadido.

#### Scenario: Una letra

- **WHEN** se cambia una letra del nombre del estudiante
- **THEN** no es válida, porque el sello está roto

#### Scenario: Un sello de tiempo de otra

- **WHEN** se le pone el sello de tiempo de otra credencial
- **THEN** no es válida

### Requirement: En quién se confía

El certificado del sello debe (MUST) llevar, paso a paso, hasta un prestador que estuviera autorizado cuando se selló, según las listas de
confianza europeas, o hasta una autoridad que haya elegido quien verifica. Cada paso tiene que ser de una autoridad.

#### Scenario: Un prestador de las listas

- **WHEN** el certificado es de un prestador que está en la lista de su país
- **THEN** es de confianza, y el resultado dice qué prestador y qué país

#### Scenario: El sello de una universidad, hecho con un certificado personal

- **GIVEN** una persona con un certificado auténtico, que lo usa para firmar otro a nombre de una universidad
- **WHEN** se verifica una credencial sellada con él
- **THEN** no es válida

#### Scenario: Un prestador que dejó de estar autorizado

- **WHEN** el prestador ya no estaba autorizado cuando se selló
- **THEN** no es válida

#### Scenario: El certificado de una persona

- **WHEN** una credencial está sellada con el certificado cualificado de una persona
- **THEN** no es válida, porque el sello tiene que ser de una organización

### Requirement: Cuándo se selló

La fecha del sello sólo debe (MUST) contar si la prueba un sello de tiempo de un servicio de confianza. Entonces se mira si el certificado era
bueno en ese momento; si no, si lo es ahora.

#### Scenario: El certificado se revocó después

- **GIVEN** una credencial con un sello de tiempo de confianza
- **WHEN** el certificado se revoca más tarde
- **THEN** la credencial sigue siendo válida

#### Scenario: El certificado ha caducado

- **GIVEN** dos credenciales, una de nivel `LTA` y otra de nivel `B`
- **WHEN** se verifican después de que caduque el certificado
- **THEN** la primera es válida y la segunda no

#### Scenario: Alguien escribe otra fecha

- **GIVEN** un certificado caducado
- **WHEN** alguien sella con él y escribe una fecha en la que todavía valía
- **THEN** no es válida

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

### Requirement: Sin conexión

Una credencial de nivel `LT` o `LTA` debe (MUST) poder verificarse sin red, con lo que lleva dentro y las listas que ya se hayan descargado.

#### Scenario: Años después

- **GIVEN** una credencial de nivel `LTA`, cuyo certificado ha caducado y cuya autoridad ya no responde
- **WHEN** se verifica sin conexión
- **THEN** está verificada

### Requirement: No se visita la dirección de un desconocido

No se debe (MUST NOT) pedir nada a una dirección que venga en la credencial antes de confiar en quien la ha sellado.

#### Scenario: Un certificado que no es de confianza

- **GIVEN** un certificado sin nadie de confianza detrás, que dice dónde preguntar por él
- **WHEN** se verifica la credencial
- **THEN** no es válida, y nadie ha preguntado en esa dirección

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
