import type { Mistake } from './data/mistakes.ts'
import type { Problem } from './elm/validate.ts'
import type { Pkcs11Problem } from './keys/pkcs11.ts'
import { mistakeMessages } from './mistake-messages.ts'

// All that people read, except the texts of the commands, that are in `cli/texts.ts`. In Spanish, as in all the project.

export const formatDate = (date: Date): string =>
  date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Madrid',
  })

const listOf = (items: readonly string[]): string => items.map((item) => `\n  - ${item}`).join('')
const MOST_PROBLEMS = 15

/** What has to be written, for each type of data that is often wrong. */
const WANTED: Record<string, string> = {
  dateTime: 'una fecha con su hora, como «2026-11-20T00:00:00+01:00»',
  duration: 'una duración, como «PT8H», que son ocho horas',
  langString: 'un texto con su idioma, como { "es": "…" }',
}
/** The reasons that a person can understand. The others are said as they come. */
const REASONS: Record<string, (wanted: string, value: string) => string> = {
  MinCount: () => 'falta',
  MaxCount: () => 'hay más de los que puede haber',
  UniqueLang: () => 'hay más de un texto en el mismo idioma',
  Datatype: (wanted) => `tiene que ser ${WANTED[wanted] ?? wanted}`,
  Class: (wanted) => `no es lo que pide el modelo europeo${wanted && `: tiene que ser ${wanted}`}`,
  Node: (wanted) => `no es lo que pide el modelo europeo (${wanted})`,
  Or: () => 'no es ninguna de las cosas que admite el modelo europeo',
  'invalid property': () => 'no es una propiedad del modelo europeo',
  'relative @type reference': (_, value) => `«${value}» no es un tipo del modelo europeo`,
  'relative object reference': (_, value) =>
    `«${value}» está donde tiene que ir un objeto, o la dirección que lo identifica`,
  'unknown context': (_, value) => `«${value}» no es ninguno de los europeos`,
}

/** In which part of the credential. Inside the file, some have a name that is only of this time. */
function placeOf({ node, type, title }: Problem): string {
  const name = title ? `«${title}»` : /^(_:)?[bn]\d/.test(node ?? '') ? '' : node
  const place = [type, name].filter(Boolean).join(' ')
  return place && `(en ${place})`
}

export function describeProblem(problem: Problem): string {
  const { property, message, rule = '', value = '' } = problem
  const wanted = /<.*[/#](.+)>/.exec(message)?.[1] ?? ''
  const text =
    message === '∅'
      ? 'no tiene ninguna propiedad del modelo europeo'
      : (REASONS[rule]?.(wanted, value) ?? message)
  return [property && `${property}:`, text, placeOf(problem)].filter(Boolean).join(' ')
}

export function describeProblems(problems: readonly Problem[]): string {
  const more = problems.length - MOST_PROBLEMS
  const shown = problems.slice(0, MOST_PROBLEMS).map(describeProblem)
  return listOf(more > 0 ? [...shown, `y ${more} más`] : shown)
}

export function describeMistake({ code, line, path, cell, details }: Mistake): string {
  const text = (mistakeMessages[code] as (details: unknown) => string)(details)
  const place = [line && `línea ${line}`, cell ?? path].filter(Boolean).join(', ')
  return capitalize(place ? `${place}: ${text}` : text)
}

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)

/** All of them: who corrects a file wants to do it once. */
export const describeMistakes = (mistakes: readonly Mistake[]): string =>
  listOf(mistakes.map(describeMistake))

const PKCS11_PROBLEMS: Record<Pkcs11Problem, string> = {
  'pin-incorrect': 'el PIN no es correcto',
  'pin-locked': 'el PIN está bloqueado. Desbloquéalo con el PIN de administración del dispositivo',
  'pin-expired': 'el PIN ha caducado',
  'token-missing': 'el dispositivo no está conectado',
}

const NOT_WORD = {
  'old-or-encrypted':
    'es un documento antiguo (.doc) o tiene contraseña. Ábrelo en Word y guárdalo como «Documento de Word (.docx)», sin contraseña',
  'another-kind': 'no es un documento de Word. Tiene que ser un .docx',
  broken: 'no es un documento de Word (.docx), o está dañado',
}

const NOT_READABLE = 'no la entiende. Comprueba que cumple el modelo europeo: kaducreds validate'
/** By the code of the error of the Europass wallet. */
const WALLET_PROBLEMS: Readonly<Record<string, string>> = {
  'CR-0005': NOT_READABLE,
  'CR-0006': NOT_READABLE,
  'CR-0007':
    'el sello no le vale. Tiene que ser avanzado o cualificado, de las listas de confianza europeas, y de nivel LT o LTA',
  'WL-0001': 'el correo no es válido',
  'WL-0003': 'no existe ninguna cartera con esa dirección',
}

export const errorMessages = {
  // The credential
  'file-not-json': () => 'El fichero no es JSON. Una credencial es un fichero .jsonld o .json.',
  'not-a-credential': () =>
    'El fichero no es una credencial digital europea: no es del tipo EuropeanDigitalCredential ni VerifiableCredential.',
  'credential-too-deep': ({ most }: { most: number }) =>
    `El fichero tiene más de ${most} niveles, unos dentro de otros, y no se ha leído. Ninguna credencial de verdad los tiene.`,
  'credential-not-valid': ({ problems }: { problems: Problem[] }) =>
    `La credencial no cumple el modelo europeo, y no se ha sellado:${describeProblems(problems)}`,
  'issuer-not-of-the-seal': ({
    issuer,
    seal,
    sealId,
  }: {
    issuer: string
    seal: string
    sealId: string | undefined
  }) =>
    `La credencial dice que la emite «${issuer}», y el sello es de «${seal}»${sealId ? ` (${sealId})` : ''}. No se ha sellado.`,
  'already-sealed': () => 'La credencial ya está sellada.',
  'not-sealed': () => 'La credencial no está sellada.',

  // The data of a programme, and the grades
  'programme-wrong': ({ mistakes }: { mistakes: readonly Mistake[] }) =>
    `Los datos del título no están bien:${describeMistakes(mistakes)}`,
  'grades-wrong': ({ mistakes }: { mistakes: readonly Mistake[] }) =>
    `Las notas no están bien:${describeMistakes(mistakes)}`,
  'issued-not-valid': ({ code, problems }: { code: string; problems: Problem[] }) =>
    `La credencial de ${code} no cumple el modelo europeo. Es un fallo de Kadu Creds, y no de tus datos:${describeProblems(problems)}`,

  'word-not-readable': ({ why }: { why: keyof typeof NOT_WORD }) =>
    `El fichero no se puede leer: ${NOT_WORD[why]}.`,

  // The seal
  'seal-not-understood': ({ reason }: { reason: string }) => `El sello no se entiende (${reason}).`,
  'signature-not-understood': () => 'El dispositivo ha devuelto una firma que no se entiende.',
  'signature-not-of-the-seal': () =>
    'La firma que ha devuelto la clave no corresponde al certificado del sello. No se ha sellado nada.',
  'timestamp-url-missing': ({ level }: { level: string }) =>
    `El nivel ${level} necesita la dirección de un servicio de sellos de tiempo.`,
  'timestamp-service-failed': ({ url, reason }: { url: string; reason: string }) =>
    `El servicio de sellos de tiempo ${url} no ha dado ninguno: ${reason}`,
  'timestamp-not-valid': ({ reason }: { reason: string }) => `El sello de tiempo no es válido (${reason}).`,
  'certificate-revoked': ({ certificate, since }: { certificate: string; since: Date }) =>
    `El certificado «${certificate}» está revocado desde el ${formatDate(since)}. No se ha sellado nada.`,
  'chain-incomplete': ({ certificate, missing }: { certificate: string; missing: string }) =>
    `No se encuentra el certificado de la autoridad «${missing}», que hace falta para «${certificate}». Añádelo al fichero del certificado.`,
  'revocation-unavailable': ({ certificate, failures }: { certificate: string; failures: string[] }) =>
    failures.length === 0
      ? `El certificado «${certificate}» no dice dónde preguntar si está revocado.`
      : `No se ha podido saber si el certificado «${certificate}» está revocado:${listOf(failures)}`,

  // The wallet. Without the email of the student, that is not for a screen nor for a record
  'deposit-without-email': () =>
    'La credencial no lleva el correo del estudiante, y no se sabe en qué cartera dejarla. Dilo con «--to», o genérala otra vez con la columna «email».',
  'deposit-not-valid': () =>
    'La credencial no es válida, y no se ha enviado. Para saber por qué: kaducreds verify',
  'deposit-not-verified': () =>
    'La credencial no se ha podido comprobar del todo, y no se ha enviado. Para saber por qué: kaducreds verify',
  'deposit-seal-not-european': () =>
    'En el sello sólo se confía por tu configuración, y la cartera Europass sólo admite los de las listas de confianza europeas. No se ha enviado.',
  'wallet-rejected': ({ code, reason }: { code: string | undefined; reason: string }) =>
    `La cartera la ha rechazado: ${WALLET_PROBLEMS[code ?? ''] ?? reason}`,
  'wallet-unavailable': ({ reason }: { reason: string | undefined }) =>
    reason === undefined
      ? 'La cartera no está disponible: contesta con una página web, seguramente porque está en mantenimiento. No consta que se haya entregado.'
      : `La cartera no está disponible (${reason}). No consta que se haya entregado.`,

  // The list of the ones that are revoked
  'status-register-failed': ({ file, reason }: { file: string; reason: string }) =>
    `No se puede usar el registro de la lista de anuladas, ${file}: ${reason}`,
  'status-register-wrong': ({ file, line }: { file: string; line: number }) =>
    `El registro ${file} no se entiende a partir de la línea ${line}. Sin él no se sabe qué sitio de la lista tiene cada credencial: recupera una copia.`,
  'status-register-of-another': ({ file, list, other }: { file: string; list: string; other: string }) =>
    `El registro ${file} es de la lista ${other}, y no de ${list}. Cada lista tiene el suyo.`,
  'status-not-in-register': ({ id }: { id: string }) =>
    `${id} no está en el registro: o es de otra lista, o se generó sin decir dónde preguntar si está anulada. No se puede anular.`,
  'status-list-full': ({ list, size }: { list: string; size: number }) =>
    `La lista ${list} ya tiene ${size} credenciales, y no caben más. Pon en «status» otra dirección y otro registro, y guarda estos para anular las de antes.`,
  'status-list-not-of-the-seal': ({
    institution,
    seal,
    sealId,
  }: {
    institution: string
    seal: string
    sealId: string | undefined
  }) =>
    `La lista es de «${institution}», y el sello es de «${seal}»${sealId ? ` (${sealId})` : ''}. Nadie la creería, y no se ha sellado.`,

  // The key
  'secret-missing': ({ variable }: { variable: string }) =>
    `Falta la contraseña o el PIN. Ponlo en la variable de entorno ${variable}.`,
  'key-type-unknown': ({ type, types }: { type: unknown; types: readonly string[] }) =>
    `El tipo de clave «${String(type)}» no existe. Puede ser: ${types.join(', ')}.`,
  'key-file-not-readable': ({ file, reason }: { file: string; reason: string }) =>
    `No se puede leer la clave ${file}: ${reason}`,
  'key-without-certificate': ({ key }: { key: string }) =>
    `Ningún certificado corresponde a la clave ${key}.`,
  'key-kind-not-supported': ({ kind }: { kind: string }) =>
    `No se admiten las claves de tipo ${kind}. Tiene que ser RSA, o ECDSA con las curvas P-256, P-384 o P-521.`,
  'p12-wrong-password': () => 'La contraseña del fichero .p12 no es correcta.',
  'p12-not-valid': () => 'El fichero no es un .p12 o un .pfx, o está dañado.',
  'p12-without-key': () => 'El fichero .p12 no tiene ninguna clave privada.',
  'p12-not-supported': ({ what }: { what: string }) =>
    `El fichero .p12 usa un cifrado que no se admite (${what}), seguramente porque es antiguo. Vuelve a exportarlo con AES.`,
  'pkcs11-module-missing': () =>
    'Para usar un token o un HSM hace falta otra biblioteca. Instálala con: npm install pkcs11js',
  'pkcs11-token-not-found': ({ token }: { token: string | undefined }) =>
    token ? `No se encuentra el dispositivo «${token}».` : 'No hay ningún dispositivo conectado.',
  'pkcs11-key-not-found': ({ label }: { label: string | undefined }) =>
    `El dispositivo no tiene ninguna clave${label ? ` «${label}»` : ''} con su certificado.`,
  'pkcs11-failed': ({ reason, problem }: { reason: string; problem: Pkcs11Problem | undefined }) =>
    `El dispositivo ha dado un error: ${problem ? PKCS11_PROBLEMS[problem] : reason}`,
  'csc-failed': ({ url, reason }: { url: string; reason: string }) =>
    `El servicio de firma remota ${url} ha dado un error: ${reason}`,
  'csc-without-certificate': ({ credential }: { credential: string }) =>
    `El servicio de firma remota no ha dado el certificado de «${credential}».`,
  'csc-key-not-enabled': ({ credential, status }: { credential: string; status: string }) =>
    `La clave remota «${credential}» no se puede usar: su estado es «${status}».`,

  // The configuration
  'config-not-readable': ({ file, reason }: { file: string; reason: string }) =>
    `No se puede leer la configuración ${file}: ${reason}`,
  'config-option-unknown': ({ file, option }: { file: string; option: string }) =>
    `La opción «${option}» de ${file} no existe.`,
  'config-wrong': ({ file, mistakes }: { file: string; mistakes: readonly Mistake[] }) =>
    `La configuración ${file} no está bien:${describeMistakes(mistakes)}`,
  'logo-not-readable': ({ file, reason }: { file: string; reason: string }) =>
    `No se puede leer el logotipo ${file}: ${reason}`,
  'logo-not-an-image': ({ file }: { file: string }) => `El logotipo ${file} no es una imagen SVG ni PNG.`,
  'logo-too-big': ({ file, most }: { file: string; most: number }) =>
    `El logotipo ${file} ocupa más de ${most / 1000} kB.`,
  'level-unknown': ({ level, levels }: { level: unknown; levels: readonly string[] }) =>
    `El nivel «${String(level)}» no existe. Puede ser: ${levels.join(', ')}.`,
  'certificate-file-not-readable': ({ file, reason }: { file: string; reason: string }) =>
    `No se puede leer el certificado ${file}: ${reason}`,
  'test-seal-not-found': ({ directory, reason }: { directory: string; reason: string }) =>
    `En ${directory} no hay ningún sello de prueba (${reason}). Créalo con: kaducreds test-seal ${directory}`,
  'test-services-failed': ({ port, reason }: { port: number; reason: string }) =>
    `No se pueden arrancar los servicios del sello de prueba en el puerto ${port}: ${reason}`,

  // The network
  offline: () => 'sin conexión',
  'request-failed': ({ method, url, reason }: { method: string; url: string; reason: string }) =>
    `${method} ${url}: ${reason}`,
  'esco-unavailable': ({ version, reason }: { version: string; reason: string }) =>
    `No se ha podido consultar ESCO ${version}: ${reason}`,
  'esco-not-understood': () => 'el servicio no contesta lo que tiene que contestar',
  'list-without-https': ({ url }: { url: string }) => `${url} no usa HTTPS`,
  'lists-unavailable': ({ url, reason }: { url: string; reason: string }) =>
    `No se ha podido consultar la lista de prestadores de confianza ${url}: ${reason}`,
} as const
