import type { Language } from '../languages.ts'

// The Word document in which the data of a programme are written: which tables it has, and which field of the programme
// each cell is. The template and the example are made from here, so they cannot say something that is not read.

/** How a cell is read. An object is a closed list: what is written in the document, and what it means. */
export type Kind =
  'text' | 'plain' | 'number' | 'date' | 'codes' | 'fields-of-study' | 'languages' | Readonly<Choices>
export type Choices = Record<string, string | boolean>

export interface Row {
  label: string
  /** Where it goes: `assessment/scale`. */
  field: string
  kind: Kind
  /** What has to be written, when what the schema says is only for JSON. */
  help?: string
  optional?: true
}

/** The heading of the columns with the texts. The first one of the document is the main language. */
export const languageNames: Readonly<Record<Language, readonly [string, ...string[]]>> = {
  es: ['Castellano', 'Español'],
  en: ['Inglés'],
}

/** What the document shows where nothing has been chosen yet. It is the same as an empty cell. */
export const placeholders = { choice: 'Elige…', date: 'Elige o escribe el día…' }

export const yesOrNo = { Sí: true, No: false }

const code = 'un código corto y único, sin espacios ni acentos, como «COM-1»'
const date = 'una fecha, como «6 de octubre de 2025»'

export const programmeRows: readonly Row[] = [
  { label: 'Código', field: 'code', kind: 'plain', help: code },
  { label: 'Tipo de título', field: 'kind', kind: 'text' },
  { label: 'Nombre', field: 'title', kind: 'text' },
  { label: 'De qué trata', field: 'description', kind: 'text', optional: true },
  { label: 'Para qué prepara', field: 'graduateProfile', kind: 'text', optional: true },
  { label: 'Quién lo organiza', field: 'organiser', kind: 'text', optional: true },
  { label: 'Página web', field: 'website', kind: 'plain', optional: true },
  { label: 'Créditos ECTS', field: 'ects', kind: 'number' },
  { label: 'Nivel europeo (EQF)', field: 'eqfLevel', kind: 'number' },
  {
    label: 'Áreas de estudio (ISCED-F)',
    field: 'fieldsOfStudy',
    kind: 'fields-of-study',
    help: 'los códigos ISCED-F 2013 de las áreas de estudio, separados por comas, como «0321, 0322»',
  },
  {
    label: 'Modalidad',
    field: 'mode',
    kind: { Presencial: 'in-person', 'En línea': 'online', Híbrida: 'hybrid' },
  },
  { label: 'Enseñanza', field: 'learningSetting', kind: { Formal: 'formal', 'No formal': 'non-formal' } },
  {
    label: 'Idiomas en que se imparte',
    field: 'teachingLanguages',
    kind: 'languages',
    help: 'los idiomas en que se imparte, separados por comas, como «español, inglés»',
  },
  { label: 'Empieza', field: 'start', kind: 'date', help: date },
  { label: 'Requisitos de acceso', field: 'entryRequirements', kind: 'text' },
  {
    label: 'Hay que acreditar los requisitos',
    field: 'entryMustBeProven',
    kind: yesOrNo,
    optional: true,
    help: 'si para obtener el título hay que haber acreditado los requisitos de acceso',
  },
]

/** The ones of a microcredential, and also almost all the ones of the final project. */
export const unitRows: readonly Row[] = [
  { label: 'Código', field: 'code', kind: 'plain', help: code },
  { label: 'Nombre', field: 'title', kind: 'text' },
  { label: 'De qué trata', field: 'description', kind: 'text' },
  { label: 'Créditos ECTS', field: 'ects', kind: 'number' },
  { label: 'Horas de trabajo', field: 'hours', kind: 'number' },
  { label: 'Semanas', field: 'weeks', kind: 'number', optional: true },
  {
    label: 'Empieza',
    field: 'start',
    kind: 'date',
    optional: true,
    help: `${date}. Si no la pones, la del título`,
  },
  {
    label: 'Se puede cursar suelta',
    field: 'standalone',
    kind: yesOrNo,
    optional: true,
    help: 'si se puede cursar sin el resto del título',
  },
  {
    label: 'Resultados de aprendizaje',
    field: 'learningOutcomes',
    kind: 'codes',
    help: 'los códigos de los que se consiguen, separados por comas, como «CON 1, HAB 2»',
  },
  { label: 'Cómo se evalúa', field: 'assessment/description', kind: 'text', optional: true },
  {
    label: 'Se califica',
    field: 'assessment/scale',
    kind: { 'De 0 a 10': '0-10', 'Apto o no apto': 'pass-fail' },
  },
  { label: 'Nota mínima', field: 'assessment/minimum', kind: 'number', optional: true },
  {
    label: 'Alguien vigila las pruebas',
    field: 'assessment/supervised',
    kind: yesOrNo,
    help: 'si alguien vigila las pruebas',
  },
  {
    label: 'Se comprueba la identidad',
    field: 'assessment/identityVerified',
    kind: yesOrNo,
    help: 'si se comprueba la identidad de quien las hace',
  },
]

/** A table with a row for each field: its heading is the name and the languages. */
export const formTables = {
  programme: { name: 'Título', rows: programmeRows },
  microcredential: { name: 'Microcredencial', rows: unitRows },
  // It cannot be studied without the rest.
  finalProject: { name: 'Proyecto final', rows: unitRows.filter(({ field }) => field !== 'standalone') },
} as const

/** A table with a row for each thing. The heading of its first column is its name. */
export interface ListTable {
  name: string
  /** The list to which the things go: of the programme or, if they have an owner, of it. */
  list: string
  /** The column that says to which parts of the programme, or to which learning outcomes, each row belongs. */
  owner?: { label: string; is: 'unit' | 'outcome' | 'any' }
  /** The field with the text that is in the columns of the languages. */
  text: string
  /** The field with what goes in the same cell after the text and a colon. */
  after?: Row
  /** The other columns. */
  columns: readonly Row[]
}

export const listTables: readonly ListTable[] = [
  {
    name: 'Resultado de aprendizaje',
    list: 'learningOutcomes',
    text: 'text',
    columns: [
      {
        label: 'Resultado de aprendizaje',
        field: 'code',
        kind: 'plain',
        help: 'un código único, como «CON 1»',
      },
      {
        label: 'Tipo',
        field: 'kind',
        kind: { Conocimiento: 'knowledge', Habilidad: 'skill', Competencia: 'competence' },
      },
    ],
  },
  {
    name: 'Prueba',
    list: 'assessment/parts',
    owner: { label: 'De', is: 'unit' },
    text: 'title',
    columns: [
      {
        label: 'Prueba',
        field: 'code',
        kind: 'plain',
        help: 'un código, como «SE 1». Es el de su columna en las notas',
      },
      { label: 'Peso (%)', field: 'weight', kind: 'number', optional: true },
    ],
  },
  {
    name: 'Requisito',
    list: 'assessment/requirements',
    owner: { label: 'De', is: 'unit' },
    text: 'title',
    columns: [
      {
        label: 'Requisito',
        field: 'code',
        kind: 'plain',
        help: 'un código, como «ASISTENCIA». Es el de su columna en las notas',
      },
    ],
  },
  {
    name: 'Asignatura de',
    list: 'subjects',
    owner: { label: 'Asignatura de', is: 'unit' },
    text: 'title',
    columns: [{ label: 'Créditos ECTS', field: 'ects', kind: 'number', optional: true }],
  },
  {
    name: 'Otro dato de',
    list: 'otherData',
    owner: { label: 'Otro dato de', is: 'any' },
    text: 'label',
    after: { label: 'Rótulo: texto', field: 'text', kind: 'text', optional: true },
    columns: [
      {
        label: 'Columna en las notas',
        field: 'column',
        kind: 'plain',
        optional: true,
        help: 'si cambia con cada estudiante, el nombre de su columna en las notas, como «REGISTRO»',
      },
    ],
  },
  {
    name: 'Capacidad de ESCO',
    list: 'esco',
    owner: { label: 'De', is: 'outcome' },
    text: 'label',
    columns: [{ label: 'Capacidad de ESCO', field: 'uri', kind: 'plain' }],
  },
  {
    name: 'Ocupación de ESCO',
    list: 'occupations',
    text: 'label',
    columns: [{ label: 'Ocupación de ESCO', field: 'uri', kind: 'plain' }],
  },
]

/** Everything that a university can call in another way. */
export const templateWords: ReadonlySet<string> = new Set(
  [
    ...Object.values(formTables),
    ...listTables.map(({ name, owner, columns }) => ({
      name,
      rows: [...columns, ...(owner ? [{ label: owner.label, kind: 'codes' as const }] : [])],
    })),
  ].flatMap(({ name, rows }) => [
    name,
    ...Object.values(languageNames).flat(),
    ...rows.flatMap(({ label, kind }) => [label, ...(typeof kind === 'object' ? Object.keys(kind) : [])]),
  ]),
)
