# validation Specification

## Purpose

Si una credencial cumple el modelo europeo de las credenciales de aprendizaje, y qué hay que corregir si no. Sirve antes de sellarla y al
verificarla.

## Requirements

### Requirement: Las reglas de la Comisión Europea

Una credencial debe (MUST) validarse con las reglas SHACL que publica la Comisión para las credenciales digitales europeas. El resultado dice
si es válida y, de cada problema, la propiedad, el elemento y el motivo.

#### Scenario: Una credencial correcta

- **WHEN** se valida la credencial de ejemplo
- **THEN** es válida y no tiene ningún problema

#### Scenario: Falta algo obligatorio

- **GIVEN** una credencial sin quien la emite
- **WHEN** se valida
- **THEN** no es válida, y un problema nombra la propiedad `issuer`

#### Scenario: Una propiedad que no existe

- **GIVEN** una credencial con una propiedad que no está en el modelo
- **WHEN** se valida
- **THEN** no es válida, y el problema dice cuál es

### Requirement: Sin conexión

Validar no debe (MUST NOT) pedir nada a la red, ni siquiera lo que la propia credencial diga que hace falta.

#### Scenario: Un contexto de otro sitio

- **GIVEN** una credencial con un contexto que no es de los europeos
- **WHEN** se valida
- **THEN** no es válida, el problema dice qué dirección es, y nadie la ha visitado

### Requirement: Lo que no es una credencial

Un fichero que no es JSON, o que no es una credencial, debe (MUST) dar un error que lo diga, y no una lista de problemas. El borrador que lee el
emisor web de Europass sí es una credencial.

#### Scenario: Un fichero de otra cosa

- **WHEN** se abre un documento de Word
- **THEN** el error dice que no es JSON y qué se espera

#### Scenario: Un borrador del emisor web

- **GIVEN** la credencial de ejemplo en la forma que lee el emisor web
- **WHEN** se valida
- **THEN** es válida

### Requirement: Un fichero hecho para bloquear

Un fichero con más de cien niveles, unos dentro de otros, no se debe (MUST NOT) leer: se dice que no puede ser una credencial, y se responde en el acto.

#### Scenario: Miles de niveles

- **WHEN** se valida o se verifica un fichero con cinco mil objetos uno dentro de otro, sellado o no
- **THEN** es un error que dice cuántos niveles se admiten

### Requirement: Los problemas se entienden

Lo que suele estar mal en una credencial escrita a mano debe (MUST) explicarse en castellano, con cómo se escribe si tiene una forma concreta, y debe (MUST) decir en qué
parte está: qué es y cómo se llama.

#### Scenario: Una fecha sin la hora

- **GIVEN** una credencial con la fecha `2026-11-20`
- **WHEN** se valida
- **THEN** se dice que tiene que ser una fecha con su hora, con un ejemplo, y en qué parte está
