# Propuesta

## Why

Con los datos de un título y sus notas salen títulos y microcredenciales, y nada más. Una universidad también da certificados de asistencia, diplomas de
cursos sin créditos o cartas de participación, y el modelo europeo los admite todos. Hoy se pueden sellar si se escriben con otro programa, pero:

- **Las reglas europeas obligan a que la credencial lleve una imagen dentro**, en cada idioma y en base64. Es lo más difícil de hacer para quien la escribe,
  y sin ella no es válida.
- **No se pueden anular**, porque el sitio en la lista sólo lo recibe lo que se genera aquí.
- **Hay que poner en todas lo mismo**: el contexto, las reglas que cumple, el identificador y las fechas.

El diploma que se dibuja hoy tampoco sirve para ellas: sólo entiende las credenciales que genera `issue`.

## What Changes

- `kaducreds sign` pone antes de sellar lo que le falta a la credencial, y dice qué ha puesto (RF-LIB-01). Lo que ya tiene no lo cambia nunca.
- El diploma se dibuja a partir de cualquier credencial del modelo europeo, y dice todo lo que puede interesar a una persona (RF-LIB-02).
- `kaducreds prepare` deja esas credenciales como se van a sellar, con su PDF, para verlas antes (RF-LIB-03).
- Si la universidad tiene una lista de anuladas, también se pueden anular (RF-LIB-04).
- `prepareCredential` hace lo mismo desde TypeScript.
- Lo que está mal en una credencial se explica en castellano, y con el nombre de la parte en la que está. Antes salía como lo dice la biblioteca que lo comprueba.
- Una nota con rótulo, como «Organiza: Unidad de Cultura Científica», se lee así en el diploma y en el visor. Es la forma que tiene el modelo europeo de
  llevar un dato que no es suyo.

Está terminado cuando el ejemplo, un certificado de asistencia de 50 líneas sin imagen ni fechas, se sella con una orden, se verifica, se ve en el visor y se
puede anular.

**Queda fuera:** escribir muchas a la vez con un modelo y una tabla, que es el cambio siguiente; que cada universidad diseñe su diploma; y rótulos del diploma en
otros idiomas que no sean castellano e inglés.

**Descartado:**

- *Hacer obligatoria la orden `prepare`.* Son dos pasos para quien ya sabe cómo queda. Quien quiera verla antes la tiene.
- *Que también lo haga `signCredential`, en la librería.* Quien la llama desde un programa espera que se selle lo que ha dado, sin cambios. Lo completa si
  lo pide.
- *Una imagen igual para todas, que diga sólo que se abra el visor.* Cumple las reglas, pero la cartera y los visores enseñan la imagen lo primero, y no diría nada.
- *Un campo libre en los datos de un título donde poner trozos del modelo europeo.* Mezcla dos formas de escribir lo mismo, y nadie lo ha pedido.

## Capabilities

### New Capabilities

- `own-credentials`: credenciales hechas con otro programa, desde que se escriben hasta que se sellan.

### Modified Capabilities

- `command`: `sign` completa antes de sellar, y `validate` dice si lo que falta se pone solo.
- `diploma`: sale de cualquier credencial.
- `viewer`: las notas con rótulo.
- `validation`: los problemas se entienden.

## Impact

Una orden nueva y una función nueva en la librería. Quien sella credenciales completas no nota ningún cambio. Las que les faltaba algo, que antes no se sellaban,
ahora sí.

El lector que convierte una credencial en partes, campos y valores pasa del visor a la librería, en `kaducreds/reading`: lo usan los dos, y no depende de Node.js.
