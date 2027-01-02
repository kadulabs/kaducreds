import type { Sent } from '../../api.ts'
import type { Checks, SealCode, SealDetails, WhyNotChecked } from 'kaducreds'
import type { PartKind } from '../../reading/document.ts'
import { provenName } from '../names.ts'
import { formatsOf } from './format.ts'

const formats = formatsOf('es')
const { day, dayOf, moment } = formats

type Details<Name extends keyof Checks> = Sent<Checks[Name]['details']>
/** The reason, and what it means. */
interface Reason {
  title: string
  text: string
}
const since = (details: Partial<Sent<SealDetails>>): string =>
  details.sealedAt ? `desde que se selló, el ${dayOf(details.sealedAt)}.` : 'desde que se selló.'
const signerOf = ({ signer }: Partial<Sent<SealDetails>>): string =>
  signer?.organization ?? signer?.name ?? '?'
const withoutSeal = 'Sin sello no se puede saber quién la hizo ni si la han cambiado.'

const seal: Record<SealCode, (details: Details<'seal'>) => Reason & { check: string }> = {
  sealed: (details) => ({
    title: 'Nadie la ha cambiado',
    text: since(details),
    check: details.sealedAt
      ? `Nadie ha cambiado nada desde que se selló, el ${moment(details.sealedAt)}.`
      : 'Nadie ha cambiado nada desde que se selló. No se sabe cuándo fue, porque ningún servicio de confianza lo demuestra.',
  }),
  'not-sealed': () => ({ title: 'No está sellada', text: withoutSeal, check: 'No tiene sello.' }),
  draft: () => ({
    title: 'Es un borrador',
    text: `Todavía no está sellada. ${withoutSeal}`,
    check: 'Es un borrador para el emisor web de Europass: está sin sellar.',
  }),
  malformed: () => ({
    title: 'El sello está mal hecho',
    text: 'No se puede leer, así que no demuestra nada.',
    check: 'No se entiende el sello que lleva.',
  }),
  broken: () => ({
    title: 'Alguien la ha cambiado',
    text: 'Se ha tocado después de sellarla. Lo que pone puede no ser lo que escribió quien la emitió.',
    check: 'Alguien la ha cambiado después de sellarla.',
  }),
  untrusted: (details) => ({
    title: 'El sello no es de nadie de confianza',
    text: 'Ninguna autoridad reconocida responde de quién lo puso. Cualquiera puede hacerse un sello así.',
    check: `El sello dice ser de «${signerOf(details)}», pero ninguna autoridad reconocida responde de ello.`,
  }),
  'service-withdrawn': ({ certificateIssuer }) => ({
    title: 'El sello no es de nadie de confianza',
    text: 'Quien dio el certificado del sello no estaba autorizado para darlo.',
    check: `«${certificateIssuer}», que dio el certificado del sello, no estaba autorizada en ese momento.`,
  }),
  'certificate-expired': ({ sealedAt, certificateValidUntil }) => {
    const text = sealedAt
      ? `No valía cuando se selló, el ${dayOf(sealedAt)}.`
      : `Caducó el ${dayOf(certificateValidUntil!)}, y nada demuestra que se sellara antes.`
    return {
      title: 'El certificado del sello había caducado',
      text,
      check: `El certificado del sello: ${text}`,
    }
  },
  'personal-certificate': (details) => ({
    title: 'La ha sellado una persona',
    text: 'Una credencial la tiene que sellar una organización.',
    check: `El sello es de una persona, «${signerOf(details)}», y no de una organización.`,
  }),
  revoked: ({ sealedAt, revocation }) => {
    const date = revocation?.revokedSince && dayOf(revocation.revokedSince)
    return {
      title: 'El certificado del sello está revocado',
      text: sealedAt
        ? 'Cuando se selló, ya no se podía usar. Pudo ponerlo otra persona.'
        : 'Ya no se puede usar, y nada demuestra que se sellara antes. Pudo ponerlo otra persona.',
      check: `El certificado del sello está revocado${date ? ` desde el ${date}` : ''}.`,
    }
  },
  'lists-unavailable': () => ({
    title: 'No sabemos si el sello es de fiar',
    text: 'No se han podido consultar las listas europeas de quién puede sellar.',
    check:
      'Nadie ha cambiado nada desde que se selló, pero no se sabe si quien lo hizo es de confianza: no se han podido consultar las listas europeas.',
  }),
  'revocation-unknown': ({ certificateIssuer }) => ({
    title: 'No sabemos si el certificado del sello está revocado',
    text: 'No ha contestado quien lo dio.',
    check: `Nadie ha cambiado nada desde que se selló, pero «${certificateIssuer}», que dio el certificado, no ha contestado si sigue valiendo.`,
  }),
}

/** Why it is not known if it is revoked. What is wrong in the list, its university will know. */
const notChecked: Record<WhyNotChecked, string> = {
  'seal-not-trusted': 'Sin un sello que valga, no se mira.',
  'type-unknown': 'Lo dice de una forma que este visor no conoce. Pregunta a quien la emitió.',
  offline: 'Este visor no tiene conexión.',
  'list-unavailable': 'La lista de quien la emitió no contesta. Vuelve a intentarlo más tarde.',
  'list-wrong': 'Donde dice que hay que mirarlo no está la lista de quien la emitió. Pregúntale.',
}

const kinds: Record<PartKind, string> = {
  person: 'De quien es',
  achievement: 'Lo que ha conseguido',
  assessment: 'Evaluación',
  activity: 'Actividad',
  entitlement: 'Derecho',
  claim: 'Otro dato',
  issuer: 'Quien la emite',
  credential: 'El propio fichero',
}

export const es = {
  formats,
  name: 'Castellano',

  viewer: 'Visor de credenciales digitales',
  languageOfPage: 'Idioma de la página',
  secondOpinion: '¿Quieres una segunda opinión?',
  europass: 'Visor oficial de Europass',
  madeWith: 'Hecho con Kadu Creds, software libre.',

  home: {
    title: 'Comprueba una credencial digital',
    lead: '¿Tienes un título o una microcredencial en un fichero? Ábrelo aquí y sabrás si es auténtico y qué dice. Sirve para los de cualquier universidad europea.',
    choose: 'Elegir el fichero',
    drop: 'o suéltalo en cualquier sitio de esta página.',
    endsWith: ['Su nombre acaba en ', ' o en '],
    privacy: (institution: string | undefined) =>
      `El fichero se envía ${institution ? `a ${institution}` : 'a este servidor'} solo para comprobarlo. No se guarda.`,
    dropNow: 'Suelta el fichero para comprobarlo',
    checked: 'Qué se comprueba',
    questions: [
      {
        title: 'Que nadie la ha cambiado',
        text: 'Se sella al emitirla. Si después alguien toca una sola letra, el sello deja de valer.',
      },
      {
        title: 'Quién la emitió de verdad',
        text: 'El sello lleva el nombre de quien lo puso, y una autoridad responde de que es suyo.',
      },
      {
        title: 'Si sigue vigente',
        text: 'Que ya vale, que no ha caducado y, si dice dónde mirarlo, que no la han anulado.',
      },
    ],
    onlyPaper: '¿Solo tienes un PDF o un papel?',
    askForIt: 'Así no se puede comprobar. Pide a quien te lo dio el fichero de la credencial.',
  },

  problems: {
    notCredential: (file: string) => ({
      title: `«${file}» no es una credencial`,
      text: 'Las credenciales son ficheros .jsonld o .json. Un PDF no se puede comprobar: pide el fichero original a quien te lo dio.',
    }),
    tooBig: (file: string, most: string) => ({
      title: `«${file}» ocupa demasiado`,
      text: `Ocupa más de ${most}, que es el máximo. ¿Seguro que es la credencial?`,
    }),
    tooDeep: (file: string) => ({
      title: `«${file}» no se puede leer`,
      text: 'Está hecho de una forma que no tiene ninguna credencial de verdad. No te fíes de él.',
    }),
    tooLong: (file: string) => ({
      title: 'Ha tardado demasiado',
      text: `No se ha podido acabar de comprobar «${file}». No sabemos si es auténtica.`,
    }),
    busy: () => ({
      title: 'Hay mucha gente comprobando credenciales',
      text: 'Espera un momento y vuelve a intentarlo.',
    }),
    failed: (file: string) => ({
      title: 'Algo ha fallado aquí',
      text: `No es culpa tuya ni del fichero. No se ha podido comprobar «${file}», así que no sabemos si es auténtica.`,
    }),
    addressNotAllowed: () => ({
      title: 'Este visor no abre credenciales de esa dirección',
      text: 'Solo abre las de algunas webs. Descarga el fichero de donde esté, y elígelo aquí.',
    }),
    addressNotFound: () => ({
      title: 'No hay ninguna credencial en esa dirección',
      text: 'La han quitado, o al enlace le falta un trozo. Pide el fichero a quien te lo envió.',
    }),
    addressFailed: (file: string) => ({
      title: 'La web donde está la credencial no contesta',
      text: `No se ha podido traer «${file}», así que no sabemos si es auténtica.`,
    }),
    offline: (file: string) => ({
      title: 'No hay conexión',
      text: `No se ha podido enviar «${file}». Comprueba tu conexión a internet y vuelve a intentarlo.`,
    }),
  },
  tryAgain: 'Volver a intentarlo',

  checking: {
    title: 'Comprobando la credencial…',
    usually: 'Suele tardar un par de segundos.',
    long: 'Estamos consultando las listas europeas de quién puede sellar. Puede tardar hasta medio minuto.',
    cancel: 'Cancelar',
  },

  verdict: {
    verified: 'Es auténtica',
    rejected: 'No es válida',
    undetermined: 'No se ha podido comprobar del todo',
  },
  /** What is over the diploma and the data. */
  mark: { rejected: 'NO VÁLIDA', undetermined: 'SIN COMPROBAR' },
  state: { rejected: 'No es válida', undetermined: 'Sin comprobar del todo' },
  lead: {
    rejected: 'No la aceptes. Si la necesitas, pide otra a la persona o pregunta a quien dice emitirla.',
    expired: 'La emitió quien dice, pero ya no vale. Pregúntale si hay otra más reciente.',
    'not-yet': 'La emitió quien dice, pero todavía no vale. Vuelve a comprobarla cuando llegue el día.',
    revoked: 'La emitió quien dice, pero después la anuló. Pregúntale si hay otra que la sustituya.',
    suspended: 'La emitió quien dice, pero la ha suspendido. Pregúntale hasta cuándo.',
    'not-valid': 'La selló quien dice emitirla, pero está mal hecha. Pídele que la vuelva a emitir.',
  },
  meanwhile: 'Mientras tanto, no la des por buena, ni tampoco por falsa.',
  seeChecks: 'Ver todo lo que se ha comprobado',

  reasons: {
    seal: (code: SealCode, details: Details<'seal'>): Reason => seal[code](details),
    issuer: {
      same: ({ issuer, seal: signer }: Details<'issuer'>): Reason => {
        const { name, written } = provenName(issuer, signer)
        return {
          title: `La emitió ${name}`,
          text: `El sello está a su nombre.${written ? ` En la credencial se llama «${written}».` : ''}`,
        }
      },
      'other-name': ({ issuer, seal: signer }: Details<'issuer'>): Reason => ({
        title: 'No sabemos si la selló quien la emite',
        text: `Dice que la emite ${issuer ?? '?'}, pero con el número fiscal de «${signer}», que es quien la selló. Averigua si son la misma organización.`,
      }),
      different: ({ issuer, seal: signer }: Details<'issuer'>): Reason => ({
        title: 'La ha sellado otra organización',
        text: `Dice que la emite ${issuer ?? '?'}, pero el sello está a nombre de «${signer}».`,
      }),
      'not-comparable': ({ issuer, seal: signer }: Details<'issuer'>): Reason => ({
        title: 'No sabemos si la selló quien la emite',
        text: `Dice que la emite ${issuer ?? '?'}, y el sello está a nombre de «${signer}». Puede que sean la misma organización.`,
      }),
      'not-proven': (): Reason => ({
        title: 'No se sabe quién la emitió',
        text: 'El sello no lo demuestra.',
      }),
    },
    validity: {
      /** If it expires and if it has been revoked are the same question for who asks it. */
      'in-force': (from: string | undefined, until: string | undefined, isNotRevoked: boolean): Reason => {
        const dates = [from && `desde el ${day(from)}`, until && `hasta el ${day(until)}`].filter(Boolean)
        const rest = [!until && 'No caduca', isNotRevoked && 'No la han anulado'].filter(Boolean)
        const sentences = [...(dates.length > 0 ? [dates.join(' ')] : []), ...rest]
        return { title: 'Sigue vigente', text: `${sentences.join('. ')}.` }
      },
      expired: (_: string | undefined, until: string | undefined): Reason => ({
        title: 'Ha caducado',
        text: `Valía hasta el ${day(until!)}.`,
      }),
      'not-yet': (from: string | undefined): Reason => ({
        title: 'Todavía no vale',
        text: `Empieza a valer el ${day(from!)}.`,
      }),
    },
    status: {
      'without-status': (): Reason => ({ title: '', text: '' }),
      // It is said with the dates.
      'not-revoked': (): Reason => ({ title: '', text: '' }),
      revoked: (): Reason => ({ title: 'La han anulado', text: 'Quien la emitió dice que ya no vale.' }),
      suspended: (): Reason => ({
        title: 'La han suspendido',
        text: 'Quien la emitió dice que, de momento, no vale.',
      }),
      'not-checked': ({ why }: Details<'status'>): Reason => ({
        title: 'No sabemos si la han anulado',
        text: notChecked[why!],
      }),
    },
    format: {
      valid: { title: '', text: '' },
      'not-valid': {
        title: 'No cumple el formato europeo',
        text: 'Le faltan datos obligatorios, o están mal puestos.',
      },
    },
  },

  file: {
    checkedAt: (date: string) => `Comprobada el ${moment(date)}`,
    language: 'Idioma de la credencial',
    print: 'Imprimir',
    another: 'Abrir otra',
  },

  summary: {
    title: 'Lo esencial',
    marked: 'Lo que dice',
    notToTrust: 'Lo que dice, que no es de fiar',
    withoutTitle: 'Credencial sin título',
    person: 'A nombre de',
    personSaid: 'Dice que es de',
    issuer: 'La emite',
    issuerSaid: 'Dice que la emite',
    issuerWritten: (name: string) => `En la credencial: ${name}`,
    date: 'Fecha',
    credits: 'Créditos',
    duration: 'Dedicación',
    level: 'Nivel',
    levelNote: 'del marco europeo, que va del 1 al 8',
    validity: 'Vigencia',
    validUntil: (date: string) => `Hasta el ${day(date)}`,
    doesNotExpire: 'Sin fecha de caducidad',
  },

  diploma: {
    page: (page: number) => `Página ${page}`,
    pageOf: (page: number, pages: number) => `Página ${page} de ${pages}`,
    alternative: {
      verified: (page: number) => `Página ${page} del diploma`,
      rejected: (page: number) => `Página ${page} del diploma, de una credencial que no es válida`,
      undetermined: (page: number) => `Página ${page} del diploma, de una credencial sin comprobar del todo`,
    },
    large: 'Ver en grande',
    previous: 'Anterior',
    next: 'Siguiente',
    close: 'Cerrar',
    onPaper: {
      verified: (date: string, where: string) =>
        `Copia en papel. Se comprobó el ${dayOf(date)}${where}, y era auténtica. Un papel no demuestra nada: comprueba el fichero.`,
      rejected: (date: string, where: string) => `Se comprobó el ${dayOf(date)}${where}.`,
      undetermined: (date: string, where: string) => `Se intentó el ${dayOf(date)}${where}.`,
    },
    stampOnPaper: { rejected: 'NO ES VÁLIDA.', undetermined: 'SIN COMPROBAR DEL TODO.' },
    at: (institution: string) => ` en ${institution}`,
  },

  said: {
    title: 'Todo lo que dice la credencial',
    parts: 'Partes de la credencial',
    seeing: 'Estás viendo',
    whatFor: 'El título y sus partes',
    who: 'Quién es quién',
    kinds,
    code: (code: string) => `Código ${code}`,
    grade: 'Nota',
    table: { name: 'Nombre', type: 'Tipo', date: 'Fecha', credits: 'Créditos', grade: 'Nota' },
    test: 'Prueba',
    weight: 'Cuenta',
    pieces: 'Partes',
    part: 'Parte del título',
    learned: 'Qué ha aprendido',
    aboutEsco: 'Las etiquetas son su nombre en ESCO, la clasificación europea de capacidades y ocupaciones.',
    inEsco: 'En ESCO',
    sections: {
      assessment: 'Cómo se evaluó',
      activity: 'Qué hizo',
      entitlement: 'A qué da derecho',
      claim: 'Además',
    },
    more: 'Más datos',
    yes: 'Sí',
    no: 'No',
    period: (from: string | undefined, until: string | undefined) =>
      from && until
        ? `Del ${day(from)} al ${day(until)}`
        : from
          ? `Desde el ${day(from)}`
          : `Hasta el ${day(until!)}`,
    notChecked: 'Lo dice quien la emite: aquí no se comprueba.',
    picture: 'Imagen de la credencial',
  },

  checks: {
    title: 'Qué se ha comprobado',
    states: { ok: 'Bien', failed: 'Mal', unknown: 'No se sabe', info: 'Solo informa' },
    names: {
      seal: 'Sello',
      issuer: 'Emisor',
      validity: 'Vigencia',
      status: 'Anulación',
      format: 'Formato',
      accreditation: 'Acreditación',
    },
    seal: (code: SealCode, details: Details<'seal'>) => seal[code](details).check,
    issuer: {
      same: ({ issuer, seal: signer }: Details<'issuer'>) =>
        `El sello está a nombre de ${signer ?? issuer}, que es quien dice emitirla.`,
      'other-name': ({ issuer, seal: signer }: Details<'issuer'>) =>
        `El sello está a nombre de «${signer}». Quien dice emitirla tiene su mismo número de identificación, pero se llama ${issuer ?? '?'}.`,
      different: ({ issuer, seal: signer }: Details<'issuer'>) =>
        `El sello está a nombre de «${signer}», y quien dice emitirla es ${issuer ?? '?'}.`,
      'not-comparable': ({ issuer, seal: signer }: Details<'issuer'>) =>
        `El sello está a nombre de «${signer}», y quien dice emitirla es ${issuer ?? '?'}. Con los datos que hay no se puede saber si son la misma organización.`,
      'not-proven': ({ issuer }: Details<'issuer'>) =>
        `Dice que la emite ${issuer ?? '?'}, pero sin un sello que valga nada lo demuestra.`,
    },
    validity: {
      'in-force': (from: string | undefined, until: string | undefined) =>
        `Vale${from ? ` desde el ${day(from)}` : ''}${until ? ` hasta el ${day(until)}` : `${from ? ' y' : ','} no tiene fecha de caducidad`}.`,
      expired: (_: string | undefined, until: string | undefined) => `Caducó el ${day(until!)}.`,
      'not-yet': (from: string | undefined) => `Empieza a valer el ${day(from!)}.`,
    },
    status: {
      'without-status': () =>
        'La credencial no dice dónde mirar si la han anulado. Si tienes dudas, pregunta a quien la emite.',
      'not-revoked': () => 'No está en la lista de las que ha anulado quien la emitió.',
      revoked: () => 'Está en la lista de las que ha anulado quien la emitió: ya no vale.',
      suspended: () => 'Está en la lista de las que ha suspendido quien la emitió: de momento, no vale.',
      'not-checked': ({ why }: Details<'status'>) =>
        `La credencial dice dónde mirar si la han anulado. ${notChecked[why!]}`,
    },
    format: {
      valid: 'Cumple el formato europeo de credenciales digitales.',
      'not-valid': 'No cumple el formato europeo de credenciales digitales.',
    },
    accreditation: {
      declared: (titles: readonly string[]) =>
        `Quien la emite dice que tiene ${formats.list(titles.map((title) => `«${title}»`))}. Lo dice ella: aquí no se comprueba.`,
      'without-accreditation': 'La credencial no dice nada de la acreditación de quien la emite.',
    },
    problems: (count: number) =>
      count === 1 ? 'Lo que está mal en el formato' : `Los ${count} fallos del formato`,
    /** They come from the European rules, that are in English. */
    problemsNote: 'Son para quien la ha hecho, tal y como los dan las reglas europeas.',
  },

  seal: {
    title: 'Detalles técnicos del sello',
    signer: 'A nombre de',
    identifier: 'Su identificador',
    certificateIssuer: 'Quién dio el certificado',
    certificateDates: 'El certificado vale',
    revocation: 'Revocado',
    notRevoked: (date: string) => `No, a ${dayOf(date)}.`,
    revokedSince: (date: string) => `Sí, desde el ${dayOf(date)}.`,
    revocationUnknown: 'No se sabe.',
    embedded: 'La prueba va dentro de la credencial.',
    sealedAt: 'Cuándo se selló',
    claimedDate: (date: string) => `Dice que el ${moment(date, true)}, pero nada de confianza lo demuestra.`,
    provenBy: 'Quién lo demuestra',
    level: 'Nivel',
    levels: {
      B: 'Solo el sello. Cuando el certificado caduque, ya no se podrá comprobar.',
      T: 'Se sabe cuándo se selló. Cuando el certificado caduque, puede que no se pueda comprobar.',
      LT: 'Lleva dentro todo lo que hace falta para comprobarla.',
      LTA: 'Se podrá comprobar también cuando el certificado haya caducado.',
    },
    trust: 'Por qué se confía',
    noTrust: 'No se confía.',
    trustUnknown: 'No se sabe: no se han podido consultar las listas europeas.',
    byConfiguration: (institution: string | undefined) =>
      institution
        ? `${institution} confía en su autoridad.`
        : 'Este visor está configurado para confiar en su autoridad.',
    notInLists: 'No está en las listas europeas.',
    byList: (provider: string, country: string) =>
      `${provider} está en la lista de confianza europea de ${country}.`,
    qualified: 'El certificado es cualificado: tiene el valor legal más alto en toda la Unión Europea.',
    reason: 'Motivo técnico',
  },

  /** The properties of the European model. The other ones are seen with the name that they have in it. */
  properties: {
    accreditation: 'Acreditación',
    accreditingAgent: 'Quién la acredita',
    additionalNote: 'Notas',
    address: 'Dirección',
    admissionProcedure: 'Admisión',
    altLabel: 'También llamado',
    applicationDeadline: 'Plazo de solicitud',
    assessedBy: 'Quién evaluó',
    attachment: 'Adjuntos',
    awardedBy: 'Quién lo otorga',
    awardingBody: 'Quién lo otorga',
    awardingDate: 'Fecha',
    awardingOpportunity: 'Convocatoria',
    birthName: 'Nombre de nacimiento',
    category: 'Tipo',
    citizenshipCountry: 'Nacionalidad',
    contactHour: 'Horas de clase',
    contactPoint: 'Contacto',
    countryCode: 'País',
    creditPoint: 'Créditos',
    creditReceived: 'Créditos',
    credentialProfiles: 'Tipo de credencial',
    dateIssued: 'Fecha',
    dateOfBirth: 'Fecha de nacimiento',
    dcType: 'Tipo',
    definition: 'Definición',
    description: 'Descripción',
    directedBy: 'Dirigido por',
    duration: 'Duración',
    eIDASIdentifier: 'Identificador europeo',
    educationLevel: 'Nivel europeo',
    educationSubject: 'Materia',
    educationalSystemNote: 'Sistema educativo',
    elmSubject: 'Tema',
    emailAddress: 'Correo',
    endDate: 'Fin',
    entitlementStatus: 'Estado',
    entitlesTo: 'Da derecho a',
    entitledBy: 'Le da derecho',
    entryRequirement: 'Requisitos',
    eqfLevel: 'Nivel europeo',
    evidence: 'Pruebas',
    evidenceStatement: 'Declaración',
    evidenceTarget: 'Qué demuestra',
    expirationDate: 'Caduca',
    expiryDate: 'Caduca',
    familyName: 'Apellidos',
    framework: 'Marco',
    fullAddress: 'Dirección',
    fullName: 'Nombre completo',
    gender: 'Sexo',
    generalisationOf: 'Incluye a',
    geographicName: 'Lugar',
    givenName: 'Nombre',
    grade: 'Nota',
    gradeStatus: 'Resultado',
    gradingScheme: 'Escala',
    grant: 'Ayuda',
    groupMemberOf: 'Pertenece a',
    hasPart: 'Partes',
    hasSubOrganization: 'Organizaciones que dependen de ella',
    homepage: 'Página web',
    idVerification: 'Identidad',
    identifier: 'Identificador',
    image: 'Imagen',
    influencedBy: 'Actividades',
    influences: 'Influye en',
    isPartOf: 'Forma parte de',
    isPartialQualification: 'Es una parte de una titulación',
    issuanceDate: 'Emitida',
    issued: 'Emitida',
    landingPage: 'Página web',
    language: 'Idioma',
    learningOpportunity: 'Curso',
    learningOutcome: 'Qué se aprende',
    learningOutcomeSummary: 'Para qué prepara',
    learningSchedule: 'Horario',
    learningSetting: 'Tipo de aprendizaje',
    legalName: 'Nombre',
    levelOfCompletion: 'Parte completada (%)',
    limitField: 'Ámbito',
    limitJurisdiction: 'Dónde vale',
    limitOccupation: 'Para qué ocupación',
    limitNationalOccupation: 'Para qué ocupación',
    limitOrganisation: 'En qué organización',
    limitQualification: 'Para qué titulación',
    location: 'Lugar',
    logo: 'Logotipo',
    maximumDuration: 'Duración máxima',
    maximumScore: 'Nota máxima',
    member: 'Miembros',
    memberOf: 'Pertenece a',
    minimumScore: 'Nota mínima',
    mode: 'Modalidad',
    nationalID: 'Documento de identidad',
    nqfLevel: 'Nivel nacional',
    patronymicName: 'Patronímico',
    phone: 'Teléfono',
    placeOfBirth: 'Lugar de nacimiento',
    priceDetail: 'Precio',
    provenBy: 'Evaluación',
    proves: 'Demuestra',
    providedBy: 'Quién lo ofrece',
    publisher: 'Quién lo publica',
    qualificationCode: 'Código de la titulación',
    registration: 'Identificación fiscal',
    relatedESCOSkill: 'Capacidades de ESCO',
    relatedSkill: 'Capacidades',
    report: 'Informe',
    resultDistribution: 'Resultados de los demás',
    reusabilityLevel: 'Para cuánto sirve',
    reviewDate: 'Revisión',
    scheduleInformation: 'Calendario',
    score: 'Puntuación',
    shortenedGrading: 'Nota respecto a los demás',
    spatialCode: 'Zona',
    specialisationOf: 'Es un tipo de',
    startDate: 'Inicio',
    status: 'Estado',
    subOrganizationOf: 'Depende de',
    supplementaryDocument: 'Más documentos',
    targetGroup: 'Para quién es',
    taxIdentifier: 'Identificación fiscal',
    temporal: 'Cuándo',
    termsOfUse: 'Condiciones de uso',
    thematicArea: 'Área',
    title: 'Nombre completo',
    validFrom: 'Vale desde',
    validUntil: 'Vale hasta',
    vatIdentifier: 'Identificación a efectos del IVA',
    verificationCheck: 'Comprobación',
    volumeOfLearning: 'Dedicación',
    workload: 'Dedicación',
  } as Readonly<Record<string, string>>,
  activityDescription: 'Contenidos',
}

export type Words = typeof es
