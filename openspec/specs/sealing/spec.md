# sealing Specification

## Purpose

Poner a una credencial el sello electrónico de quien la emite, en el formato que aceptan Europass y los demás verificadores europeos, con la
clave donde cada universidad la tenga.

## Requirements

### Requirement: Los niveles del sello

El sello debe (MUST) ser una firma JAdES en el nivel que se pida: `B`, `T`, `LT` o `LTA`. Si no se dice ninguno, es `LTA`. La librería oficial
de la Comisión tiene que aceptar los cuatro.

#### Scenario: Sin decir el nivel

- **WHEN** se sella la credencial de ejemplo sin decir el nivel
- **THEN** el sello es de nivel `LTA`, y se puede verificar sin conexión

#### Scenario: Lo comprueba otro programa

- **GIVEN** una credencial sellada en cada nivel, con una clave RSA y con una ECDSA
- **WHEN** las valida la librería oficial de la Comisión
- **THEN** todas pasan, cada una en su nivel

#### Scenario: Subir de nivel

- **GIVEN** una credencial sellada en el nivel `T`
- **WHEN** se lleva al nivel `LTA`
- **THEN** es válida, y lo que ya tenía no ha cambiado

### Requirement: La credencial no cambia

Lo sellado debe (MUST) ser la credencial que se dio, con el mismo contenido y en el mismo orden.

#### Scenario: Se compara con la original

- **WHEN** se sella una credencial y se lee lo que hay dentro
- **THEN** es la original, carácter a carácter

### Requirement: Antes de sellar

Un sello no se puede retirar. No se debe (MUST NOT) sellar una credencial que no cumple el modelo, que dice que la emite otra organización o que
ya está sellada, ni con un certificado revocado. Las dos primeras comprobaciones se pueden saltar pidiéndolo.

#### Scenario: No cumple el modelo

- **WHEN** se intenta sellar una credencial a la que le falta algo obligatorio
- **THEN** no se sella, y el error dice qué falta

#### Scenario: La emite otra organización

- **GIVEN** un sello de «Otra Universidad»
- **WHEN** se intenta sellar una credencial que dice que la emite la Universidad de Ejemplo
- **THEN** no se sella, y el error dice los dos nombres

#### Scenario: El certificado está revocado

- **WHEN** se intenta sellar en el nivel `LTA` con un certificado revocado
- **THEN** no se sella, y el error dice desde cuándo lo está

#### Scenario: La clave responde con la firma de otra

- **GIVEN** un dispositivo o un prestador que firma con otra clave
- **WHEN** se sella
- **THEN** no se da nada por sellado, y el error lo dice

### Requirement: La clave, donde esté

La clave debe (MUST) poder estar en un fichero `.p12`, en un dispositivo que se use con PKCS#11 o en un prestador con la API del Cloud Signature
Consortium. A un prestador no se le debe (MUST NOT) enviar la credencial: sólo su huella.

#### Scenario: Un fichero

- **GIVEN** un `.p12` hecho con otro programa, cifrado con AES o con 3DES
- **WHEN** se sella con su contraseña
- **THEN** la credencial se verifica

#### Scenario: Un dispositivo

- **GIVEN** una clave que se ha metido en un HSM
- **WHEN** se sella con ella y con su PIN
- **THEN** la credencial se verifica, y la clave no ha salido del HSM

#### Scenario: Un prestador

- **WHEN** se sella con un prestador de firma remota
- **THEN** la credencial se verifica
- **AND** en lo que se le ha enviado no está el nombre del estudiante

### Requirement: Los secretos, en el entorno

La contraseña, el PIN y el secreto de un prestador deben (MUST) leerse de una variable de entorno. No se deben (MUST NOT) aceptar en la
configuración ni como opción del comando.

#### Scenario: Falta la contraseña

- **WHEN** se sella con un `.p12` y no está la variable
- **THEN** no se sella, y el error dice qué variable falta

#### Scenario: No es la correcta

- **WHEN** la contraseña o el PIN no son los suyos
- **THEN** el error lo dice, y no lo confunde con un fichero dañado o un dispositivo que no está

### Requirement: Un sello de prueba

Cualquiera debe (MUST) poder crear un sello en su máquina para probarlo todo, sin conexión y sin pedir nada a nadie. Tiene que verse que no vale:
lo dice su nombre, y nadie confía en él si no lo ha elegido.

#### Scenario: Probarlo todo

- **GIVEN** un sello de prueba recién creado
- **WHEN** se sella la credencial de ejemplo en el nivel `LTA` y se verifica con su configuración
- **THEN** está verificada, y el resultado dice que se confía en él por la configuración y no por las listas europeas

#### Scenario: Otra persona lo recibe

- **WHEN** alguien verifica esa credencial sin la configuración del sello de prueba
- **THEN** no es válida, porque su certificado no es de ninguna autoridad de confianza
