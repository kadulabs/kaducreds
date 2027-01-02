# Propuesta

## Why

Desde hoy una universidad puede poner su diseño de la primera página del diploma. Falta lo que hace que alguien lo use:

- **No tiene nombre.** «El diseño de la primera página del diploma» no lo dice nadie, y no deja claro que el resto no se diseña.
- **Sólo hay un ejemplo.** Quien quiere un diploma clásico, o uno vertical, empieza de cero.
- **Las demás páginas no van con ella.** Están hechas a juego con la portada de serie, sólo en horizontal: detrás de una portada clásica o de una vertical parecen de otro documento.
- **Un solo color.** Casi todas las universidades tienen dos.

## What Changes

- Se llama **portada**. En la configuración, `institution.cover` en lugar de `institution.diploma`, que nadie ha podido usar todavía: no hay ninguna versión publicada.
- Un segundo color, `institution.secondaryColor`, opcional. Si no se dice, es el primero.
- Las demás páginas tienen un aspecto neutro, con los dos colores, el nombre y el logotipo, y son verticales si la portada lo es.
- Seis portadas de ejemplo, en `examples/covers`: moderna, sobria, clásica, elegante, viva y vertical.
- `preview` enseña primero todas las portadas y después las demás páginas, y con `--cover` prueba una sin tocar la configuración.

Está terminado cuando las seis portadas se generan sin un solo error con todo el ejemplo, también con un nombre larguísimo y sin logotipo.

**Queda fuera:** elegir el orden o el contenido de las demás páginas.

**Descartado:**

- *Elegir una portada de ejemplo por su nombre, sin copiarla.* Cambiarla después cambiaría los diplomas de quien la usa.
- *Seguir admitiendo `institution.diploma`.* No hay nadie a quien se le rompa.
- *Que cada portada traiga también el aspecto de las demás páginas.* Lo que llevan depende de cada credencial, y nadie puede diseñar lo que no sabe cuánto va a ocupar.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `diploma`: la portada, el segundo color, las demás páginas y los ejemplos.
- `command`: `preview` y `--cover`.

## Impact

La carpeta `design` pasa a ser `cover`, y los errores `design-…`, `cover-…`. Las letras de las portadas de ejemplo son libres (OFL) y van con ellas; no forman parte del paquete.
Ninguna biblioteca nueva.
