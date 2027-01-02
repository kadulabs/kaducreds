# Entregar las credenciales

Para quien ya tiene las credenciales de una promoción [selladas](seal.md) y quiere dárselas a los estudiantes.

La credencial es el fichero `.sealed.jsonld`, y vale por sí solo: quien lo tenga lo puede enseñar y cualquiera lo puede
[comprobar](verify.md). Hay dos formas de entregarlo, y se pueden usar las dos:

- **En su cartera Europass**, con `kaducreds deposit`. Es una página de la Comisión Europea donde cada persona guarda sus credenciales, las
  comparte con un enlace y las descarga en PDF.
- **Por los medios de la universidad**, como un correo o su sede electrónica. Conviene decirle que no lo abra con un editor, y que lo puede ver en
  el [visor de Europass](https://europa.eu/europass/digital-credentials/viewer/).

## En la cartera Europass

Hacen falta tres cosas:

1. **El correo de cada estudiante**, en la columna `email` de [las notas](issue.md#las-notas). Va dentro de la credencial, y es lo que dice en qué
   cartera se deja.
2. **Un sello de las listas de confianza europeas, de nivel LT o LTA.** Es lo que
   [pide la Comisión](https://europass.europa.eu/en/how-issue-european-digital-credentials-learning), y LTA es el que usa `kaducreds` si no se le
   dice otro. Con el sello de prueba no se puede.
3. **Haber informado a los estudiantes.** Sus credenciales, con su nombre, su correo y sus notas, pasan a un servicio de la Comisión, con
   [sus condiciones de privacidad](https://europass.europa.eu/en/about-europass/protection-your-personal-data). Pregunta a la persona delegada de
   protección de datos de tu universidad.

La universidad no tiene que registrarse en ningún sitio. Si las credenciales dicen dónde mirar si están [anuladas](revoke.md), publica antes esa lista: sin
ella no se pueden comprobar del todo, y no se entregan.

> [!IMPORTANT]
> Una credencial que ya está en una cartera no se puede retirar desde aquí: sólo la puede borrar su dueño. Se puede [anular](revoke.md), y seguirá allí.
> Y el correo que le avisa ya ha salido.

### Antes, una prueba

Deja una en tu propia cartera, y mira qué recibe un estudiante:

```bash
kaducreds deposit credentials/0002-COM.sealed.jsonld --to tu-correo@example.org
```

Después, comprueba todas sin enviar nada. Dice cuáles están listas, y qué les pasa a las demás:

```bash
kaducreds deposit credentials/*.sealed.jsonld --dry-run
```

### Todas

```bash
kaducreds deposit credentials/*.sealed.jsonld
```

```text
✔ credentials/0001-COM-1.sealed.jsonld: entregada
✔ credentials/0002-COM.sealed.jsonld: entregada
✘ credentials/0003-COM-3.sealed.jsonld: La credencial no lleva el correo del estudiante, y no se sabe en qué cartera dejarla. […]
Entregadas: 2 de 3.
```

- **Antes de enviar cada una, la verifica.** Si algo está mal o no se ha podido comprobar, no la envía.
- **Van de una en una**, porque el servicio es de todos y comprueba cada sello: unos segundos por credencial.
- **Si el servicio falla, lo reintenta** durante un minuto. Si falla con dos seguidas, se para y dice cuántas quedan.
- **Si algo se queda a medias, repite la misma orden.** Las que ya están entregadas no se vuelven a enviar.

Lo sabe porque junto a cada credencial deja un justificante, como `0002-COM.wallet.json`, que dice a quién se entregó, cuándo y con qué enlace se ve.

> [!WARNING]
> El justificante tiene el correo del estudiante, y quien tenga ese enlace ve la credencial. Guárdalo como guardas las notas.

### Qué recibe el estudiante

Un correo de Europass, en el idioma principal del título, con el nombre de la universidad, una miniatura del diploma y un enlace para verla. Si ese
correo no tiene cartera, Europass le crea una temporal, y el mensaje lleva además la credencial. Cuando se registre con ese correo, la
encontrará en su cartera; si no lo hace, la temporal caduca.

### Lo que decide la universidad

En `kaducreds.json`, y no en cada orden, porque olvidarlo no tiene arreglo:

```json
{
  "wallet": {
    "notify": true,
    "temporaryWallet": true
  }
}
```

| Opción | |
|---|---|
| `notify` | Si Europass avisa al estudiante por correo. Si no se dice, sí |
| `temporaryWallet` | Si se crea una cartera temporal a quien no tiene. Si no se dice, sí. Con `false`, a esas personas hay que entregársela de otra forma: `deposit` dice cuáles son |
| `url` | Otra cartera que funcione igual, para hacer pruebas. En ella también valen los sellos en los que se confía [por la configuración](verify.md) |

## Lo que no se ha podido probar

Con un servicio simulado, que contesta como dice
[el código de la Comisión](https://code.europa.eu/qualifications-courses-and-credentials/european-digital-credentials), se han probado las
respuestas buenas, los rechazos y los fallos. Falta hacerlo con la cartera de verdad y un sello real. Las primeras veces, mira lo que llega.
