# Propuesta

## Why

Una credencial sellada es un fichero, y a quien la ha ganado hay que dársela. La Comisión Europea tiene una cartera, la de Europass, donde cada
persona guarda las suyas, las comparte con un enlace y las descarga en PDF. Una universidad puede dejarlas ahí sin registrarse: basta con el
correo del estudiante. A mano son tres pantallas por credencial, y un título con cuatro partes y treinta estudiantes son más de cien.

Es la mitad de la [tercera etapa](../../../../docs/development/requirements.md#las-etapas) (RF-ENT-01).

El prototipo del que sale este código ya lo hacía, y se probó con la cartera de verdad en octubre de 2026. Al compararlo con
[el código de la Comisión](https://code.europa.eu/qualifications-courses-and-credentials/european-digital-credentials) y con cómo contesta hoy el
servicio aparecieron cosas que no bastaba con traducir:

- **En mantenimiento, la cartera contesta «200, correcto» con una página web.** Está así del 23 de diciembre de 2026 al 4 de enero de 2027. El
  prototipo la habría dado por depositada, con su justificante, y no la habría vuelto a enviar.
- **El justificante sólo miraba el nombre del fichero.** Una credencial corregida con el mismo nombre no se enviaba, y una prueba enviada a otro
  correo contaba como entregada al estudiante.
- **Con el servicio caído, insistía un minuto por estudiante**: con cien, casi dos horas.
- **El correo del estudiante va en la dirección de la petición**, y un fallo de la red lo escribía en la pantalla.

## What Changes

- `deposit` deja credenciales selladas en la cartera Europass del correo que llevan dentro, de una en una, y guarda un justificante de cada una.
- Antes de enviar comprueba la credencial entera, como `verify`. Lo que no se verifica no se envía.
- `--to` la envía a otra cartera, para probar con una propia, y `--dry-run` dice qué se enviaría sin enviar nada.
- Lo que decide la universidad, si se avisa por correo y si se crea una cartera temporal a quien no tiene, está en `kaducreds.json`.
- Todo se puede usar también como librería (RF-USO-01).

Está terminado cuando, contra un servicio simulado que contesta lo mismo que el de la Comisión, un lote que se corta a la mitad se completa
repitiendo la misma orden, sin enviar nada dos veces; y cuando con el servicio en mantenimiento nada consta como entregado.

**Queda fuera:** enviar las credenciales por correo desde la universidad, que ya tiene con qué hacerlo; otras carteras; y retirar una credencial,
que en la cartera sólo puede hacer su dueño.

**No se ha podido comprobar** contra el servicio de verdad: está parado, y sólo admite sellos de las listas de confianza europeas.

**Descartado:**

- *Enviar varias a la vez.* El servicio es compartido y comprueba cada sello; la Comisión pide no saturarlo.
- *Opciones para no avisar o no crear la cartera temporal.* Son decisiones de la universidad, no de cada envío, y olvidar una opción no se puede
  deshacer: el correo ya ha salido.
- *Preguntar «¿seguro?» antes de enviar.* Nadie lo lee, y otro programa no puede contestar. `--dry-run` enseña lo mismo con más detalle.

## Capabilities

### New Capabilities

- `delivery`: dejar una credencial en la cartera Europass de un estudiante.

### Modified Capabilities

- `command`: la orden `deposit`.

## Impact

Un fichero nuevo en la librería, `wallet.ts`, otro en el comando y una sección nueva en la configuración, `wallet`. Ninguna biblioteca nueva.
