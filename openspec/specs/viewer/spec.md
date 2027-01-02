# viewer Specification

## Purpose

La página web donde cualquiera abre una credencial, sabe si es auténtica y lee lo que dice, y el servidor que la sirve.

## Requirements

### Requirement: Abrir una credencial y saber si es auténtica

El visor debe (MUST) abrir un fichero con una credencial, comprobarla igual que `kaducreds verify` y decir, antes que nada y con palabras corrientes, si
es auténtica, si no lo es o si no se ha podido comprobar todo.

#### Scenario: Una auténtica

- **WHEN** se abre una credencial sellada por quien la emite, en cuyo certificado se confía
- **THEN** dice que es auténtica, quién la ha sellado y cuándo

#### Scenario: Una que alguien ha cambiado

- **WHEN** se abre una credencial sellada en la que se ha cambiado un nombre
- **THEN** dice que no es válida, porque alguien la ha cambiado después de sellarla

#### Scenario: No se ha podido preguntar

- **WHEN** la autoridad del certificado no contesta
- **THEN** dice que no se ha podido comprobar todo y qué falta, y no dice que sea auténtica ni que sea falsa

#### Scenario: El nombre de otra

- **GIVEN** una credencial sellada por una organización que en ella se llama de otra forma
- **WHEN** se abre
- **THEN** como nombre de quien la emitió sale el del certificado, y al lado, el que dice la credencial

#### Scenario: Cada comprobación

- **WHEN** alguien quiere saber por qué
- **THEN** puede ver cada comprobación, con su resultado y su explicación

### Requirement: Una que no es válida no puede parecerlo

Si una credencial no es válida, todo lo que dice debe (MUST) verse marcado, también el diploma, y también en una captura de una parte de la página o
impreso. El color no puede ser lo único que lo diga.

#### Scenario: El diploma de una sin sellar

- **WHEN** se abre una credencial sin sellar y se mira su diploma en grande
- **THEN** sobre el diploma se lee que no es válida

### Requirement: Leer todo lo que dice

El visor debe (MUST) enseñar todo lo que dice la credencial, en cualquiera de los idiomas que tenga, sin repetirlo. Lo que no conoce debe (MUST) salir
con el nombre que tiene en el modelo europeo. Un texto que no está en el idioma de la página debe (MUST) decir en cuál está, para que un lector de
pantalla lo lea bien.

#### Scenario: Un título con partes

- **WHEN** se abre la credencial de un título completo
- **THEN** se ven la persona, el título y cada una de sus partes, con su calificación, sus créditos y lo que se sabe hacer al acabarla

#### Scenario: Una propiedad que nadie esperaba

- **WHEN** la credencial de otra universidad tiene una propiedad que el visor no conoce
- **THEN** se ve, con su nombre y su contenido

#### Scenario: En otro idioma

- **WHEN** la credencial está en español y en inglés, y se elige inglés
- **THEN** los textos y el diploma se ven en inglés, aunque la página esté en español

### Requirement: La imagen es la de la universidad

El nombre, la web, el color y el logotipo deben (MUST) salir de `kaducreds.json`. Sin él, el visor debe (MUST) funcionar sin la imagen de nadie.

#### Scenario: Con configuración

- **WHEN** se arranca con la configuración de la Universidad de Ejemplo
- **THEN** la página lleva su nombre, su color y su logotipo

### Requirement: Para cualquier persona y en cualquier pantalla

El visor debe (MUST) poder usarse en español y en inglés, sólo con el teclado, con un lector de pantalla y en un móvil de 320 píxeles de ancho, y cumplir
las WCAG 2.2 en el nivel AA.

#### Scenario: Sólo con el teclado

- **WHEN** alguien abre una credencial sin usar el ratón
- **THEN** llega al resultado, y el lector de pantalla se lo dice

#### Scenario: En un móvil

- **WHEN** se abre una credencial en una pantalla de 320 píxeles
- **THEN** se lee sin desplazarse hacia los lados

### Requirement: Nada se guarda

El servidor no debe (MUST NOT) guardar la credencial ni escribir en su registro nada de lo que dice. La página no debe (MUST NOT) pedir nada a otras
webs.

#### Scenario: Una comprobación que falla

- **WHEN** una comprobación falla por un error del programa
- **THEN** en el registro queda dónde ha sido, sin nada de la credencial

### Requirement: Un fichero no para el servicio

Un fichero que no es una credencial, que es demasiado grande o que está hecho para que no se acabe de comprobar debe (MUST) tener una respuesta clara, y
el visor debe (MUST) seguir atendiendo a los demás. Nada de lo que lleva dentro debe (MUST NOT) ejecutarse ni abrirse como un programa.

#### Scenario: Uno que no acaba

- **WHEN** comprobar un fichero tarda más de dos minutos
- **THEN** se abandona, se dice, y otra persona puede comprobar la suya mientras tanto

#### Scenario: Un enlace que es un programa

- **WHEN** la página web de la credencial es una dirección `javascript:`
- **THEN** se ve como un texto, y no se puede abrir

#### Scenario: No es una credencial

- **WHEN** se abre el PDF del diploma en lugar del `.jsonld`
- **THEN** dice que ese fichero no es una credencial, y cuál hay que abrir
