# Propuesta

## Why

Para saber que una credencial la emite quien la ha sellado, se compara el número de identificación que dice la credencial con el del certificado. Si
coincidía, no se miraba el nombre, y se enseñaba el de la credencial.

Con eso, una empresa que tenga un sello auténtico puede escribir su propio número junto al nombre de una universidad. `verify` decía «La emite
«Universidad de Ejemplo», que es quien la ha sellado», y la daba por verificada. El número sólo lo mira quien ya sospecha.

## What Changes

- Si el número coincide y los nombres no se parecen, el resultado es que no se ha podido comprobar todo, con los dos nombres (RF-VER-04).
- El nombre que se enseña es siempre el del certificado, que es el que ha comprobado una autoridad.

Está terminado cuando una credencial así no sale como verificada, y cuando unas siglas o una tilde de más no molestan a nadie.

**Queda fuera:** las traducciones. Una universidad cuyo certificado y cuya credencial tienen nombres en idiomas distintos verá que no se ha podido
comprobar todo, y puede arreglarlo poniendo también el nombre del certificado.

**Descartado:**

- *Rechazarla.* El número es suyo: puede ser la misma organización con otro nombre.
- *Sólo enseñar los dos nombres.* Quien ve «verificada» no sigue leyendo.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `verification`: el nombre de quien la emite también cuenta.

## Impact

Un código nuevo en la comprobación del emisor, `other-name`. Una credencial que hoy sale verificada puede pasar a no estar comprobada del todo.
