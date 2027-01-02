# Credenciales propias

Para quien quiere emitir algo que no es un título ni una microcredencial: un certificado de asistencia, el diploma de un curso sin créditos, una carta de
participación. O para quien ya tiene un programa que escribe credenciales, y sólo necesita sellarlas.

`kaducreds issue` [genera las credenciales](issue.md) de un título a partir de sus datos y sus notas. Lo demás lo escribes tú, en el formato europeo, y Kadu
Creds pone lo difícil: la imagen del diploma, los datos que son iguales en todas, el sello y la posibilidad de anularlas. Si son muchas iguales, basta con escribir
[una y una tabla](#muchas-iguales).

## Lo mínimo

Una credencial dice **quién la emite, a quién y qué acredita**. Nada más es obligatorio para empezar.
[El ejemplo](../examples/own-credential.jsonld) es la asistencia a un taller de ocho horas, y tiene 50 líneas:

```json
{
  "type": ["VerifiableCredential", "EuropeanDigitalCredential"],
  "issuer": { "…": "la universidad, con su NIF" },
  "credentialSubject": {
    "type": "Person",
    "givenName": { "es": "Inés" },
    "familyName": { "es": "Muestra Ejemplo" },
    "fullName": { "es": "Inés Muestra Ejemplo" },
    "hasClaim": {
      "type": "LearningActivity",
      "title": { "es": "Taller de divulgación científica" },
      "awardedBy": {
        "type": "AwardingProcess",
        "awardingBody": "https://example.org/#organisation",
        "awardingDate": "2026-11-20T00:00:00+01:00"
      },
      "workload": "PT8H"
    }
  }
}
```

Lo más fácil es copiar el ejemplo y cambiarlo. Qué más se puede decir está en
[la documentación del modelo europeo](https://github.com/european-commission-empl/European-Learning-Model), que se llama ELM y es de la Comisión Europea.

Lo que se acredita va en `hasClaim`, y su tipo decide cómo se lee el diploma:

| `type` | Para | El diploma dice |
|---|---|---|
| `LearningAchievement` | Algo superado: un curso, un título | ha obtenido |
| `LearningActivity` | Algo hecho: asistir a un taller, unas prácticas | ha participado en |
| `LearningAssessment` | Una prueba, con su nota | ha hecho |
| `LearningEntitlement` | Un derecho: acceder a unos estudios, ejercer una profesión | tiene derecho a |

**Un dato que el modelo no tiene** se pone en una nota con su rótulo. En el diploma y en [el visor](viewer.md) se lee «Organiza: Unidad de Cultura Científica»:

```json
"additionalNote": {
  "type": "Note",
  "subject": { "type": "Concept", "prefLabel": { "es": "Organiza" } },
  "noteLiteral": { "es": "Unidad de Cultura Científica" }
}
```

## Verla antes

```bash
kaducreds prepare asistencia.jsonld
```

```text
✔ asistencia.jsonld → credentials/asistencia.jsonld
  Le faltaba, y se le ha puesto: las reglas que cumple, el identificador, la fecha de emisión, desde cuándo vale, el título, el idioma y el diploma.
```

Deja dos ficheros en `credentials`, o donde diga `--output`: la credencial como se va a sellar, y su diploma en PDF. El color y el logotipo son los de
[`kaducreds.json`](issue.md#la-universidad):

![Diploma de la Universidad de Ejemplo: certifica que Inés Muestra Ejemplo ha participado en el Taller de divulgación científica, de 8 horas](images/own-diploma.png)

Lo demás que diga la credencial sale en las páginas siguientes. La primera puede ser [el diseño de tu universidad](diploma.md).

Si algo está mal no escribe nada, y lo dice:

```text
✘ asistencia.jsonld: La credencial no cumple el modelo europeo, y no se ha sellado:
  - awardingDate: tiene que ser una fecha con su hora, como «2026-11-20T00:00:00+01:00» (en AwardingProcess)
```

`kaducreds validate` dice lo mismo sin preparar nada.

## Muchas iguales

De un taller salen cuarenta certificados que sólo se diferencian en unos datos. Escribe uno, con **huecos** en lo que cambia, y pon lo demás en una tabla.

El hueco es el nombre de la columna entre llaves dobles. Éste es un trozo de [`attendance.jsonld`](../examples/attendance.jsonld):

```json
"fullName": { "es": "{{nombre}} {{apellidos}}" },
"contactPoint": {
  "type": "ContactPoint",
  "emailAddress": { "id": "mailto:{{correo?}}", "type": "Mailbox" }
},
"hasClaim": {
  "type": "LearningActivity",
  "title": { "es": "Taller de divulgación científica" },
  "workload": "PT{{horas}}H"
}
```

Y ésta, su tabla, [`attendance.csv`](../examples/attendance.csv). Se hace en una hoja de cálculo y se guarda como **CSV UTF-8**:

| id | nombre | apellidos | correo | fecha | horas | póster |
|---|---|---|---|---|---|---|
| 0201 | Marcos | Ejemplo Ejemplo | `marcos@example.org` | 2026-11-20 | 8 | Las abejas de la ciudad |
| 0202 | Inés | Muestra Ejemplo | `ines@example.org` | 2026-11-20 | 8 | |
| 0203 | Noa | Prueba Muestra | | 2026-11-20 | 4 | |

```bash
kaducreds check attendance.jsonld                   # qué columnas hacen falta
kaducreds check attendance.jsonld attendance.csv    # y si la tabla está bien
kaducreds issue attendance.jsonld attendance.csv
```

De cada fila salen la credencial, `0201-attendance.jsonld`, y su diploma en PDF. Míralas, y después [séllalas](#sellarla).

- **`id` es obligatoria**, y no puede estar repetida: da nombre a los ficheros. Puede ser el número de expediente. Mejor que no sea el DNI.
- **`{{correo?}}`, con interrogación, puede estar vacío.** Entonces ese dato no sale en la credencial, ni lo que sólo estaba para decirlo: sin correo, no hay
  `contactPoint`.
- **Las fechas** se escriben con el año delante, como 2026-11-20.
- **Las horas** van en `PT{{horas}}H`. Ocho horas y media son `PT8H30M`, así que para eso hace falta otra columna: `PT{{horas}}H{{minutos}}M`.
- **Las columnas que el modelo no usa** se dicen, y no pasa nada.

Si algo está mal, no se genera ninguna. Se dice todo, con su línea y sin el nombre de nadie:

```text
✘ asistencia.csv: hay 3 errores
  - Línea 4: falta «apellidos». Si no todos lo tienen, escribe {{apellidos?}} en el modelo.
  - Línea 4: «20/11/2026» no es una fecha. Se escribe con el año delante, como 2026-01-20.
  - Línea 5: el «id» ya está en la línea 3, y da nombre a los ficheros.
```

**Puedes hacer el modelo con una credencial que ya hayas emitido**, abriéndola sin sellar y poniendo los huecos. Lo que era sólo suyo no pasa a las demás: ni su identificador,
ni su fecha de emisión, ni su diploma, ni su sitio en la lista de anuladas. Y si te dejas el nombre o el DNI de esa persona, es un error.

## Sellarla

```bash
kaducreds sign credentials/asistencia.jsonld
```

[Como cualquier otra](seal.md). `prepare` no es obligatorio: `sign` también pone lo que falte, y dice qué ha puesto.

- **Lo que ya dice la credencial no se cambia nunca.** Si lleva su propio diploma, sus fechas o su identificador, se quedan.
- **Lo que no se puede saber no se inventa.** Sin quien la emite, o sin lo que acredita, no se sella.
- **Una credencial completa se sella tal cual**, letra por letra.

Después se [entrega](deliver.md) y se [comprueba](verify.md) como las demás.

## Poder anularla

Si en `kaducreds.json` está [la dirección de la lista de anuladas](revoke.md#prepararlo), `prepare` y `sign` le dan un sitio a cada credencial que no lo tenga, y
se anula con `kaducreds revoke`.

> [!WARNING]
> Ponle tú un identificador (`"id": "urn:credential:…"`, con un código único) si vas a preparar la misma credencial más de una vez. Si no lo tiene, recibe uno nuevo cada vez, y ocupa otro
> sitio de la lista. En un modelo, ese código puede ser `{{id}}`.

## Lo que no hace

- **Modelos con condiciones, cálculos o partes que se repiten.** Si cada persona tiene una lista distinta de asignaturas, escribe las credenciales con tu programa.
  `prepare` y `sign` admiten muchas a la vez: `asistencia/*.jsonld`.
- **Rótulos en otros idiomas.** «Dedicación» o «Fecha» están en castellano o en inglés. El diploma de una credencial en catalán tiene sus textos en catalán y los
  rótulos en inglés. Para otra cosa, dibuja el diploma con tu programa y ponlo en `individualDisplay`.
- **Otras letras.** Las del diploma son latinas: un nombre en griego o en cirílico sale con las del ordenador, si las tiene. Míralo antes de sellar.
