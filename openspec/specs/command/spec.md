# command Specification

## Purpose

Cómo se usa Kadu Creds desde un terminal, desde otro programa y como librería.

## Requirements

### Requirement: La respuesta, para personas y para programas

`validate` y `verify` deben (MUST) decir el resultado en castellano o, con `--json`, con códigos que no cambian. El comando debe (MUST) terminar
con `0` si todo está bien, `1` si la credencial no es válida, `2` si no se ha podido hacer lo que se pedía y `3` si no se ha podido comprobar
todo.

#### Scenario: Otro programa lo usa

- **GIVEN** una credencial que alguien ha cambiado
- **WHEN** se verifica con `--json`
- **THEN** la respuesta lleva `rejected` y `broken`, y el comando termina con `1`

### Requirement: Un error dice qué hacer

Una orden mal escrita, una opción que no existe o un fallo de la configuración deben (MUST) decir cuál es. No se debe (MUST NOT) ignorar una
opción desconocida.

#### Scenario: Una opción mal escrita en la configuración

- **WHEN** la configuración tiene una opción que no existe
- **THEN** no se sella nada, y el error dice cuál es y en qué fichero

### Requirement: Muchas credenciales

`sign` debe (MUST) aceptar varios ficheros, abrir la clave una sola vez y seguir con los demás si uno falla.

#### Scenario: Una está mal

- **WHEN** se sellan cuatro, y a una le falta algo y otra no existe
- **THEN** se sellan las otras dos, se dice qué ha pasado con cada una y el comando termina con `2`

### Requirement: No se pierde nada

El resultado de sellar debe (MUST) ir a otro fichero, y no debe (MUST NOT) escribirse encima de uno que ya exista.

#### Scenario: Se sella dos veces

- **WHEN** se sella otra vez una credencial cuyo resultado ya está en el directorio
- **THEN** no se sella, el fichero que había no cambia y el error lo dice

### Requirement: Lo mismo desde una librería

Todo lo que hace el comando debe (MUST) poder hacerse desde TypeScript o JavaScript, con los mismos resultados. Los errores que puede resolver una
persona tienen un código.

#### Scenario: Se instala el paquete

- **GIVEN** el paquete, tal como se publica
- **WHEN** se instala en una máquina que no tiene el repositorio
- **THEN** el comando sella una credencial, que se verifica desde el repositorio

### Requirement: Comprobar antes de generar

`check` debe (MUST) comprobar un título, o un título y sus notas, sin escribir nada. Con las notas debe (MUST) decir qué recibiría cada estudiante, y
por qué no obtiene el título quien no lo obtiene.

#### Scenario: Con todo bien

- **WHEN** se comprueban los ejemplos
- **THEN** se ve qué ha superado cada estudiante, y termina con `0`

#### Scenario: Con errores

- **WHEN** hay algo mal en cualquiera de los dos ficheros
- **THEN** se dice todo, con el nombre del fichero y la línea, y termina con `1`

### Requirement: Generar las de una promoción

`issue` debe (MUST) dejar en un directorio las credenciales y sus PDF, con nombres que digan de quién y de qué son. Si alguno de esos ficheros ya existe, no
debe (MUST NOT) escribir ninguno.

#### Scenario: Listas para sellar

- **WHEN** se generan las del ejemplo
- **THEN** el directorio tiene un `.jsonld` y un `.pdf` por credencial, y `sign` las sella todas de una vez

#### Scenario: Otra vez

- **WHEN** se generan de nuevo en el mismo directorio
- **THEN** no cambia ningún fichero, y se dice por qué

#### Scenario: Sin universidad

- **WHEN** la configuración no dice cuál es la universidad
- **THEN** no se genera nada, y se dice qué falta y dónde se escribe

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

### Requirement: Credenciales de otro programa

`prepare` y `sign` deben (MUST) aceptar credenciales que no ha hecho Kadu Creds. `prepare` debe (MUST) dejar cada una, sin sellar, con su diploma en PDF. Si a una
credencial sólo le falta lo que se pone antes de sellar, `validate` debe (MUST) decirlo: sigue sin ser válida.

#### Scenario: Sólo le falta lo que se pone solo

- **GIVEN** una credencial sin diploma ni fechas
- **WHEN** se valida
- **THEN** no es válida, y se dice que lo que le falta lo pone `sign`

#### Scenario: Ya hay un resultado

- **WHEN** se prepara dos veces la misma credencial
- **THEN** la segunda no escribe nada, y el error dice qué fichero ya existe

### Requirement: Un modelo, con las mismas órdenes

`check` e `issue` deben (MUST) admitir un modelo y su tabla en el lugar de un título y sus notas. `check` debe (MUST) decir qué columnas necesita la tabla, y cuáles pueden tener celdas vacías.
Una columna que el modelo no usa se dice, y no es un error.

#### Scenario: Antes de hacer la tabla

- **WHEN** se comprueba sólo el modelo
- **THEN** se dicen las columnas que hacen falta

#### Scenario: Se generan

- **WHEN** se ejecuta `issue` con un modelo `asistencia.jsonld` y su tabla
- **THEN** de la persona `0201` salen `0201-asistencia.jsonld` y `0201-asistencia.pdf`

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
