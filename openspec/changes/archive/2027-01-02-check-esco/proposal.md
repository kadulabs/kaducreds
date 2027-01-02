# Propuesta

## Why

Un título puede decir con qué capacidades y ocupaciones de [ESCO](https://esco.ec.europa.eu/es) se corresponde. De cada una se copian a mano una
dirección, que acaba en 36 letras y cifras, y su nombre en cada idioma. Hoy sólo se mira que la dirección tenga esa forma. Una mal copiada, o la de al
lado, acaba sellada dentro de las credenciales de toda una promoción, y un sello no se retira.

Ya ha pasado. En nuestro propio ejemplo, una capacidad se llamaba «evaluar la información», y su dirección es la de «pensar de manera crítica». Era
su nombre en la primera versión de ESCO, y la segunda lo cambió, como el de otras 608. Desde entonces también se han retirado 304.

El prototipo del que sale este código preguntaba por cada dirección al servicio de ESCO. Aquí se había quedado fuera. Además preguntaba sin decir la
versión, y entonces el servicio contesta con la primera: daba por buenas las retiradas, y por inexistentes las 855 nuevas.

## What Changes

- `import`, `check` e `issue` comparan lo que el título dice de ESCO con ESCO: que cada dirección exista, y que su nombre sea el oficial en cada idioma.
  Lo que no cuadra es un error más del título, con su línea o su celda y con el nombre correcto.
- La primera vez se descarga ESCO entero del servicio de la Comisión Europea, y se guarda una copia. Son unos veinte segundos. Después se consulta la
  copia, sin conexión.
- Sólo se descarga si el título dice algo de ESCO.
- Si no se puede descargar, se dice, se sigue con lo demás y se termina con `3`: no se ha podido comprobar todo.
- Viene activado. Una universidad puede quitarlo, o decir otra versión de ESCO, en `kaducreds.json`.
- Se puede usar también como librería (RF-USO-01).

Está terminado cuando el error que tenía el ejemplo se detecta, y cuando una máquina que ya lo ha descargado lo comprueba sin conexión.

**Queda fuera:** buscar en ESCO desde el comando, y proponer capacidades para un título.

**Descartado:**

- *Preguntar por cada dirección al servicio.* Cada comprobación dependería de la red, y de un servicio de otros.
- *Llevar ESCO dentro del paquete.* Son tres megas que casi todo el mundo descargaría sin usarlos, y una versión nueva obligaría a publicar otra
  nuestra.
- *La descarga de la página de ESCO.* Pide un correo electrónico, y manda allí el enlace: no lo puede hacer un programa.
- *Corregir el nombre sin decirlo.* Si la dirección es la de otra capacidad, el nombre es lo único que lo descubre.
- *Un aviso en lugar de un error.* En la credencial, ese nombre dice ser el de ESCO (`prefLabel`): o lo es, o está mal.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `programme-data`: lo que un título dice de ESCO se compara con ESCO.
- `command`: qué pasa si no se puede descargar, y cómo se quita.

## Impact

Un fichero nuevo, `esco.ts`, y una sección en la configuración. `check` pasa a leer `kaducreds.json`, si lo hay. La copia ocupa tres megas en
`~/.cache/kaducreds`. Ninguna biblioteca nueva.
