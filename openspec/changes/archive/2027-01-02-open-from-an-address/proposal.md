# Propuesta

## Why

Para enseñar una credencial hay que enviar un fichero, y quien lo recibe tiene que guardarlo, encontrar el visor y elegirlo. En un currículum, en un perfil
o en un correo se pone un enlace.

## What Changes

- Un enlace al visor puede llevar la dirección de una credencial, y se abre sola (RF-VIS-03): `https://visor.example.org/#from=https://…`.
- La universidad dice en su configuración de qué webs puede traerlas, con `viewer.sources`. Si no dice ninguna, no trae nada.
- Desde el resultado se puede descargar el fichero, que es lo que vale.

Está terminado cuando un enlace abre la credencial sin elegir ningún fichero, y cuando no hay forma de que el servidor pida nada que no esté en esas webs.

**Queda fuera:** publicar las credenciales. Cualquier servidor web sirve los ficheros, y quién puede verlos lo decide la universidad. La guía dice qué tener
en cuenta.

**Descartado:**

- *Traer lo que diga cualquier enlace.* El servidor está dentro de la red de la universidad: un desconocido le haría pedir lo que sólo él puede ver, o
  descargar sin parar.
- *Que la traiga el navegador.* La web donde está la credencial tendría que permitirlo expresamente (CORS), casi ninguna lo hace, y la página dejaría de
  poder prometer que no pide nada a otras.
- *La dirección detrás de `?`.* Quien la tiene puede leer la credencial, y los servidores web apuntan lo que va ahí. Lo que va detrás de `#` no sale del
  navegador al abrir la página; el visor la envía después, donde no se apunta.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `viewer`: abrir una credencial que está en una dirección.

## Impact

Una sección nueva en `kaducreds.json`, `viewer`. El servidor tiene una dirección más, `/api/addresses`, y se conecta a las webs que se le digan.
