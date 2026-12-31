import { textOf } from '../elm/issuer.ts'
import type { Problem } from '../elm/validate.ts'
import { describeProblems, formatDate } from '../messages.ts'
import { levels } from '../seal/jades.ts'
import type { SealDetails, Verification } from '../verify.ts'

// What the commands say. In Spanish, as in all the project.

export const help = `Uso: kaducreds <orden> [opciones]

Órdenes:
  validate <fichero>       Comprueba que una credencial cumple el modelo europeo
  sign <fichero…>          Sella una credencial, o varias
  verify <fichero>         Comprueba una credencial sellada: si alguien la ha
                           cambiado, quién la ha sellado y si se puede confiar en él
  test-seal [carpeta]      Crea un sello de prueba, sin ningún valor, para probar
                           las demás órdenes (en ./test-seal si no se dice otra)

Opciones:
  --config <fichero>       La configuración (kaducreds.json si no se dice otra)
  --json                   Da el resultado en JSON (validate y verify)
  --offline                No usa la red (verify)
  --output <fichero>       Dónde dejar la credencial sellada (sign). Si no se dice,
                           diploma.jsonld se sella en diploma.sealed.jsonld
  --level <nivel>          ${levels.join(', ')} (sign). Si no se dice, el de la configuración, o LTA
  --skip-checks            Sella sin comprobar nada antes (sign). Sólo para pruebas
  --organization <nombre>  A nombre de quién es el sello (test-seal)
  --organization-id <id>   Su identificador, como VATES-Q0000000J (test-seal)
  --help, --version

Contraseñas y PIN: sólo en variables de entorno (KADUCREDS_PASSWORD, KADUCREDS_PIN
o KADUCREDS_CLIENT_SECRET, según dónde esté la clave).

Termina con 0 si todo está bien, 1 si la credencial no es válida, 2 si no se ha
podido hacer lo que se pedía y 3 si no se ha podido comprobar todo.
`

export const messages = {
  commandUnknown: (command: string) => `La orden «${command}» no existe.`,
  optionUnknown: (option: string) => `La opción «${option}» no existe.`,
  optionValueWrong: (option: string) =>
    `A la opción «${option}» le falta el valor, o tiene uno que no le corresponde.`,
  optionNotOf: (option: string, command: string) => `La opción «--${option}» no es de la orden «${command}».`,
  fileMissing: () => 'Falta el fichero de la credencial.',
  tooMany: (argument: string) => `Sobra «${argument}»: esta orden sólo admite uno.`,
  outputForOne: () => 'Con «--output» sólo se puede sellar una credencial.',
  organizationIncomplete: () => '«--organization» y «--organization-id» van siempre juntas.',
  seeHelp: () => 'Las órdenes y sus opciones: kaducreds --help',
  configMissing: (file: string) =>
    `No existe ${file}, donde se dice con qué clave se sella. Para probar sin ninguna: kaducreds test-seal`,
  sealMissing: (file: string) => `En ${file} falta «seal», donde se dice con qué clave se sella.`,
  fileNotReadable: (file: string, reason: string) => `No se puede leer ${file}: ${reason}`,
  fileExists: (file: string) => `${file} ya existe y no se ha tocado. Bórralo, o elige otro con --output.`,
}

export const fileReasons: Record<string, string> = {
  ENOENT: 'no existe',
  EACCES: 'no hay permiso',
  EISDIR: 'es una carpeta',
}

export const describeValidation = (problems: readonly Problem[]): string =>
  problems.length === 0
    ? '✔ La credencial cumple el modelo europeo.'
    : `✘ La credencial no cumple el modelo europeo:${describeProblems(problems)}`

export const describeSealing = {
  sealed: (file: string, output: string) => `✔ ${file} → ${output}`,
  failed: (file: string, reason: string) => `✘ ${file}: ${reason}`,
  summary: (sealed: number, total: number) => `Selladas ${sealed} de ${total}.`,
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
  same: ({ issuer }) => `La emite «${issuer}», que es quien la ha sellado.`,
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

const STATUS: Texts<'status'> = {
  'without-status': () => 'No dice dónde preguntar si la han anulado.',
  'not-checked': ({ type }) =>
    `Dice dónde preguntar si la han anulado (${type}), pero kaducreds aún no sabe hacerlo.`,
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
