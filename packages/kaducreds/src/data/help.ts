// What each field of the data of a programme is. The editors show it, and also the messages that say what is wrong.

const web = 'una dirección web, como "https://example.org"'
const code = 'un código corto y único, sin espacios ni acentos, como "COM-1"'

export const help = {
  institution: {
    name: 'el nombre oficial de la universidad',
    taxId: 'su NIF, como "Q0000000J". Tiene que ser el del certificado del sello',
    country: 'el país, con dos letras, como "ES"',
    address: 'su dirección postal',
    website: web,
    color: 'su color, con # y seis cifras o letras de la A a la F, como "#7b1e3a"',
    logo: 'el fichero de su logotipo, en SVG o PNG',
    logoForDark: 'si el logotipo está hecho para un fondo oscuro (true o false)',
    quality: 'su sistema interno de garantía de calidad',
    timeZone: 'su zona horaria, como "Atlantic/Canary". Si no se dice, "Europe/Madrid"',
  },
  quality: { name: 'cómo se llama', website: web },
  wallet: {
    url: 'la dirección de la cartera, con https://. Si no se dice, la de Europass',
    notify: 'si la cartera avisa por correo al estudiante (true o false). Si no se dice, sí',
    temporaryWallet: 'si se crea una cartera temporal a quien no tiene (true o false). Si no se dice, sí',
  },
  escoCheck: {
    check: 'si se comprueba lo que un título dice de ESCO (true o false). Si no se dice, sí',
    version: 'con qué versión de ESCO, como "v1.2.1"',
  },
  viewer: {
    sources:
      'las webs de las que el visor puede traer una credencial, con https:// y acabadas en «/», como ["https://example.org/credenciales/"]',
  },
  status: {
    list: 'la dirección donde publicas la lista de las credenciales anuladas, con https://, como "https://example.org/credenciales/estado.jsonld"',
    register:
      'el fichero donde se apunta qué sitio de la lista tiene cada credencial, y cuáles están anuladas. Si no se dice, "status-register.jsonl"',
  },
  word: {
    labels:
      'cómo se llaman en tu documento los rótulos de la plantilla de Word, como { "Créditos ECTS": "Crèdits ECTS" }',
  },
  programme: {
    language: 'el idioma principal, en el que están los textos que no dicen ninguno ("es" o "en")',
    code,
    kind: 'qué tipo de título es, como "Título de experto"',
    title:
      'el nombre del título, como tiene que salir en el diploma. Si las microcredenciales son sueltas, no se pone nada que sea sólo del título',
    description: 'de qué trata, en una o dos frases',
    graduateProfile: 'para qué prepara',
    organiser: 'qué departamento, centro o instituto lo organiza',
    website: web,
    ects: 'los créditos ECTS, un número mayor que 0',
    eqfLevel: 'el nivel del Marco Europeo de Cualificaciones, de 1 a 8 (el grado es 6, y el máster, 7)',
    fieldsOfStudy: 'las áreas de estudio, con su código ISCED-F 2013 entre comillas, como ["0321"]',
    mode: 'cómo se imparte ("in-person", "online" o "hybrid")',
    learningSetting: 'si es enseñanza formal ("formal") o no ("non-formal")',
    teachingLanguages: 'en qué idiomas se imparte, como ["es", "en"]',
    start: 'el día en que empieza, como "2026-10-01"',
    entryRequirements: 'qué hace falta para matricularse',
    entryMustBeProven:
      'si para obtener el título hay que haber acreditado los requisitos de acceso (true o false). Si es que sí, las notas llevan la columna entryProven',
    occupations: 'las ocupaciones de ESCO para las que prepara',
    learningOutcomes: 'todos los resultados de aprendizaje del título, con su texto',
    microcredentials: 'las microcredenciales que forman el título',
    finalProject: 'el proyecto final, si lo hay. Cuenta para el título, y no tiene credencial propia',
    otherData: 'otros datos del título que tienen que salir en su credencial, como quién lo aprobó',
  },
  learningOutcome: {
    code: 'un código único, como "CON 1"',
    kind: 'de qué tipo es ("knowledge", "skill" o "competence")',
    text: 'qué sabe o sabe hacer quien lo supera',
    esco: 'las capacidades de ESCO que le corresponden',
  },
  unit: {
    code,
    title: 'el nombre, sin «Microcredencial universitaria en», que se añade solo',
    description: 'de qué trata, en una o dos frases',
    ects: 'los créditos ECTS, un número mayor que 0',
    hours: 'las horas de trabajo del estudiante, contando las clases',
    weeks: 'cuántas semanas dura, un número entero',
    start: 'el día en que empieza, como "2026-10-01". Si no se dice, el del título',
    standalone:
      'si se puede cursar suelta, sin el resto del título (true o false). Sólo cuenta si es parte de uno',
    subjects: 'las asignaturas o los módulos que tiene',
    learningOutcomes:
      'los códigos de los resultados de aprendizaje que se consiguen, como ["CON 1", "HAB 2"]',
    assessment: 'cómo se evalúa',
    otherData: 'otros datos que tienen que salir en su credencial, como quién la aprobó',
  },
  otherData: {
    label: 'qué dato es, como "Aprobado por"',
    text: 'qué dice, si es lo mismo para todos',
    column: 'si es distinto para cada estudiante, el nombre de su columna en las notas, como "REGISTRO"',
  },
  subject: {
    title: 'el nombre de la asignatura o del módulo',
    ects: 'los créditos ECTS, un número mayor que 0',
  },
  assessment: {
    description: 'cómo es la evaluación, en una o dos frases',
    scale: 'cómo se califica: con un número ("0-10"), o como apto o no apto ("pass-fail")',
    minimum: 'la nota mínima para superarla, de 0 a 10. Si no se dice, un 5',
    supervised: 'si alguien vigila las pruebas (true o false)',
    identityVerified: 'si se comprueba la identidad de quien las hace (true o false)',
    parts: 'las pruebas que cuentan para la nota',
    requirements: 'lo que hay que cumplir y no puntúa, como asistir a un mínimo de clases',
  },
  part: {
    code: 'un código único en esta evaluación, como "SE 1". Es el nombre de su columna en las notas',
    title: 'en qué consiste',
    weight: 'cuánto cuenta para la nota, en tanto por ciento y sin decimales, de 1 a 100',
  },
  esco: {
    uri: 'su dirección en ESCO, como "http://data.europa.eu/esco/skill/…" (se busca en https://esco.ec.europa.eu)',
    label: 'su nombre en ESCO',
  },
} as const
