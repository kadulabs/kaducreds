# La librería

Lo mismo que hace el comando, desde TypeScript o JavaScript, con Node.js 24 o posterior. Todavía no está publicada en npm: de momento se usa
desde una copia del repositorio.

```ts
import { readFile, writeFile } from 'node:fs/promises'
import { describeProblem, openKey, signCredential, validateCredential, verifyCredential } from 'kaducreds'

const credential = JSON.parse(await readFile('diploma.jsonld', 'utf8'))

const { valid, problems } = await validateCredential(credential)
if (!valid) console.log(problems.map(describeProblem)) // ['issuer: falta (en EuropeanDigitalCredential …)']

const key = await openKey({ type: 'p12', file: 'sello.p12' }) // la contraseña, en KADUCREDS_PASSWORD
try {
  const sealed = await signCredential(credential, { key })
  await writeFile('diploma.sealed.jsonld', JSON.stringify(sealed))
} finally {
  await key.close()
}

const { result, checks } = await verifyCredential(await readFile('diploma.sealed.jsonld'))
console.log(result, checks.seal.code) // 'verified' 'sealed'
```

## Generar

```ts
import { issueCredentials, openInstitution, readConfig, readGrades, readProgramme } from 'kaducreds'

const programme = readProgramme(await readFile('titulo.json'))
const records = readGrades(await readFile('notas.csv'), programme) // qué ha superado cada estudiante
const { institution } = await readConfig('kaducreds.json')

for await (const { student, code, credential, pdf } of issueCredentials({
  institution: await openInstitution(institution!),
  programme,
  records,
})) {
  await writeFile(`${student.id}-${code}.pdf`, pdf)
  await writeFile(`${student.id}-${code}.jsonld`, JSON.stringify(await signCredential(credential, { key })))
}
```

- **`isDegree(programme)`** dice si los datos son de un título, o de [microcredenciales sueltas](issue.md#una-microcredencial-suelta). Sin título, cada estudiante no
  tiene `award`.
- **`readProgrammeFromWord(contenido)`** lee el título de [un documento de Word](issue.md#en-word). Da `programme`, y en `ignored` las tablas que no ha leído.
- **`readProgramme`** y **`readGrades`** también admiten texto. Si algo está mal, el error lleva en `details.mistakes` todos los fallos, cada uno
  con su línea o, en un Word, con su tabla y su fila (`cell`), y `describeMistake` lo cuenta en castellano.
- **`openEsco({ cacheDirectory })`** abre [ESCO](issue.md#esco), y la primera vez lo descarga. Para comparar con él lo que dice un título, se pasa al leerlo:
  `readProgramme(contenido, { esco: await openEsco({ cacheDirectory }) })`. Si no, no se comprueba. Sin `cacheDirectory`, se descarga cada vez.
- **`issueCredentials`** las da de una en una, ya validadas y sin sellar. Los formatos están en [la guía](issue.md).
- **Con [una portada propia](cover.md)**, `institution.cover` es la ruta de su fichero. Antes de dar la primera se miran las portadas de todos, y si alguna queda mal el
  error es `cover-wrong`, con los fallos en `details.mistakes`. Cada uno dice en `diplomas` de quién es, si no es de todos.
- **`previewDiplomas({ programme, institution })`**, o `previewDiplomas({ credential }, { institution })`, da en `pdf` cómo va a quedar, con `covers` portadas y detrás las demás
  páginas, en `mistakes` lo que impediría generarlas y en `notes` lo que la portada dice y no tiene efecto.

## Completar las de otro programa

```ts
import { prepareCredential } from 'kaducreds'

const { credential, added, drawPdf } = await prepareCredential(await readFile('asistencia.jsonld'), { institution, status })
```

- **`signCredential` no completa nada**: sella exactamente lo que se le da. Si le puede faltar algo, llama antes a `prepareCredential`.
- **`added`** son las propiedades que no tenía. Si no le faltaba nada, `credential` es la misma.
- **`drawPdf`** sólo está si el diploma se ha dibujado aquí. De `institution` se usan los colores, el logotipo y la portada, y con `status` se puede [anular](#anular).
- **No la valida.** Lo que no se puede poner solo, como quien la emite, lo dice después `validateCredential`. Lo demás está en [la guía](own-credentials.md).

### Muchas, con un modelo y una tabla

```ts
import { issueFromTemplate, readRecords, readTemplate } from 'kaducreds'

const template = readTemplate(await readFile('asistencia.jsonld'))
console.log(template.columns) // [{ name: 'id', optional: false, … }, { name: 'nombre', … }]

const { records, unused } = await readRecords(await readFile('asistencia.csv'), template)
for await (const { id, credential, pdf } of issueFromTemplate({ records, institution, status })) {
  await writeFile(`${id}.pdf`, pdf)
  await writeFile(`${id}.jsonld`, JSON.stringify(await signCredential(credential, { key })))
}
```

- **`readRecords`** comprueba toda la tabla, y da las credenciales válidas y sin el diploma. Si algo está mal, `template-wrong` o `table-wrong` llevan en
  `details.mistakes` todos los fallos.
- **`issueFromTemplate`** las da de una en una, con su diploma y sin sellar. Los huecos se explican en [la guía](own-credentials.md#muchas-iguales).

### Leer cualquiera

Lo que dice cualquier credencial, en partes, campos y valores listos para enseñarlos, se lee con `readDocument(credential, 'es')`, de `kaducreds/reading`. Es lo
que usan el diploma y el visor, y funciona también en un navegador.

## Sellar y comprobar

- **`openKey`** admite [las mismas claves que el comando](seal.md#la-configuración). Abre una vez el dispositivo, sella todas las que hagan
  falta y ciérralo.
- **Una clave que no esté en la lista**, como la de otro servicio de firma, es un objeto con `algorithm`, `chain`, `sign` y `close`: el tipo
  `SealKey`.
- **`verifyCredential`** nunca dice que sí por no haber podido comprobar algo: `result` es `verified`, `rejected` o `undetermined`.
- **`europeanLists({ cacheDirectory })`** guarda las listas de confianza en disco. Sin ella, cada proceso las descarga una vez.
- **`extendSeal`** sube de nivel un sello, o le añade otro sello de tiempo cuando pasen los años.

## Entregar

```ts
import { depositCredential } from 'kaducreds'

const { status, viewerUrl } = await depositCredential(await readFile('diploma.sealed.jsonld'))
```

- **No se puede deshacer**, así que antes la verifica. `checkDeposit` hace lo mismo sin enviarla, y dice a qué correo iría.
- **`status`** es `deposited`, `already-there` si ya la tenía, o `without-wallet`, que **no** es una entrega: sólo pasa con
  `wallet: { temporaryWallet: false }`.
- **`wallet-rejected`** es un no a esa credencial. **`wallet-unavailable`** es que el servicio no funciona, después de reintentarlo: no insistas
  con las demás.
- **Guarda tú a quién se ha entregado ya.** Los justificantes los escribe el comando, y no la librería. Lo demás está en [la guía](deliver.md).

## Anular

```ts
import { openStatusRegister, sealStatusList } from 'kaducreds'

const register = await openStatusRegister('status-register.jsonl', 'https://example.org/credenciales/estado.jsonld')
issueCredentials({ institution, programme, records, status: register }) // cada una, con su sitio en la lista

const ids = ['urn:credential:5d0c2f1e-…']
const list = await sealStatusList(register.listWith(ids), { institution, key }) // lo que se publica
await register.revoke(ids)
```

- **Sella la lista antes de apuntarlo en el registro**: si el sello falla, no ha cambiado nada.
- **Una credencial de otro programa** también puede estar en la lista: se la pone [`prepareCredential`](#completar-las-de-otro-programa), con `status: register`.
- Lo demás está en [la guía](revoke.md).

## Los errores

Lo que puede resolver quien la usa es un `KaducredsError`. Su `code` no cambia entre versiones, y su `message`, en castellano, está escrito
para enseñarlo:

```ts
import { KaducredsError } from 'kaducreds'

try {
  await signCredential(credential, { key })
} catch (error) {
  if (error instanceof KaducredsError && error.code === 'credential-not-valid') console.log(error.message)
  else throw error
}
```
