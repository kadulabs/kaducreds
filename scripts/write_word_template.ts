// Write the Word document in which a person gives the data of a programme, examples/programme-template.docx, and the same one filled
// in with the example, examples/programme.docx: node scripts/write_word_template.ts
//
// The tables, their labels and their closed lists come from packages/kaducreds/src/word/template.ts, and its looks from
// word_look.ts. Here is what the program does not read: the explanations, and the help of the fields that have none there.
import { readFile, writeFile } from 'node:fs/promises'
import { type Language, languages } from '../packages/kaducreds/src/languages.ts'
import {
  type Kind,
  type ListTable,
  type Row,
  formTables,
  languageNames,
  listTables,
  placeholders,
} from '../packages/kaducreds/src/word/template.ts'
import {
  characterStyles,
  color,
  fontTableXml,
  labelWidth,
  numberingXml,
  paragraphStyles,
  rowHeight,
  sectionXml,
  settingsXml,
  stylesXml,
  textWidth,
} from './word_look.ts'
import { declaration, escape, namespaces, wordPackage } from './word_package.ts'

type Json = Record<string, unknown>
type FormName = keyof typeof formTables

const mainLanguage = languages[0]

// ---------------------------------------------------------------------------------------------------------------------
// Sizes

/** Fields whose answer takes several lines. */
const longFields = new Set([
  'description',
  'graduateProfile',
  'entryRequirements',
  'assessment/description',
  'text',
])

/** The columns of the lists whose width is not the one of a code. */
const CODE_WIDTH = 1474
const columnWidths: Record<string, number> = {
  owner: 1361,
  uri: 2778,
  kind: 1644,
  weight: 964,
  ects: 1134,
  column: 1474,
}

/** How many empty rows the template has in each list. */
const emptyRows: Record<string, number> = {
  learningOutcomes: 12,
  subjects: 3,
  'assessment/parts': 6,
  'assessment/requirements': 2,
  esco: 6,
  occupations: 3,
  otherData: 4,
}

// ---------------------------------------------------------------------------------------------------------------------
// Texts

/** The help of the fields that have none in `the template`. Those of the final project can be different. */
const help: Record<string, string> = {
  'programme.kind': 'Como «Título de experto».',
  'programme.title': 'Como tiene que salir en el diploma.',
  'programme.description': 'En una o dos frases.',
  'programme.graduateProfile': 'En una o dos frases.',
  'programme.organiser': 'El departamento, centro o instituto.',
  'programme.website': 'La dirección de la página del título.',
  'programme.ects': 'Los del título entero.',
  'programme.eqfLevel': 'De 1 a 8. El grado es 6, y el máster, 7.',
  'programme.mode': 'Cómo son las clases.',
  'programme.learningSetting': 'Si dudas, pregunta a quien gestiona los títulos en tu universidad.',
  'programme.entryRequirements': 'Qué hace falta para matricularse.',
  'unit.title': 'Sin «Microcredencial universitaria en», que se añade solo.',
  'unit.description': 'En una o dos frases.',
  'unit.ects': 'Los de esta microcredencial.',
  'unit.hours': 'Las de cada estudiante, contando las clases.',
  'unit.weeks': 'Cuántas dura, sin decimales.',
  'unit.assessment/description': 'En una o dos frases.',
  'unit.assessment/scale': 'Con una nota, o sólo como apto o no apto.',
  'unit.assessment/minimum': 'De 0 a 10. Si no la pones, un 5.',
  'finalProject.title': 'Cómo se llama el proyecto.',
  'finalProject.ects': 'Los del proyecto. Cuentan para los del título.',
  'finalProject.hours': 'Las de cada estudiante.',
}

/** What is added to the help that the template has. */
const alsoHelp: Record<string, string> = {
  'programme.fieldsOfStudy': 'En español, la clasificación se llama CINE-F.',
  'unit.learningOutcomes': `Tienen que estar en la tabla «${list('learningOutcomes').name}».`,
}

function list(name: string): ListTable {
  const found = listTables.find((one) => one.list === name)
  if (!found) throw new Error(`the template no longer has the list ${name}`)
  return found
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1) + (text.endsWith('.') ? '' : '.')
}

/** The help of a field, in sentences; empty if it would only say the label again. */
function helpOf(form: FormName, row: Row): string {
  const own = (texts: Record<string, string>) =>
    texts[`${form}.${row.field}`] ?? (form === 'programme' ? undefined : texts[`unit.${row.field}`])
  const given = row.help === `si ${row.label.toLowerCase()}` ? '' : row.help && sentence(row.help)
  const text = given ?? own(help)
  if (text === undefined) throw new Error(`there is no help for «${row.label}» (${form}.${row.field})`)
  return [text, own(alsoHelp)].filter(Boolean).join(' ')
}

// ---------------------------------------------------------------------------------------------------------------------
// WordprocessingML. The order of the elements is the one of the schema, and Word is strict about it.

function run(text: string, style?: string): string {
  const properties = style ? `<w:rPr><w:rStyle w:val="${style}"/></w:rPr>` : ''
  return `<w:r>${properties}<w:t xml:space="preserve">${escape(text)}</w:t></w:r>`
}

const tab = '<w:r><w:tab/></w:r>'

interface ParagraphOptions {
  /** Not to be separated from the next one by the end of a page. */
  keepNext?: boolean
  pageBreakBefore?: boolean
  /** The space after it, when it is not the one of its style. */
  after?: number | undefined
}

/** `content` is a text in which what is between asterisks is strong, or runs already written. */
function paragraph(style: string, content = '', options: ParagraphOptions = {}): string {
  const properties =
    `<w:pStyle w:val="${style}"/>` +
    (options.keepNext ? '<w:keepNext/>' : '') +
    (options.pageBreakBefore ? '<w:pageBreakBefore/>' : '') +
    (options.after === undefined ? '' : `<w:spacing w:after="${options.after}"/>`)
  return `<w:p><w:pPr>${properties}</w:pPr>${content.startsWith('<w:') ? content : rich(content)}</w:p>`
}

function rich(text: string): string {
  return text
    .split('*')
    .map((part, index) => part && run(part, index % 2 ? 'Strong' : undefined))
    .join('')
}

interface Cell {
  width: number
  span?: number | undefined
  fill?: string
  /** The thick line on the left that says whether the field is mandatory. */
  bar?: string
  content: string
}

function cell({ width, span, fill, bar, content }: Cell): string {
  const properties =
    `<w:tcW w:w="${width}" w:type="dxa"/>` +
    (span && span > 1 ? `<w:gridSpan w:val="${span}"/>` : '') +
    (bar
      ? `<w:tcBorders><w:left w:val="single" w:sz="36" w:space="0" w:color="${bar}"/></w:tcBorders>`
      : '') +
    (fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '')
  return `<w:tc><w:tcPr>${properties}</w:tcPr>${content}</w:tc>`
}

function tableRow(cells: readonly string[], height: number, isHeading = false): string {
  const properties =
    '<w:cantSplit/>' +
    (height ? `<w:trHeight w:val="${height}" w:hRule="atLeast"/>` : '') +
    (isHeading ? '<w:tblHeader/>' : '')
  return `<w:tr><w:trPr>${properties}</w:trPr>${cells.join('')}</w:tr>`
}

function table(
  name: string,
  description: string,
  widths: readonly number[],
  rows: readonly string[],
): string {
  const total = widths.reduce((sum, width) => sum + width, 0)
  return (
    `<w:tbl><w:tblPr><w:tblStyle w:val="Datos"/><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/>` +
    '<w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/>' +
    `<w:tblCaption w:val="${escape(name)}"/><w:tblDescription w:val="${escape(description)}"/></w:tblPr>` +
    `<w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// Content controls: the lists to choose from, and the calendar of the dates

const controls = {
  choice: { name: 'KaduCredsElige', guid: '{6F0B7C52-3D0E-4C7B-9A53-2B1E5D8C4A01}' },
  date: { name: 'KaduCredsFecha', guid: '{6F0B7C52-3D0E-4C7B-9A53-2B1E5D8C4A02}' },
} as const

let lastControl = 0

/** A text that Word replaces with what is chosen. While nothing is, it shows the placeholder, and counts as empty. */
function control(row: Row, kind: keyof typeof controls, type: string, value: string): string {
  lastControl += 1
  const { name } = controls[kind]
  return (
    `<w:sdt><w:sdtPr><w:alias w:val="${escape(row.label)}"/><w:tag w:val="${row.field}"/><w:id w:val="${lastControl}"/>` +
    `<w:placeholder><w:docPart w:val="${name}"/></w:placeholder>${value ? '' : '<w:showingPlcHdr/>'}${type}</w:sdtPr>` +
    `<w:sdtContent>${value ? run(value) : run(placeholders[kind], 'PlaceholderText')}</w:sdtContent></w:sdt>`
  )
}

function choice(row: Row, choices: Readonly<Record<string, string | boolean>>, value: unknown): string {
  const chosen = Object.keys(choices).find((name) => choices[name] === value) ?? ''
  // The first one, without a text to show, is how Word writes the one that takes back a choice.
  const items =
    `<w:listItem w:value="${placeholders.choice}"/>` +
    Object.keys(choices)
      .map((name) => `<w:listItem w:displayText="${escape(name)}" w:value="${escape(name)}"/>`)
      .join('')
  return control(row, 'choice', `<w:dropDownList>${items}</w:dropDownList>`, chosen)
}

function calendar(row: Row, value: unknown): string {
  const day = value ? ` w:fullDate="${String(value)}T00:00:00Z"` : ''
  const type =
    `<w:date${day}><w:dateFormat w:val="d 'de' MMMM 'de' yyyy"/><w:lid w:val="es-ES"/>` +
    '<w:storeMappedDataAs w:val="dateTime"/><w:calendar w:val="gregorian"/></w:date>'
  return control(row, 'date', type, plainText('date', value))
}

// ---------------------------------------------------------------------------------------------------------------------
// The tables

const longDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'UTC' })
const nameOfLanguage = new Intl.DisplayNames('es', { type: 'language' })

/** What a person would write for a value that is not in several languages. */
function plainText(kind: Kind, value: unknown): string {
  if (value === undefined) return ''
  if (kind === 'date') return longDate.format(new Date(String(value)))
  if (kind === 'number') return String(value).replace('.', ',')
  if (kind === 'languages') return (value as string[]).map((code) => nameOfLanguage.of(code)).join(', ')
  return Array.isArray(value) ? value.join(', ') : String(value)
}

/** The value of a field in an object, by its path: `assessment/scale`. */
function valueOf(data: unknown, field: string): unknown {
  return field.split('/').reduce<unknown>((value, key) => (value as Json | undefined)?.[key], data)
}

function translated(value: unknown, language: Language): string {
  if (typeof value === 'string') return language === mainLanguage ? value : ''
  return String((value as Json | undefined)?.[language] ?? '')
}

interface AnswerOptions extends ParagraphOptions {
  width: number
  span?: number
}

/** The cells of a text: one for each language. */
function textCells(value: unknown, width: number, options: ParagraphOptions): string[] {
  return languages.map((language) =>
    cell({
      width,
      content: paragraph(
        language === mainLanguage ? 'Respuesta' : `Respuesta${language.toUpperCase()}`,
        run(translated(value, language)),
        options,
      ),
    }),
  )
}

/** The cell of any other value. */
function answerCell(row: Row, value: unknown, { width, span, ...options }: AnswerOptions): string {
  const isCode = row.kind === 'codes' || row.field === 'code'
  const style = isCode ? 'RespuestaCodigo' : row.field === 'uri' ? 'RespuestaDireccion' : 'Respuesta'
  const content =
    typeof row.kind === 'object'
      ? choice(row, row.kind, value)
      : row.kind === 'date'
        ? calendar(row, value)
        : run(plainText(row.kind, value))
  return cell({ width, span, content: paragraph(style, content, options) })
}

function headingCell(text: string, width: number, optional = false): string {
  return cell({
    width,
    fill: optional ? color.optional : color.accent,
    content: paragraph(optional ? 'CabeceraOpcional' : 'Cabecera', run(text), { keepNext: true }),
  })
}

/** A table with a row for each field of a thing. It is kept in one page, if it fits. */
function formTable(form: FormName, data?: Json): string {
  written.add(form)
  const { name, rows } = formTables[form]
  const width = Math.floor((textWidth - labelWidth) / languages.length)
  const heading = [
    headingCell(name, labelWidth),
    ...languages.map((each) => headingCell(languageNames[each][0], width)),
  ]
  const body = rows.map((row, index) => {
    const keepNext = index < rows.length - 1
    const text = helpOf(form, row)
    const value = valueOf(data, row.field)
    const label =
      paragraph(row.optional ? 'RotuloOpcional' : 'Rotulo', run(row.label), { keepNext }) +
      (text || row.optional
        ? paragraph('Ayuda', (row.optional ? run('Opcional. ', 'Opcional') : '') + run(text), { keepNext })
        : '')
    const cells = [
      cell({
        width: labelWidth,
        fill: color.label,
        bar: row.optional ? color.optionalBar : color.accent,
        content: label,
      }),
      ...(row.kind === 'text'
        ? textCells(value, width, { keepNext })
        : [answerCell(row, value, { width: width * languages.length, span: languages.length, keepNext })]),
    ]
    return tableRow(cells, longFields.has(row.field) ? rowHeight.long : rowHeight.short)
  })
  const widths = [labelWidth, ...languages.map(() => width)]
  const description =
    'Una fila por dato: a la izquierda, el rótulo y su ayuda; a la derecha, las casillas que se rellenan.'
  return table(name, description, widths, [tableRow(heading, 0, true), ...body])
}

const widthOf = (column: Row): number => columnWidths[column.field] ?? CODE_WIDTH

/** `Aprobado por: el Consejo de Gobierno`, in each language. */
const together = (before: unknown, after: unknown): Json =>
  Object.fromEntries(
    languages.map((language) => [
      language,
      [translated(before, language), translated(after, language)].filter(Boolean).join(': '),
    ]),
  )

/** A table with a row for each thing of a list. */
function listTable(name: string, programme?: Json): string {
  written.add(name)
  const { name: heading, owner, text, after, columns } = list(name)
  const first = columns.find((column) => column.label === heading)
  const others = columns.filter((column) => column !== first)
  const ownerRow: Row | undefined = owner && { label: owner.label, field: 'owner', kind: 'codes' }

  const before = [first, ownerRow].filter((column) => column !== undefined)
  const taken = [...before, ...others].reduce((sum, column) => sum + widthOf(column), 0)
  const textColumn = Math.floor((textWidth - taken) / languages.length)

  const rows: Json[] = programme
    ? thingsOf(programme, list(name))
    : Array.from({ length: emptyRows[name] ?? 4 }, () => ({}))
  const headings = [
    ...before.map((column) => headingCell(column.label, widthOf(column), column.optional)),
    ...languages.map((language) => headingCell(languageNames[language][0], textColumn)),
    ...others.map((column) => headingCell(column.label, widthOf(column), column.optional)),
  ]
  const body = rows.map((thing, index) => {
    const keepNext = index === 0 && rows.length > 1
    const answer = (column: Row) =>
      answerCell(column, valueOf(thing, column.field), { width: widthOf(column), keepNext })
    const cells = [
      ...before.map(answer),
      ...textCells(after ? together(thing[text], thing[after.field]) : thing[text], textColumn, { keepNext }),
      ...others.map(answer),
    ]
    return tableRow(cells, rowHeight.ofList)
  })
  const widths = [...before.map(widthOf), ...languages.map(() => textColumn), ...others.map(widthOf)]
  return table(heading, 'La primera fila es la cabecera. Después, una fila por cada elemento.', widths, [
    tableRow(headings, 0, true),
    ...body,
  ])
}

/** The things that go in a list, each one with the code of the one it belongs to. */
function thingsOf(programme: Json, { list: name, owner }: ListTable): Json[] {
  const units = [...(programme.microcredentials as Json[]), programme.finalProject as Json | undefined]
  const owners = {
    unit: units,
    outcome: programme.learningOutcomes as Json[],
    any: [programme, ...units],
    none: [programme],
  }[owner?.is ?? 'none']
  return owners.flatMap((each) =>
    ((valueOf(each, name) ?? []) as Json[]).map((thing) => ({ ...thing, owner: owner && each?.code })),
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// The document

/** The tables that have been written, to be sure that none of `template.ts` is missing. */
const written = new Set<string>()

const keep = { keepNext: true }

const spaceBeforeTable = 140

interface DefinitionOptions extends ParagraphOptions {
  optional?: boolean | undefined
  style?: string
}

/** A paragraph that says what something is, with its name on the left. */
function definition(
  name: string,
  text: string,
  { optional, style, ...options }: DefinitionOptions = {},
): string {
  const content = (optional ? run('Opcional. ', 'Opcional') : '') + rich(text)
  return paragraph(
    style ?? 'Definicion',
    run(name, style === 'LeyendaOpcional' ? undefined : 'Strong') + tab + content,
    { ...keep, ...options },
  )
}

/** The help of the columns of a list, in their order. */
function columnHelp(name: string, texts: Record<string, string>): string {
  const { name: heading, columns, owner } = list(name)
  const ofColumn = (column: Row) => ({
    label: column.label,
    text: texts[column.field] ?? (column.help && sentence(column.help)),
    optional: column.optional,
  })
  const described = [
    ...columns.filter((column) => column.label === heading).map(ofColumn),
    ...(owner ? [{ label: owner.label, text: texts.owner, optional: undefined }] : []),
    {
      label: languages.map((each) => languageNames[each][0]).join(' e '),
      text: texts.text,
      optional: undefined,
    },
    ...columns.filter((column) => column.label !== heading).map(ofColumn),
  ]
  return described
    .map(({ label, text, optional }, index) => {
      if (!text) throw new Error(`there is no help for the column «${label}» of ${name}`)
      return definition(
        label,
        text,
        index === described.length - 1 ? { optional, after: spaceBeforeTable } : { optional },
      )
    })
    .join('')
}

const link = `<w:hyperlink r:id="esco" w:history="1">${run('esco.ec.europa.eu', 'Enlace')}</w:hyperlink>`

function contentOf(programme?: Json): string {
  const outcome = list('learningOutcomes')
  const outcomesOfUnit = formTables.microcredential.rows.find(({ field }) => field === 'learningOutcomes')
  const ownerLabel = (name: string) => list(name).owner?.label
  const units: (Json | undefined)[] = programme ? (programme.microcredentials as Json[]) : [undefined]
  const optional = (text: string, after?: number) =>
    paragraph('Normal', run('Opcional. ', 'Opcional') + rich(text), { ...keep, after })

  return [
    paragraph('Subtitle', programme ? 'Ejemplo rellenado, con un título inventado' : 'Plantilla'),
    paragraph('Title', 'Los datos de tu título'),
    paragraph(
      'Entradilla',
      'Con lo que escribas aquí se emiten los diplomas y las microcredenciales digitales de tu título, en el formato europeo (Europass). Cuando acabes, guarda el documento y pásaselo a quien emite los títulos en tu universidad: el programa, Kadu Creds, lee los datos de las tablas.',
    ),

    paragraph('Guia', 'Cómo se rellena', keep),
    definition(
      'Casillas blancas',
      'Son las tuyas, y lo que escribes en ellas sale en azul. No cambies los rótulos ni las cabeceras: el programa encuentra cada dato por su rótulo.',
    ),
    definition('Obligatorio', 'Rótulo en negrita, con la barra granate.', { style: 'LeyendaObligatorio' }),
    definition(
      'Opcional',
      'Rótulo sin negrita, con la barra gris. En una cabecera, el fondo gris. Si no tienes el dato, deja la casilla en blanco.',
      { style: 'LeyendaOpcional' },
    ),
    definition(
      placeholders.choice,
      'Pulsa encima y escoge de la lista. Si te equivocas, vuelve a escoger «Elige…» y se queda en blanco.',
    ),
    definition(
      'Más filas',
      'Copia una fila entera y pégala debajo. Las filas que sobren pueden quedarse vacías.',
    ),
    definition(
      'Partes opcionales',
      'El proyecto final, las asignaturas, los requisitos, los otros datos y ESCO. Si tu título no tiene alguna, deja su tabla en blanco.',
    ),
    definition(
      'Microcredenciales sueltas',
      'Si las tuyas no son de ningún título, deja en blanco lo que es sólo de él: su código, su tipo, su nombre, de qué trata, para qué prepara, sus créditos, si hay que acreditar los requisitos y el proyecto final. Lo demás de la tabla «Título» vale para todas.',
    ),
    ...languages
      .slice(1)
      .map((language) =>
        definition(
          `Sin ${languageNames[language][0].toLowerCase()}`,
          `Si el título va sólo en ${languageNames[mainLanguage][0].toLowerCase()}, deja en blanco la columna «${languageNames[language][0]}» de todas las tablas.`,
        ),
      ),

    paragraph('Guia', 'Los códigos unen las tablas', keep),
    paragraph(
      'Normal',
      'Cada resultado de aprendizaje, cada microcredencial y cada prueba lleva un código que inventas tú. Las demás tablas los nombran por su código, así que escríbelo siempre igual, letra por letra.',
      keep,
    ),
    definition(
      outcome.name,
      `Su código, como *CON 1*, se escribe en «${outcomesOfUnit?.label}» de cada microcredencial que lo consigue, y en la columna «${ownerLabel('esco')}» de sus capacidades de ESCO.`,
    ),
    definition(
      formTables.microcredential.name,
      `Su código, como *COM-1*, se escribe en la columna «${ownerLabel('assessment/parts')}» de sus pruebas y requisitos, y en la columna «${ownerLabel('subjects')}» de sus asignaturas. Con el proyecto final se hace lo mismo.`,
    ),
    paragraph(
      'Ejemplo',
      `Por ejemplo, una fila con *SE 1* en «${list('assessment/parts').name}» y *COM-1* en «${ownerLabel('assessment/parts')}» es la prueba SE 1 de la microcredencial COM-1.`,
    ),

    paragraph('Heading1', 'El título', { pageBreakBefore: true }),
    formTable('programme', programme),

    paragraph('Heading1', 'Lo que se aprende', { pageBreakBefore: true }),
    paragraph(
      'Normal',
      'Una fila por cada resultado de aprendizaje del título. Pon aquí todos: después, cada microcredencial dice cuáles consigue.',
      keep,
    ),
    columnHelp('learningOutcomes', {
      text: 'Qué sabe o sabe hacer quien lo supera, en una frase.',
      kind: '*Conocimiento* es lo que sabe; *habilidad*, lo que sabe hacer; *competencia*, lo que sabe resolver por su cuenta y con responsabilidad.',
    }),
    listTable('learningOutcomes', programme),

    paragraph('Heading1', 'Las microcredenciales'),
    paragraph('Normal', 'Una tabla por cada una. Para añadir otra, mira debajo de la última.', keep),
    ...units.flatMap((unit) => [
      paragraph('Microcredencial', 'microcredencial'),
      formTable('microcredential', unit),
    ]),
    paragraph(
      'Aviso',
      '*Para añadir otra microcredencial,* selecciona desde «1.ª microcredencial» hasta el final de su tabla, cópialo y pégalo en la línea en blanco de aquí debajo. El número cambia solo. Hazlo antes de rellenarla, y la copia estará en blanco.',
    ),
    paragraph('Normal'),

    paragraph('Heading1', 'El proyecto final'),
    optional(
      'Si tu título no tiene, deja la tabla en blanco. El proyecto cuenta para el título, pero no tiene credencial propia.',
      spaceBeforeTable,
    ),
    formTable('finalProject', programme?.finalProject as Json | undefined),

    paragraph('Heading1', 'Las asignaturas'),
    optional('Una fila por cada asignatura o módulo.'),
    columnHelp('subjects', {
      owner: 'El código de su microcredencial.',
      text: 'El nombre de la asignatura o del módulo.',
      ects: 'Los de la asignatura.',
    }),
    listTable('subjects', programme),

    paragraph('Heading1', 'La evaluación'),
    paragraph('Heading2', 'Pruebas'),
    paragraph('Normal', 'Una fila por cada prueba que cuenta para la nota.', keep),
    columnHelp('assessment/parts', {
      owner: 'El código de su microcredencial o del proyecto final.',
      text: 'En qué consiste.',
      weight: 'Cuánto cuenta para la nota, de 1 a 100 y sin decimales.',
    }),
    listTable('assessment/parts', programme),
    paragraph('Heading2', 'Requisitos'),
    optional(
      'Una fila por cada requisito: lo que hay que cumplir y no puntúa, como asistir a un mínimo de clases.',
    ),
    columnHelp('assessment/requirements', {
      owner: 'El código de su microcredencial o del proyecto final.',
      text: 'Qué hay que cumplir.',
    }),
    listTable('assessment/requirements', programme),

    paragraph('Heading1', 'Otros datos'),
    optional(
      'Lo que tu universidad quiere que diga la credencial y no tiene sitio en las demás tablas, como quién aprobó el título o el número de registro del diploma. Una fila por cada dato.',
    ),
    columnHelp('otherData', {
      owner:
        'El código del título, de la microcredencial o del proyecto final. Si son varios, separados por comas.',
      text: 'Qué dato es, dos puntos, y qué dice: «Aprobado por: Consejo de Gobierno». Si cambia con cada estudiante, sólo qué dato es.',
      column: 'Sólo si cambia con cada estudiante: cómo se llama su columna en las notas, como *REGISTRO*.',
    }),
    listTable('otherData', programme),

    paragraph('Heading1', 'ESCO', { pageBreakBefore: true }),
    paragraph(
      'Normal',
      run('Opcional. ', 'Opcional') +
        run('ESCO es el catálogo europeo de capacidades y ocupaciones. Búscalas en ') +
        link +
        run(
          ' y copia de allí su dirección, que empieza por «http://data.europa.eu/esco/», y su nombre en cada idioma.',
        ),
      keep,
    ),
    paragraph('Heading2', 'Capacidades'),
    paragraph(
      'Normal',
      'Las que corresponden a cada resultado de aprendizaje. Si son varias, una fila para cada una.',
      keep,
    ),
    columnHelp('esco', {
      uri: 'Su dirección en ESCO.',
      owner: 'El código del resultado de aprendizaje.',
      text: 'Su nombre en ESCO.',
    }),
    listTable('esco', programme),
    paragraph('Heading2', 'Ocupaciones'),
    paragraph('Normal', 'Aquellas para las que prepara el título.', keep),
    columnHelp('occupations', { uri: 'Su dirección en ESCO.', text: 'Su nombre en ESCO.' }),
    listTable('occupations', programme),
    paragraph('Normal'),
  ].join('')
}

function documentXml(programme?: Json): string {
  return `${declaration}<w:document ${namespaces}><w:body>${contentOf(programme)}${sectionXml}</w:body></w:document>`
}

const field = (name: string) => `<w:fldSimple w:instr=" ${name} ">${run('1')}</w:fldSimple>`
const footerXml =
  `${declaration}<w:ftr ${namespaces}>` +
  paragraph(
    'Footer',
    run('Los datos de tu título') + tab + run('Página ') + field('PAGE') + run(' de ') + field('NUMPAGES'),
  ) +
  '</w:ftr>'

/** The texts that Word puts back when a control is emptied. */
const glossaryXml =
  `${declaration}<w:glossaryDocument ${namespaces}><w:docParts>` +
  Object.entries(controls)
    .map(
      ([kind, { name, guid }]) =>
        `<w:docPart><w:docPartPr><w:name w:val="${name}"/><w:category><w:name w:val="General"/><w:gallery w:val="placeholder"/></w:category>` +
        `<w:types><w:type w:val="bbPlcHdr"/></w:types><w:behaviors><w:behavior w:val="content"/></w:behaviors><w:guid w:val="${guid}"/></w:docPartPr>` +
        `<w:docPartBody><w:p>${run(placeholders[kind as keyof typeof controls], 'PlaceholderText')}</w:p></w:docPartBody></w:docPart>`,
    )
    .join('') +
  '</w:docParts></w:glossaryDocument>'

function wordDocument(title: string, programme?: Json): Buffer {
  lastControl = 0
  written.clear()
  const document = documentXml(programme)
  const all = [...Object.keys(formTables), ...listTables.map((each) => each.list)]
  const missing = all.filter((name) => !written.has(name))
  if (missing.length > 0)
    throw new Error(`these tables of the template are not in the document: ${missing.join(', ')}`)
  return wordPackage({
    title,
    document,
    footer: footerXml,
    styles: stylesXml(paragraphStyles, characterStyles),
    numbering: numberingXml,
    settings: settingsXml,
    fontTable: fontTableXml,
    glossary: glossaryXml,
    glossaryStyles: stylesXml({}, { PlaceholderText: characterStyles['PlaceholderText']! }),
  })
}

export const templateDocument = (): Buffer => wordDocument('Los datos de tu título')
export const filledDocument = (programme: object): Buffer =>
  wordDocument('Los datos de tu título. Ejemplo rellenado', programme as Json)

if (import.meta.main) {
  const examples = new URL('../examples/', import.meta.url)
  const programme = JSON.parse(await readFile(new URL('programme.json', examples), 'utf8'))
  await writeFile(new URL('programme-template.docx', examples), templateDocument())
  await writeFile(new URL('programme.docx', examples), filledDocument(programme))
}
