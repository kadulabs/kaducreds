import type { Mistake } from '../data/mistakes.ts'
import type { Preview } from '../cover/preview.ts'
import { textOf } from '../elm/issuer.ts'
import type { Problem } from '../elm/validate.ts'
import { codesFor } from '../issue/issue.ts'
import { words } from '../issue/words.ts'
import type { Text } from '../languages.ts'
import { describeMistake, describeProblems, formatDate } from '../messages.ts'
import type { Award, StudentRecord, UnitResult } from '../programme/results.ts'
import { languagesOf } from '../programme/review-programme.ts'
import { type Programme, isDegree, unitsOf } from '../programme/schema.ts'
import { levels } from '../seal/jades.ts'
import type { StatusDetails, WhyNotChecked } from '../status/check.ts'
import type { TemplateColumn } from '../template/template.ts'
import type { SealDetails, Verification } from '../verify.ts'

// What the commands say. In Spanish, as in all the project.

export const help = `Uso: kaducreds <orden> [opciones]

Órdenes:
  import <documento>       Lee los datos de un título de un documento de Word (.docx)
                           hecho con la plantilla, y los deja en un .json
  check <título> [<notas>] Comprueba los datos de un título (.json) y sus notas, o un
                           modelo de credencial (.jsonld) y su tabla
                           (.csv), y dice qué ha superado cada estudiante
  preview <título>         Deja en un PDF cómo va a quedar el diploma de un título, de
                           una credencial o de un modelo, con un nombre corriente y con
                           uno muy largo, y dice qué no cabe
  issue <título> <notas>   Genera las credenciales de quienes han superado algo, o una
                           por cada fila de la tabla de un modelo, con su diploma en
                           PDF. Están sin sellar
  validate <fichero>       Comprueba que una credencial cumple el modelo europeo
  prepare <fichero…>       Deja como se van a sellar unas credenciales hechas con otro
                           programa, con su diploma en PDF, para verlas antes
  sign <fichero…>          Sella una credencial, o varias. A las hechas con otro programa
                           les pone antes lo que les falte, como el diploma
  verify <fichero>         Comprueba una credencial sellada: si alguien la ha
                           cambiado, quién la ha sellado y si se puede confiar en él
  deposit <fichero…>       Deja credenciales selladas en la cartera Europass de cada
                           estudiante. No se pueden retirar
  revoke [<cuál…>]         Anula credenciales, cada una con su fichero o su
                           identificador, y sella la lista que hay que publicar. Sin
                           ninguna, sólo prepara la lista
  test-seal [carpeta]      Crea un sello de prueba, sin ningún valor, para probar
                           las demás órdenes (en ./test-seal si no se dice otra)

Opciones:
  --cover <fichero>        Con otra portada que no es la de la configuración (preview)
  --config <fichero>       La configuración (kaducreds.json si no se dice otra)
  --json                   Da el resultado en JSON (check, validate y verify)
  --offline                No usa la red (verify)
  --output <dónde>         En qué fichero dejar los datos del título (import) o la
                           credencial sellada (sign) o la lista de anuladas (revoke), o
                           la vista previa (preview), o en qué carpeta las credenciales
                           (issue y prepare). Si no se dice, titulo.json,
                           diploma.sealed.jsonld, junto al registro, diploma-preview.pdf
                           y ./credentials
  --level <nivel>          ${levels.join(', ')} (sign y revoke). Si no se dice, el de la configuración, o LTA
  --dry-run                Comprueba qué se entregaría, sin enviar nada (deposit)
  --to <correo>            En la cartera de quién (deposit). Si no se dice, en la del correo
                           que lleva la credencial. También vale la dirección de una cartera
  --skip-checks            Sella sin comprobar nada antes (sign). Sólo para pruebas
  --organization <nombre>  A nombre de quién es el sello (test-seal)
  --organization-id <id>   Su identificador, como VATES-Q0000000J (test-seal)
  --help, --version

Contraseñas y PIN: sólo en variables de entorno (KADUCREDS_PASSWORD, KADUCREDS_PIN
o KADUCREDS_CLIENT_SECRET, según dónde esté la clave).

Termina con 0 si todo está bien, 1 si la credencial o los datos no son válidos, 2
si no se ha podido hacer lo que se pedía y 3 si no se ha podido comprobar todo.
`

export const messages = {
  commandUnknown: (command: string) => `La orden «${command}» no existe.`,
  optionUnknown: (option: string) => `La opción «${option}» no existe.`,
  optionValueWrong: (option: string) =>
    `A la opción «${option}» le falta el valor, o tiene uno que no le corresponde.`,
  optionNotOf: (option: string, command: string) => `La opción «--${option}» no es de la orden «${command}».`,
  fileMissing: () => 'Falta el fichero de la credencial.',
  documentMissing: () =>
    'Falta el documento de Word con los datos del título. La plantilla: https://github.com/kadulabs/kaducreds/blob/main/docs/issue.md#en-word',
  isWord: (file: string) => `${file} es un documento de Word. Antes hay que leerlo: kaducreds import ${file}`,
  programmeMissing: () => 'Falta el fichero con los datos del título, o el modelo de la credencial.',
  programmeAndGrades: () =>
    'Hacen falta dos ficheros: el de los datos del título y el de las notas, o un modelo y su tabla.',
  institutionMissing: (file: string, isThere: boolean) =>
    `${isThere ? `En ${file} no está` : `No existe ${file}, donde se dice cuál es`} la universidad que emite las credenciales («institution»). Con «--config» se dice otro fichero. Qué hay que poner: https://github.com/kadulabs/kaducreds/blob/main/docs/issue.md#la-universidad`,
  tooMany: (argument: string) => `Sobra «${argument}»: esta orden sólo admite uno.`,
  outputForOne: () => 'Con «--output» sólo se puede sellar una credencial.',
  toForOne: () => 'Con «--to» sólo se puede entregar una credencial.',
  withoutWallet: () =>
    'Ese correo no tiene cartera, y la configuración dice que no se cree una temporal. Entrégasela de otra forma.',
  receiptNotWritten: (file: string, reason: string) =>
    `está entregada, pero no se ha podido escribir el justificante ${file}: ${reason}`,
  receiptWrong: (file: string) =>
    `El justificante ${file} no se entiende, y no se sabe si ya está entregada. Míralo, y bórralo si no sirve.`,
  organizationIncomplete: () => '«--organization» y «--organization-id» van siempre juntas.',
  seeHelp: () => 'Las órdenes y sus opciones: kaducreds --help',
  configMissing: (file: string) =>
    `No existe ${file}, donde se dice con qué clave se sella. Para probar sin ninguna: kaducreds test-seal`,
  sealMissing: (file: string) => `En ${file} falta «seal», donde se dice con qué clave se sella.`,
  statusMissing: (file: string, isThere: boolean) =>
    `${isThere ? `En ${file} falta` : `No existe ${file}, donde se pone`} «status», que dice dónde se publica la lista de las credenciales anuladas. Cómo se prepara: https://github.com/kadulabs/kaducreds/blob/main/docs/revoke.md`,
  notRevoked: (name: string, reason: string) => `✘ ${name}: ${reason}\nNo se ha anulado ninguna.`,
  listNotWritten: (file: string, reason: string) =>
    `Están anotadas en el registro, pero no se ha podido escribir la lista ${file}: ${reason}\nCuando se pueda, repite la misma orden.`,
  fileNotReadable: (file: string, reason: string) => `No se puede leer ${file}: ${reason}`,
  notAPreview: (file: string) =>
    `${file} ya existe, y no es una vista previa. No se ha tocado. Elige otro con --output.`,
  fileExists: (file: string) => `${file} ya existe y no se ha tocado. Bórralo, o elige otro con --output.`,
}

export const fileReasons: Record<string, string> = {
  ENOENT: 'no existe',
  EACCES: 'no hay permiso',
  EISDIR: 'es una carpeta',
}

/** With which name each thing that a credential lacked is known. */
const ADDED: Record<string, string> = {
  individualDisplay: 'el diploma',
  credentialStatus: 'dónde mirar si está anulada',
  title: 'el título',
  primaryLanguage: 'el idioma',
  language: 'el idioma',
  id: 'el identificador',
  issued: 'la fecha de emisión',
  issuanceDate: 'la fecha de emisión',
  validFrom: 'desde cuándo vale',
}
const spanish = new Intl.ListFormat('es', { type: 'conjunction' })
const namesOf = (added: readonly string[]): string =>
  spanish.format(new Set(added.map((name) => ADDED[name] ?? 'las reglas que cumple')))

/** `added`: what it also lacks, and is put before sealing. */
export function describeValidation(problems: readonly Problem[], added: readonly string[] = []): string {
  if (problems.length > 0)
    return `✘ La credencial no cumple el modelo europeo:${describeProblems(problems)}${
      added.length > 0 ? `\n\nLo demás que le falta lo pone «kaducreds sign»: ${namesOf(added)}.` : ''
    }`
  if (added.length > 0)
    return `✘ La credencial todavía no cumple el modelo europeo. Le falta: ${namesOf(added)}.

Todo eso lo pone «kaducreds sign». Para ver antes cómo queda: kaducreds prepare`
  return '✔ La credencial cumple el modelo europeo.'
}

export const describeEsco = {
  downloading: (version: string) =>
    `Descargando ESCO ${version}, para comprobar lo que el título dice de él. Sólo la primera vez, y tarda unos segundos.`,
  unavailable: (reason: string) =>
    `? ${reason}
  Lo que el título dice de ESCO está sin comprobar. Repite la orden más tarde o, si no quieres comprobarlo, ponlo en kaducreds.json: "esco": { "check": false }`,
}

const MOST_MISTAKES = 50

export function describeMistakesOf(file: string, mistakes: readonly Mistake[]): string {
  const more = mistakes.length - MOST_MISTAKES
  const lines = mistakes.slice(0, MOST_MISTAKES).map((one) => `  - ${describeMistake(one)}`)
  const title = `✘ ${file}: ${mistakes.length === 1 ? 'hay un error' : `hay ${mistakes.length} errores`}`
  return [title, ...lines, ...(more > 0 ? [`  y ${more} más`] : [])].join('\n')
}

/** Where the PDF is goes the last: it is what one opens next. */
export function describePreview(
  file: string,
  { covers, mistakes, notes }: Preview,
  cover: string | undefined,
): string {
  const where = `${file}: ${covers} portadas, con un nombre corriente y con uno muy largo, y detrás las demás páginas.`
  const idle = notes.map((note) => `· ${describeMistake(note)}`)
  return mistakes.length > 0 && cover !== undefined
    ? [
        describeMistakesOf(cover, mistakes),
        ...idle,
        `Así no se pueden generar credenciales. Cómo queda está en ${where}`,
      ].join('\n')
    : [...idle, `✔ ${where}`].join('\n')
}

const languageNames = new Intl.DisplayNames(['es'], { type: 'language' })
const inSpanish = (text: Text): string => (typeof text === 'string' ? text : textOf(text)) ?? ''

/** For another program. */
export const toJson = (value: unknown): string => JSON.stringify(value, null, 2)
export const mistakesInJson = ({ file, mistakes }: { file: string; mistakes: readonly Mistake[] }): string =>
  toJson({
    correct: false,
    file,
    mistakes: mistakes.map((one) => ({ ...one, message: describeMistake(one) })),
  })

export const describeTemplate = {
  columns: (columns: readonly TemplateColumn[]) => {
    const [needed, optional] = [false, true].map((may) =>
      columns.filter((column) => column.optional === may).map(({ name }) => `«${name}»`),
    ) as [string[], string[]]
    return `✔ El modelo está bien. Su tabla necesita las columnas ${spanish.format(needed)}.${
      optional.length > 0 ? ` Y éstas, que pueden tener celdas vacías: ${spanish.format(optional)}.` : ''
    }`
  },
  records: (count: number, unused: readonly string[]) =>
    [
      `✔ La tabla está bien: ${credentials(count)}.`,
      ...(unused.length > 0 ? [describeTemplate.unused(unused)] : []),
    ].join('\n'),
  unused: (columns: readonly string[]): string =>
    `· El modelo no usa ${columns.length === 1 ? 'la columna' : 'las columnas'} ${spanish.format(columns.map((name) => `«${name}»`))}.`,
}

export function describeProgramme(programme: Programme): string {
  const languages = languagesOf(programme).map((one) => languageNames.of(one) ?? one)
  const units = unitsOf(programme)
  const width = Math.max(...units.map((unit) => unit.code.length))
  return [
    `✔ ${nameOf(programme)}. Las credenciales salen en ${spanish.format(languages)}.`,
    ...units.map((unit) => `  ${unit.code.padEnd(width)}  ${unit.ects} ECTS  ${inSpanish(unit.title)}`),
  ].join('\n')
}

function nameOf(programme: Programme): string {
  if (isDegree(programme))
    return `«${inSpanish(programme.title)}» (${programme.code}): ${programme.ects} ECTS`
  const { length } = programme.microcredentials
  return length === 1
    ? 'Una microcredencial suelta, que no es de ningún título'
    : `${length} microcredenciales sueltas, que no son de ningún título`
}

/** Without the names: what is written in a terminal can end in a record. */
export function describeRecords(records: readonly StudentRecord[], programme: Programme): string {
  const total = records.flatMap((record) => codesFor(record, programme)).length
  return [
    `✔ Notas de ${records.length === 1 ? 'un estudiante' : `${records.length} estudiantes`}: ${credentials(total)}.`,
    ...records.flatMap((record) => {
      const { student, results, award } = record
      const codes = codesFor(record, programme)
      const failed = results.filter(({ passed }) => !passed)
      return [
        `  ${student.id}: ${codes.length > 0 ? spanish.format(codes) : 'ninguna credencial'}`,
        ...failed.map((result) => `    ${result.unit.code}, sin superar: ${whyNot(result)}`),
        ...(!award || award.awarded ? [] : [`    Sin el título: ${whyWithoutAward(award)}`]),
      ]
    }),
  ].join('\n')
}

const credentials = (count: number): string => (count === 1 ? 'una credencial' : `${count} credenciales`)

const whyNot = ({ mark, requirementsNotMet }: UnitResult): string =>
  requirementsNotMet.length > 0
    ? `no cumple ${spanish.format(requirementsNotMet)}`
    : `la calificación es ${words.es.finalMark(mark)}`

const whyWithoutAward = ({ unitsMissing, entryNotProven }: Award & { awarded: false }): string =>
  [
    unitsMissing.length > 0 &&
      `${unitsMissing.length === 1 ? 'falta' : 'faltan'} ${spanish.format(unitsMissing)}`,
    entryNotProven && 'no consta que cumpla los requisitos de acceso (entryProven)',
  ]
    .filter(Boolean)
    .join(', y ')

export const describeImport = {
  ignored: (name: string) => `· La tabla «${name}» no es de la plantilla, y no se ha leído.`,
  done: (output: string) => `
Los datos están en ${output}. Lo siguiente, con las notas:

  kaducreds check ${output} notas.csv`,
}

const howToSeal = (directory: string, list: string | undefined): string =>
  `Aún no valen: hay que sellarlas.

  kaducreds sign ${directory}/*.jsonld${
    list
      ? `

Y antes de entregarlas, ${list} tiene que existir: es donde se mira si están anuladas. La prepara, sin anular ninguna:

  kaducreds revoke`
      : ''
  }`

export const describeIssuing = {
  issued: (file: string) => `✔ ${file}`,
  summary: (count: number, students: number, directory: string, list: string | undefined) =>
    count === 0
      ? 'Nadie ha superado nada todavía: no hay ninguna credencial.'
      : `${count === 1 ? 'Una credencial' : `${count} credenciales`} de ${students === 1 ? 'un estudiante' : `${students} estudiantes`}, con su PDF. ${howToSeal(directory, list)}`,
}

export const describePreparing = {
  prepared: (file: string, output: string, added: readonly string[]) =>
    [
      describeSealing.sealed(file, output),
      ...(added.length > 0 ? [`  Le faltaba, y se le ha puesto: ${namesOf(added)}.`] : []),
    ].join('\n'),
  next: (directory: string, list: string | undefined) => `\n${howToSeal(directory, list)}`,
}

export const describeRevoking = {
  revoked: (name: string) => `✔ ${name}: anulada`,
  before: (name: string, date: Date) => `· ${name}: ya se anuló el ${formatDate(date)}`,
  summary: ({
    output,
    list,
    revoked,
    assigned,
  }: {
    output: string
    list: string
    revoked: number
    assigned: number
  }) => `
La lista está en ${output}: ${revoked === 1 ? 'una anulada' : `${revoked} anuladas`} de ${assigned === 1 ? 'una credencial' : `${assigned} credenciales`}. Publícala en su dirección: hasta entonces no cuenta.

  ${list}`,
}

export const describeSealing = {
  sealed: (file: string, output: string) => `✔ ${file} → ${output}`,
  failed: (file: string, reason: string) => `✘ ${file}: ${reason}`,
  summary: (sealed: number, total: number) => `Selladas ${sealed} de ${total}.`,
}

export const describeDeposit = {
  deposited: (file: string) => `✔ ${file}: entregada`,
  'already-there': (file: string) => `✔ ${file}: ya estaba en su cartera`,
  before: (file: string, date: Date) =>
    `· ${file}: se entregó el ${formatDate(date)}, y no se vuelve a enviar`,
  ready: (file: string) => `✔ ${file}: lista para entregar`,
  failed: (file: string, reason: string) => `✘ ${file}: ${reason}`,
  stopped: (left: number) =>
    `La cartera ha fallado dos veces seguidas: ${left === 1 ? 'queda una' : `quedan ${left}`} sin intentar. Repite la misma orden más tarde. Las que ya están entregadas no se vuelven a enviar.`,
  summary: (right: number, total: number, dryRun: boolean) =>
    dryRun
      ? `Listas o ya entregadas: ${right} de ${total}. No se ha enviado nada.`
      : `Entregadas: ${right} de ${total}.`,
}

export const describeTestSeal = (config: string, organization: string): string =>
  `✔ Sello de prueba creado, a nombre de «${organization}». No tiene ningún valor: sólo sirve para probar.

Para usarlo:
  kaducreds sign credencial.jsonld --config ${config}
  kaducreds verify credencial.sealed.jsonld --config ${config}`

const SIGNS = { ok: '✔', failed: '✘', unknown: '?', info: '·' } as const
const RESULTS = {
  verified: '✔ Credencial verificada',
  rejected: '✘ La credencial no es válida',
  undetermined: '? No se ha podido comprobar todo',
} as const

type Texts<Name extends keyof Verification['checks']> = Record<
  Verification['checks'][Name]['code'],
  (details: Verification['checks'][Name]['details']) => string
>

const dateOf = (date: Date | undefined): string => (date ? formatDate(date) : '?')
const signerOf = ({ signer }: Partial<SealDetails>): string => {
  const { organization, organizationId, name } = signer ?? { name: '?' }
  return `«${organization ?? name}»${organizationId ? ` (${organizationId})` : ''}`
}
const because = (text: string, reason: string | undefined): string => (reason ? `${text} (${reason})` : text)

const FORMAT: Texts<'format'> = {
  valid: () => 'Cumple el modelo europeo.',
  'not-valid': ({ problems }) => `No cumple el modelo europeo:${describeProblems(problems)}`,
}

const SEAL: Texts<'seal'> = {
  sealed: (details) =>
    [`Es de ${signerOf(details)}, y nadie ha cambiado nada.`, ...aboutSeal(details)].join('\n'),
  'not-sealed': () => 'No está sellada.',
  draft: () => 'Es un borrador para el emisor web de Europass: está sin sellar.',
  malformed: ({ reason }) => because('No se entiende', reason),
  broken: () => 'Está roto: alguien ha cambiado la credencial después de sellarla, o el sello no es suyo.',
  untrusted: (details) =>
    `Dice que es de ${signerOf(details)}, pero su certificado no es de ninguna autoridad de confianza («${details.certificateIssuer}»).`,
  'service-withdrawn': ({ certificateIssuer }) =>
    `La autoridad que dio el certificado («${certificateIssuer}») no estaba autorizada en ese momento.`,
  'lists-unavailable': ({ reason }) =>
    because('No se han podido consultar las listas de confianza europeas', reason),
  'certificate-expired': ({ certificateValidUntil, sealedAt }) =>
    sealedAt
      ? `El certificado no estaba vigente cuando se selló, el ${dateOf(sealedAt)}.`
      : `El certificado caducó el ${dateOf(certificateValidUntil)}, y nada demuestra que se sellara antes.`,
  'personal-certificate': () => 'El certificado es de una persona, y no de una organización.',
  revoked: ({ revocation }) => `El certificado está revocado desde el ${dateOf(revocation?.revokedSince)}.`,
  'revocation-unknown': ({ reason }) =>
    because(
      'No se ha podido saber si el certificado está revocado',
      reason === 'offline' ? 'sin conexión' : reason,
    ),
}

function* aboutSeal({
  trust,
  qualification,
  sealedAt,
  claimedDate,
  level,
  revocation,
}: Partial<SealDetails>) {
  if (sealedAt) yield `Sellada el ${formatDate(sealedAt)}, según un sello de tiempo de confianza.`
  else if (claimedDate)
    yield `Dice que se selló el ${formatDate(claimedDate)}, pero nada de confianza lo demuestra.`
  if (trust?.kind === 'european-list')
    yield `Certificado ${qualification?.qualified ? 'cualificado ' : ''}de ${trust.provider}, en la lista de confianza de ${trust.country}.`
  if (trust?.kind === 'configuration')
    yield `Se confía en «${trust.name}» porque lo dice tu configuración, no porque esté en las listas europeas.`
  if (revocation?.revokedSince)
    yield `El certificado se revocó después, el ${formatDate(revocation.revokedSince)}: a este sello no le afecta.`
  yield `Nivel ${level}.`
}

const ISSUER: Texts<'issuer'> = {
  // The name of the certificate. The other one is only what the credential says.
  same: ({ seal }) => `La emite «${seal}», que es quien la ha sellado.`,
  'other-name': ({ issuer, seal }) =>
    `Dice que la emite «${issuer}», con el número de identificación de «${seal}», que es quien la ha sellado. Los nombres no se parecen: antes de darla por buena, averigua si son la misma organización.`,
  different: ({ issuer, seal }) => `Dice que la emite «${issuer}», pero la ha sellado «${seal}».`,
  'not-comparable': ({ issuer, seal }) =>
    `Dice que la emite «${issuer}» y la ha sellado «${seal}». Con lo que dicen la credencial y el certificado no se puede saber si son la misma organización.`,
  'not-proven': ({ issuer }) =>
    `Dice que la emite «${issuer ?? '?'}», pero sin un sello de confianza nada lo demuestra.`,
}

const VALIDITY: Texts<'validity'> = {
  'in-force': ({ until }) => (until ? `Vale hasta el ${formatDate(until)}.` : 'No caduca.'),
  expired: ({ until }) => `Caducó el ${dateOf(until)}.`,
  'not-yet': ({ from }) => `No vale hasta el ${dateOf(from)}.`,
}

const NOT_CHECKED: Record<WhyNotChecked, (details: Omit<StatusDetails, 'why'>) => string> = {
  'seal-not-trusted': () =>
    'Dice dónde preguntar si la han anulado. Sin un sello de confianza, no se pregunta.',
  'type-unknown': ({ type }) =>
    `Dice dónde preguntar si la han anulado, pero de una forma que kaducreds no conoce (${type || '?'}).`,
  offline: () => 'Sin conexión no se puede saber si la han anulado.',
  'list-unavailable': ({ reason }) => because('No se ha podido consultar la lista de las anuladas', reason),
  'list-wrong': ({ list, reason }) =>
    because(`En ${list ?? '?'} no está la lista de las anuladas de quien la emitió`, reason),
}

const STATUS: Texts<'status'> = {
  'without-status': () => 'No dice dónde preguntar si la han anulado.',
  'not-revoked': () => 'No está anulada, según la lista de quien la emitió.',
  revoked: () => 'Está anulada: quien la emitió dice que ya no vale.',
  suspended: () => 'Está suspendida: quien la emitió dice que, de momento, no vale.',
  'not-checked': ({ why, type, list, reason }) => (why ? NOT_CHECKED[why]({ type, list, reason }) : ''),
}

const ACCREDITATION: Texts<'accreditation'> = {
  declared: ({ titles }) =>
    `Dice que tiene ${titles.map((title) => `«${title}»`).join(', ')}. No se comprueba.`,
  'without-accreditation': () => 'No dice que tenga ninguna.',
}

export function describeVerification({ result, checks, credential }: Verification): string {
  const title = textOf(credential.displayParameter?.title)
  const { format, seal, issuer, validity, status, accreditation } = checks
  const lines: [string, string, string][] = [
    [SIGNS[format.state], 'Formato', FORMAT[format.code](format.details)],
    [SIGNS[seal.state], 'Sello', SEAL[seal.code](seal.details)],
    [SIGNS[issuer.state], 'Emisor', ISSUER[issuer.code](issuer.details)],
    [SIGNS[validity.state], 'Vigencia', VALIDITY[validity.code](validity.details)],
    [SIGNS[status.state], 'Anulación', STATUS[status.code](status.details)],
    [SIGNS[accreditation.state], 'Acreditación', ACCREDITATION[accreditation.code](accreditation.details)],
  ]
  const indent = ' '.repeat(18)
  const report = lines.map(
    ([sign, name, text]) => `  ${sign} ${name.padEnd(14)}${text.replaceAll('\n', `\n${indent}`)}`,
  )
  return [RESULTS[result] + (title ? `: «${title}»` : ''), '', ...report].join('\n')
}
