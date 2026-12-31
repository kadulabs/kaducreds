# La librería

Lo mismo que hace el comando, desde TypeScript o JavaScript, con Node.js 24 o posterior. Todavía no está publicada en npm: de momento se usa
desde una copia del repositorio.

```ts
import { readFile, writeFile } from 'node:fs/promises'
import { openKey, signCredential, validateCredential, verifyCredential } from 'kaducreds'

const credential = JSON.parse(await readFile('diploma.jsonld', 'utf8'))

const { valid, problems } = await validateCredential(credential)
if (!valid) console.log(problems) // [{ property: 'issuer', node: 'urn:credential:…', message: '…' }]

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

- **`openKey`** admite [las mismas claves que el comando](seal.md#la-configuración). Abre una vez el dispositivo, sella todas las que hagan
  falta y ciérralo.
- **Una clave que no esté en la lista**, como la de otro servicio de firma, es un objeto con `algorithm`, `chain`, `sign` y `close`: el tipo
  `SealKey`.
- **`verifyCredential`** nunca dice que sí por no haber podido comprobar algo: `result` es `verified`, `rejected` o `undetermined`.
- **`europeanLists({ cacheDirectory })`** guarda las listas de confianza en disco. Sin ella, cada proceso las descarga una vez.
- **`extendSeal`** sube de nivel un sello, o le añade otro sello de tiempo cuando pasen los años.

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
