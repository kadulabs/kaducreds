# Propuesta

## Why

El visor se había probado con el teclado y con axe, pero no con un lector de pantalla. Con Orca 48 y Firefox, al abrir una credencial se oía «Comprobando
la credencial…» y nada más: ni si es auténtica ni que no lo es. Además, las teclas de Orca para moverse por la página dejaban de funcionar.

El foco estaba en el título de «Comprobando…», que desaparece al llegar la respuesta. Cuando se quita de la página lo que tiene el foco, Orca salta por su
cuenta a lo siguiente, que es justo la respuesta, y no la dice. Pasó en dos de cuatro recorridos, los de las credenciales que se comprueban antes.

También fallaba al abrir lo que no es una credencial: se oía qué hacer, pero no qué había pasado.

## What Changes

- La zona principal de la página es siempre la misma, y tiene el foco mientras se comprueba (RNF-06).
- Un problema se dice entero: qué ha pasado y qué se puede hacer.
- Al cancelar, el foco vuelve al botón de elegir el fichero. Antes se perdía.
- Las pruebas del visor pasan también en Firefox y en WebKit, que es el motor de Safari y de cualquier navegador de un iPhone.

Está terminado cuando Orca dice la respuesta en cuanto llega, y las pruebas pasan en los tres navegadores.

**Queda fuera:** una prueba automática con Orca. Necesita una pantalla virtual, un sistema de sonido y medio minuto por recorrido. En su lugar hay una que falla
si se quita de la página lo que tiene el foco.

**Descartado:**

- *Un texto oculto que diga la respuesta (`aria-live`).* Con el foco bien puesto sobra, y otros lectores la dirían dos veces.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `viewer`: la respuesta se dice en cuanto llega.

## Impact

Sólo la página. No cambia nada para quien la ve.
