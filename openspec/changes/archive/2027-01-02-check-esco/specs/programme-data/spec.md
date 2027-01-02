# Los datos de un título

## ADDED Requirements

### Requirement: Lo que se dice de ESCO es lo que dice ESCO

Cada capacidad y cada ocupación de ESCO que cita un título se debe (MUST) comparar con la versión vigente de la clasificación: su dirección tiene que
estar en ella, y su nombre tiene que ser el oficial en cada idioma. Lo que no cuadra es un error del título. Las mayúsculas y los espacios no cuentan.

#### Scenario: Una dirección que no está en ESCO

- **WHEN** una dirección tiene la forma correcta y ESCO no la tiene, porque está mal copiada o porque la ha retirado
- **THEN** se dice cuál es y en qué línea o celda está

#### Scenario: El nombre de otra capacidad

- **GIVEN** una dirección que existe, con un nombre que no es el suyo en uno de los idiomas
- **WHEN** se comprueba el título
- **THEN** se dice cuál es el nombre oficial

#### Scenario: Todo a la vez

- **GIVEN** un título con un error de ESCO y otro de sus créditos
- **WHEN** se comprueba
- **THEN** se dicen los dos

### Requirement: ESCO se consulta sin conexión

ESCO se debe (MUST) descargar entero, del servicio oficial de la Comisión Europea, y se debe guardar una copia que sirva sin conexión para siempre. Así no
se dice a nadie qué títulos se preparan. Una descarga a medias no se debe (MUST NOT) tomar por ESCO.

#### Scenario: La segunda vez

- **GIVEN** una máquina que ya ha descargado ESCO
- **WHEN** se comprueba un título sin conexión
- **THEN** se compara con la copia

#### Scenario: Un título sin nada de ESCO

- **WHEN** un título no cita ESCO
- **THEN** no se descarga nada

#### Scenario: Faltan páginas

- **WHEN** el servicio da menos conceptos de los que dice tener
- **THEN** no se guarda la copia, y se dice que no se ha podido consultar
