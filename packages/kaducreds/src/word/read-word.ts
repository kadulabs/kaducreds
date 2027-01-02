import { type Mistake, closest, mistake } from '../data/mistakes.ts'
import { readablePath } from '../data/json-lines.ts'
import { type Source, helpFrom, wrongValues } from '../data/read-json.ts'
import { KaducredsError } from '../errors.ts'
import type { Esco } from '../esco.ts'
import { type Language, type Text, languages } from '../languages.ts'
import type { ReadOptions } from '../programme/read-programme.ts'
import { reviewProgramme } from '../programme/review-programme.ts'
import { type Programme, ProgrammeSchema } from '../programme/schema.ts'
import type { WordConfig } from './config.ts'
import { type Table, readTables } from './tables.ts'
import { type ListTable, type Row, formTables, languageNames, listTables, placeholders } from './template.ts'
import { isSame, readValue } from './values.ts'

export interface WordProgramme {
  programme: Programme
  /** The first cell of each table that is not of the template. Nothing of them has been read. */
  ignored: string[]
}

/**
 * Read the data of a programme from a Word document that has the tables of the template, or say everything that is wrong: an
 * error `programme-wrong`, with its `mistakes`.
 */
export function readProgrammeFromWord(
  content: Uint8Array,
  { labels = {}, esco }: WordConfig & ReadOptions = {},
): WordProgramme {
  const wordOf = (label: string): string => labels[label] ?? label
  const reading = new Reading(wordOf)
  const ignored: string[] = []
  const lists: [ListTable, Table][] = []
  const forms: Record<keyof typeof formTables, Table[]> = {
    programme: [],
    microcredential: [],
    finalProject: [],
  }
  for (const table of readTables(content).map(withoutPlaceholders)) {
    const name = table[0]?.[0]?.[0] ?? ''
    const isCalled = (one: { name: string }): boolean => isSame(wordOf(one.name), name)
    const form = (Object.keys(forms) as (keyof typeof forms)[]).find((key) => isCalled(formTables[key]))
    const list = listTables.find(isCalled)
    if (form) {
      // What the template has and has not been filled in, as if it were not there.
      if (form === 'programme' || hasAnswers(table)) forms[form].push(table)
    } else if (list) lists.push([list, table])
    else if (table.some((row) => row.some((cell) => cell.length > 0))) ignored.push(name)
  }

  const [main] = forms.programme
  if (!main) reading.say('table-missing', {}, { name: wordOf(formTables.programme.name) })
  else {
    reading.readProgramme(main)
    for (const table of forms.microcredential) reading.readUnit(table, 'microcredential')
    for (const table of forms.finalProject) reading.readUnit(table, 'finalProject')
    // In the order of the template: to put something in an outcome, the outcome has to be there.
    for (const list of listTables)
      for (const [one, table] of lists) if (one === list) reading.readList(list, table)
    for (const key of ['programme', 'finalProject'] as const)
      if (forms[key].length > 1) {
        const name = wordOf(formTables[key].name)
        reading.say('table-repeated', { cell: name }, { name })
      }
  }
  const mistakes = main ? reading.allMistakes(esco) : reading.mistakes
  if (mistakes.length > 0) throw new KaducredsError('programme-wrong', { mistakes })
  return { programme: reading.programme as unknown as Programme, ignored }
}

/** Word says it when nothing has been chosen, but other programs save it as if somebody had written it. */
const withoutPlaceholders = (table: Table): Table =>
  table.map((row) => row.map((cell) => (isPlaceholder(cell.join(' ')) ? [] : cell)))
const hasAnswers = (table: Table): boolean =>
  table.slice(1).some((row) => row.slice(1).some((cell) => cell.length > 0))
const hasText = (rows: Table, column: number): boolean => rows.some((row) => (row[column]?.length ?? 0) > 0)
const isPlaceholder = (text: string): boolean => Object.values(placeholders).includes(text)

/** The address of an occupation would hide the rest. */
const LONGEST_ID = 20

type Thing = Record<string, unknown>
interface Column {
  label: string
  language?: Language
  row?: Row
  isOwner?: boolean
}

/** Where the things that have lists are. */
const UNITS = ['/microcredentials', '/finalProject']
const OWNERS = { unit: UNITS, outcome: ['/learningOutcomes'], any: ['', ...UNITS] }
const fields = patternsOf()
const schemaHelp = helpFrom(ProgrammeSchema)

class Reading {
  readonly programme: Thing = {}
  readonly mistakes: Mistake[] = []
  /** Of which field is each part of the document, by its JSON pointer. */
  private readonly cells = new Map<string, string>()
  /** The fields that have something that is not understood. */
  private readonly wrong = new Set<string>()
  private readonly units = new Map<string, { thing: Thing; pointer: string }>()
  private readonly outcomes = new Map<string, { thing: Thing; pointer: string }>()
  private readonly wordOf: (label: string) => string

  constructor(wordOf: (label: string) => string) {
    this.wordOf = wordOf
  }

  readonly say = (...args: Parameters<typeof mistake>): void => void this.mistakes.push(mistake(...args))

  readProgramme(table: Table): void {
    const { name, rows } = formTables.programme
    const columns = this.languageColumns(table, this.wordOf(name))
    // The texts that are only in one language are in the first one of the document.
    const texts = table.filter(([label]) =>
      rows.some((row) => row.kind === 'text' && isSame(this.wordOf(row.label), label?.[0] ?? '')),
    )
    const written = columns.filter(({ language }, index) => language && hasText(texts, index + 1))
    this.programme['language'] = (written[0] ?? columns.find(({ language }) => language))?.language ?? 'es'
    this.readForm(table, { rows, columns, thing: this.programme, pointer: '', place: this.wordOf(name) })
  }

  readUnit(table: Table, kind: 'microcredential' | 'finalProject'): void {
    const { name, rows } = formTables[kind]
    const thing: Thing = {}
    let pointer = '/finalProject'
    let order = ''
    if (kind === 'finalProject') this.programme['finalProject'] ??= thing
    else {
      const list = listIn(this.programme, 'microcredentials')
      pointer = `/microcredentials/${list.length}`
      order = ` n.º ${list.length + 1}`
      list.push(thing)
    }
    const codeLabel = this.wordOf(rows.find(({ field }) => field === 'code')!.label)
    const codeRow = table.find((row) => isSame(row[0]?.[0] ?? '', codeLabel))
    const code = codeRow?.slice(1).flat().join(' ') ?? ''
    const place = `${this.wordOf(name)}${code ? ` ${code}` : order}`
    this.cells.set(pointer, place)
    const columns = this.languageColumns(table, place)
    this.readForm(table, { rows, columns, thing, pointer, place })
    // Without it, all that it does not have would not be said.
    thing['assessment'] ??= {}
    if (!code) return
    if (this.units.has(code)) {
      // The table has been copied, and its code is still the one of the other. Nobody knows of which one the tests are.
      this.say('code-repeated', { cell: `${place}, ${codeLabel}` }, { value: code })
      this.wrong.add(`${pointer}/assessment/parts`)
    } else this.units.set(code, { thing, pointer })
  }

  /** A table with a field in each row. */
  private readForm(
    table: Table,
    form: { rows: readonly Row[]; columns: Column[]; thing: Thing; pointer: string; place: string },
  ): void {
    const { rows, columns, thing, pointer, place } = form
    const seen = new Set<Row>()
    for (const [heading = [], ...cells] of table.slice(1)) {
      const label = heading[0] ?? ''
      if (!label && cells.every((cell) => cell.length === 0)) continue
      const row = rows.find((one) => isSame(this.wordOf(one.label), label))
      const cell = `${place}, ${label}`
      if (!row) {
        const similar = closest(
          label,
          rows.map((one) => this.wordOf(one.label)),
        )
        this.say('heading-unknown', { cell: place }, { name: label, similar })
        continue
      }
      if (seen.has(row)) this.say('heading-repeated', { cell: place }, { name: label })
      seen.add(row)
      const field = `${pointer}/${row.field}`
      this.cells.set(field, cell)
      const value =
        row.kind === 'text' ? this.textOf(cells, columns) : this.onlyValue(cells, row, field, { cell })
      if (value !== undefined) put(thing, row.field, value)
    }
  }

  /** A table with a thing in each row. */
  readList({ name, list, owner, text, after, columns: own }: ListTable, table: Table): void {
    const title = this.wordOf(name)
    const rows = table.slice(1)
    const languageColumns = this.languageColumns(table, title, [
      ...own.map((row) => ({ label: this.wordOf(row.label), row })),
      ...(owner ? [{ label: this.wordOf(owner.label), isOwner: true }] : []),
    ])
    const columns: Column[] = [
      { label: title, ...(owner?.label === name ? { isOwner: true } : { row: own[0]! }) },
      ...languageColumns,
    ]
    const needed = [
      ...own.filter((row) => !row.optional).map((row) => row.label),
      ...(owner ? [owner.label] : []),
    ].map(this.wordOf)
    const missing = needed.filter((one) => !columns.some(({ label }) => isSame(label, one)))
    for (const one of missing) this.say('heading-missing', { cell: title }, { name: one })
    if (missing.length > 0 || !columns.some(({ language }) => language)) {
      // That nothing has its rows is because of this.
      for (const { pointer } of owner ? this.units.values() : [{ pointer: '' }])
        this.wrong.add(`${pointer}/${list}`)
      return
    }

    for (const [index, cells] of rows.entries()) {
      if (cells.every((cell) => cell.length === 0)) continue
      // As it is counted in Word, where the heading is the first one.
      const id = cells[0]?.join(' ') ?? ''
      const place = `${title}, fila ${index + 2}${id && id.length <= LONGEST_ID ? ` (${id})` : ''}`
      const thing: Thing = {}
      const wrong: string[] = []
      for (const [position, { row, label }] of columns.entries()) {
        const cell = cells[position] ?? []
        if (!row || cell.length === 0) continue
        const value = readValue(row.kind, cell, this.wordOf)
        if (value === undefined) {
          wrong.push(row.field)
          const start = owner ? `${OWNERS[owner.is][0]}/0` : ''
          this.sayWrong(cell, `${start}/${list}/0/${row.field}`, { cell: `${place}, ${label}` })
        } else put(thing, row.field, value)
      }
      const written = this.textOf(cells.slice(1), columns.slice(1))
      if (written !== undefined)
        Object.assign(thing, after ? inTwo(written, text, after.field) : { [text]: written })
      for (const target of this.targetsOf(owner, cells, columns, place)) {
        const things = listIn(target.thing, list)
        const pointer = `${target.pointer}/${list}/${things.length}`
        things.push(thing)
        this.cells.set(pointer, place)
        for (const field of wrong) this.wrong.add(`${pointer}/${field}`)
        for (const { row, label } of columns)
          if (row) this.cells.set(`${pointer}/${row.field}`, `${place}, ${label}`)
        if (list === 'learningOutcomes' && typeof thing['code'] === 'string')
          this.outcomes.set(thing['code'], { thing, pointer })
      }
    }
  }

  /** To what each row of a list goes. */
  private targetsOf(
    owner: ListTable['owner'],
    cells: Table[number],
    columns: readonly Column[],
    place: string,
  ): { thing: Thing; pointer: string }[] {
    if (!owner) return [{ thing: this.programme, pointer: '' }]
    const label = this.wordOf(owner.label)
    const cell = `${place}, ${label}`
    const written = cells[columns.findIndex(({ isOwner }) => isOwner)] ?? []
    const codes = readValue('codes', written, this.wordOf) as string[]
    const known = this.knownBy(owner.is)
    if (codes.length === 0) {
      this.say('field-missing', { cell: place }, { name: label, help: OWNER_HELP[owner.is] })
      return []
    }
    return codes.flatMap((value) => {
      const target = known.get(value)
      if (target) return [target]
      const all = [...known.keys()]
      // Without any code, what is wrong is that, and it is said of each one.
      if (all.length > 0)
        this.say(owner.is === 'outcome' ? 'outcome-unknown' : 'unit-unknown', { cell }, { value, codes: all })
      return []
    })
  }

  private knownBy(kind: keyof typeof OWNERS): ReadonlyMap<string, { thing: Thing; pointer: string }> {
    if (kind === 'outcome') return this.outcomes
    const code = this.programme['code']
    if (kind === 'unit' || typeof code !== 'string') return this.units
    return new Map([[code, { thing: this.programme, pointer: '' }], ...this.units])
  }

  /** What each column of a table is, except the first one. The languages, and the ones of `others`. */
  private languageColumns(table: Table, place: string, others: readonly Column[] = []): Column[] {
    const [headings = []] = table
    const known: Column[] = [
      ...others,
      ...languages.flatMap((language) =>
        languageNames[language].map((label) => ({ label: this.wordOf(label), language })),
      ),
    ]
    const columns = headings.slice(1).map(([label = ''], index): Column => {
      const column = known.find((one) => isSame(one.label, label))
      if (column) return column
      const isUsed = label !== '' || hasText(table, index + 1)
      if (isUsed) {
        const similar = closest(
          label,
          known.map((one) => one.label),
        )
        this.say('heading-unknown', { cell: place }, { name: label, similar })
      }
      return { label }
    })
    for (const [index, { label, language }] of columns.entries()) {
      const first = columns.findIndex(
        (one) => isSame(one.label, label) || (language && one.language === language),
      )
      if (label && first < index) this.say('heading-repeated', { cell: place }, { name: label })
    }
    if (!columns.some(({ language }) => language))
      this.say(
        'table-without-language',
        { cell: place },
        { languages: alternatives(languages.map((one) => this.wordOf(languageNames[one][0]))) },
      )
    return columns
  }

  private textOf(cells: Table[number], columns: readonly Column[]): Text | undefined {
    const main = this.programme['language'] as Language
    const texts: Partial<Record<Language, string>> = {}
    for (const one of languages) {
      const text = cells[columns.findIndex(({ language }) => language === one)]?.join(' ')
      if (text) texts[one] = text
    }
    const used = Object.keys(texts)
    if (used.length === 0) return undefined
    return used.length === 1 && texts[main] ? texts[main] : texts
  }

  /** What is the same in all the languages is written once. */
  private onlyValue(cells: Table[number], row: Row, field: string, place: { cell: string }): unknown {
    const [first, ...others] = cells.filter((cell) => cell.length > 0)
    if (!first) return undefined
    const another = others.find((cell) => cell.join(' ') !== first.join(' '))
    if (another) this.say('not-translated', place, { value: another.join(' ') })
    const value = readValue(row.kind, first, this.wordOf)
    if (value === undefined) {
      this.wrong.add(field)
      this.sayWrong(first, field, place)
    }
    return value
  }

  private sayWrong(cell: readonly string[], pointer: string, place: { cell: string }): void {
    this.say('value-wrong', place, { value: cell.join(' '), help: this.helpOf(pointer) })
  }

  private helpOf(pointer: string): string | undefined {
    const { row, table } = fields.get(patternOf(pointer)) ?? {}
    if (typeof row?.kind === 'object') return alternatives(Object.keys(row.kind).map(this.wordOf))
    const help = row?.help ?? schemaHelp(pointer)
    if (!table) return help
    const { name, owner } = table
    const code = owner ? `, con su código en «${this.wordOf(owner.label)}»` : ''
    return `${help}. Van en la tabla «${this.wordOf(name)}»${code}`
  }

  allMistakes(esco: Esco | undefined): Mistake[] {
    const source: Source = {
      at: (pointer) => {
        const path = readablePath(pointer)
        // Of what has no cell of its own, the one of the thing that has it.
        let inside = pointer
        while (inside && !this.cells.has(inside)) inside = inside.slice(0, inside.lastIndexOf('/'))
        const cell = this.cells.get(inside) ?? this.wordOf(formTables.programme.name)
        return { cell, ...(path && { path }) }
      },
      nameOf: (pointer) => {
        // What is not in the list is the text of a row, that is in the column of its language.
        const language = languageNames[this.programme['language'] as Language][0]
        return this.wordOf(fields.get(patternOf(pointer))?.label ?? language)
      },
      helpOf: (pointer) => this.helpOf(pointer),
    }
    const structure = [...this.mistakes, ...wrongValues(ProgrammeSchema, this.programme, source, this.wrong)]
    if (structure.length > 0) return structure
    const all = reviewProgramme(this.programme as unknown as Programme, source, esco).map((one): Mistake => {
      if (one.details['language'] === undefined) return one
      const language = this.wordOf(languageNames[one.details['language'] as Language][0])
      return { ...one, cell: `${one.cell}, ${language}`, details: { ...one.details, language } }
    })
    // A row that is for several things is wrong only once.
    return [
      ...new Map(all.map((one) => [`${one.code} ${one.cell} ${JSON.stringify(one.details)}`, one])).values(),
    ]
  }
}

const OWNER_HELP = {
  unit: 'el código de la microcredencial o del proyecto, o varios separados por comas',
  outcome: 'el código del resultado de aprendizaje, o varios separados por comas',
  any: 'el código del título, de la microcredencial o del proyecto, o varios separados por comas',
}

const or = new Intl.ListFormat('es', { type: 'disjunction' })
const alternatives = (names: readonly string[]): string => or.format(names.map((name) => `«${name}»`))

/** `Aprobado por: el Consejo de Gobierno`, in each language. */
function inTwo(written: Text, first: string, second: string): Thing {
  if (typeof written === 'string') {
    const [before, after] = aroundColon(written)
    return { [first]: before, ...(after && { [second]: after }) }
  }
  const parts = Object.entries(written).map(([language, text]) => ({ language, sides: aroundColon(text) }))
  const side = (index: 0 | 1) =>
    Object.fromEntries(
      parts.flatMap(({ language, sides }) => (sides[index] ? [[language, sides[index]]] : [])),
    )
  const after = side(1)
  return { [first]: side(0), ...(Object.keys(after).length > 0 && { [second]: after }) }
}

/** The one of an address has no space after it. */
function aroundColon(text: string): [string, string?] {
  const [, before = text, after] = /^(.*?)\s*:(?:\s+(.*))?$/s.exec(text) ?? []
  return after ? [before, after] : [before]
}

/** `put(unit, 'assessment/scale', '0-10')` */
function put(thing: Thing, field: string, value: unknown): void {
  const [first = '', ...rest] = field.split('/')
  if (rest.length === 0) thing[first] = value
  else put((thing[first] ??= {}) as Thing, rest.join('/'), value)
}

function listIn(thing: Thing, field: string): Thing[] {
  const [first = '', ...rest] = field.split('/')
  return rest.length === 0
    ? ((thing[first] ??= []) as Thing[])
    : listIn((thing[first] ??= {}) as Thing, rest.join('/'))
}

/** `/microcredentials/0/ects` → `/microcredentials/ects` */
const patternOf = (pointer: string): string => pointer.replaceAll(/\/\d+(?=\/|$)/g, '')

interface Field {
  label: string
  row?: Row
  table?: ListTable
}
/** What is each field of a programme in the template. */
function patternsOf(): Map<string, Field> {
  const { programme, microcredential, finalProject } = formTables
  const found = new Map<string, Field>()
  const addRows = (start: string, rows: readonly Row[]): void => {
    for (const row of rows) found.set(`${start}/${row.field}`, { label: row.label, row })
  }
  addRows('', programme.rows)
  found.set('/microcredentials', { label: microcredential.name })
  found.set('/finalProject', { label: finalProject.name })
  for (const start of OWNERS.unit) addRows(start, microcredential.rows)
  for (const table of listTables)
    for (const start of table.owner ? OWNERS[table.owner.is] : ['']) {
      const list = `${start}/${table.list}`
      found.set(list, { label: table.name, table })
      addRows(list, [...table.columns, ...(table.after ? [table.after] : [])])
    }
  return found
}
