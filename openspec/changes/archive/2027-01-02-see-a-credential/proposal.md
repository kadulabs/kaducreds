# Propuesta

## Why

Una credencial es un fichero `.jsonld`. Quien la recibe lo abre y ve tres mil líneas. Hoy, para leerla y saber si es auténtica, hay dos caminos: el
visor de Europass, que es de la Comisión Europea y al que se sube la credencial, o instalar Node.js y usar `kaducreds verify`, que dice si es auténtica
pero no qué hay dentro.

Ninguno sirve a quien lo necesita más: una empresa a la que alguien manda su título, o la secretaría de otra universidad. Y una universidad que emite
credenciales tiene que poder decirles «compruébela aquí» con su nombre y en su web.

## What Changes

- Una página web nueva, el visor: se abre en ella una credencial, y dice si es auténtica y todo lo que hay dentro, en español o en inglés.
- Un servidor pequeño que la comprueba, con las mismas reglas que `kaducreds verify`. No guarda nada.
- La imagen de la universidad sale de `kaducreds.json`, como en los diplomas.
- Una imagen Docker, para ponerlo en un servidor sin instalar nada más.

Está terminado cuando una credencial de ejemplo, sellada con un sello de prueba, se abre y se lee entera en un ordenador y en un móvil; cuando una
cambiada, sin sellar o de alguien en quien no se confía no puede confundirse con una buena; y cuando un fichero hecho para hacer daño no para el
servicio.

**Queda fuera:** abrir una credencial desde una dirección o desde la cartera de un estudiante, hacer un PDF con el resultado, y publicar la imagen
Docker, que llegará con la primera versión.

## Capabilities

### New Capabilities

- `viewer`: la página que abre, lee y comprueba una credencial, y el servidor que la sirve.

### Modified Capabilities

Ninguna.

## Impact

Un paquete nuevo, `packages/viewer`, que no se publica en npm. Dos bibliotecas nuevas que se usan (React y React DOM) y tres para desarrollarlo (Vite,
Playwright y axe), las mismas que en Kadu Forms. La librería exporta una función más, `userCacheDirectory`.
