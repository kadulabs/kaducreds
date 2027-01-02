import { describe, expect, test } from 'vitest'
import { previewDiplomas } from '../src/cover/preview.ts'
import { contentOf } from '../src/diploma/content.ts'
import { contentOfAny } from '../src/diploma/content-of-any.ts'
import type { DiplomaContent } from '../src/diploma/diploma.ts'
import { validateCredential } from '../src/elm/validate.ts'
import { buildCredentials } from '../src/issue/build-credential.ts'
import { withPictures } from '../src/issue/pictures.ts'
import type { Language } from '../src/languages.ts'
import { describeMistakes } from '../src/messages.ts'
import { readGrades } from '../src/programme/read-grades.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import type { OtherData, Programme } from '../src/programme/schema.ts'
import type { Thing } from '../src/reading/json.ts'
import { readDocument } from '../src/reading/document.ts'
import { concept } from '../src/vocabularies.ts'
import { lay, now, said, textOf, university, write, wrongIn } from './cover-support.ts'
import {
  gradesText,
  lineOf,
  mistakesOf,
  programmeText,
  programmeWith,
  standaloneGradesText,
  standaloneText,
  summary,
} from './programme-support.ts'
import { WordDraft } from './word-support.ts'

// What a university wants its credentials to say, and the European model has no place for it: from the data of the programme and
// the grades to the credential, its diploma and its cover.

const example = readProgramme(programmeText)
const both = (es: string, en: string) => ({ es, en })
const approved = { label: both('Aprobado por', 'Approved by'), text: both('El rectorado', 'The rector') }
const distinction = { label: both('Mención', 'Distinction'), column: 'MENCIÓN' }

/** The example, with the data of the degree and the ones of its first microcredential. */
const withData = (ofDegree: OtherData[], ofUnit: OtherData[] = []): string =>
  programmeWith((programme) => {
    programme.otherData = ofDegree
    programme.microcredentials[0]!.otherData = ofUnit
  })

/** The example of the grades, with the last column with another name, and in each line what it says there. */
const gradesWith = (column: string, values: Readonly<Record<number, string>>): string =>
  gradesText
    .split('\n')
    .map((line, index) =>
      line.startsWith('id;')
        ? line.replace('REGISTRO', column)
        : line.replace(/^(0.*;)[^;]*$/, `$1${values[index + 1] ?? ''}`),
    )
    .join('\n')

const credentialsOf = (programme: Programme, grades = gradesText, student = 1) =>
  new Map(
    buildCredentials(readGrades(grades, programme)[student]!, {
      institution: university,
      programme,
      now,
    }).map(({ code, credential }) => [code, credential]),
  )
const notesOf = (thing: unknown) =>
  ((thing as { additionalNote?: Thing[] }).additionalNote ?? [])
    .filter(({ subject }) => subject)
    .map(({ subject, noteLiteral }) => [(subject as Thing)['prefLabel'], noteLiteral])
/** What the facts of the diploma say, without the ones that are always there. */
const factsOf = ({ sections }: DiplomaContent, ...labels: string[]) =>
  sections
    .flatMap((section) => (section.type === 'facts' ? section.facts : []))
    .filter(({ label }) => labels.includes(label))
    .map(({ label, value }) => `${label}: ${value}`)

describe('In the credential', () => {
  const credentials = credentialsOf(example)
  const claimOf = (code: string) => credentials.get(code)!.credentialSubject.hasClaim

  test('What is the same for everybody is of the degree, and what is of the student, of what they have', () => {
    const degree = claimOf('COM')
    expect(notesOf(degree.specifiedBy)).toEqual([
      [
        both('Aprobado por', 'Approved by'),
        both('Consejo de Gobierno, el 12 de junio de 2025', 'Governing Council, on 12 June 2025'),
      ],
    ])
    // As the name of a person, what the grades say is not translated.
    expect(notesOf(degree)).toEqual([
      [both('Número de registro', 'Registration number'), { es: '2026-0412' }],
    ])
  })

  test('Each part only has its own, also inside the one of the degree', () => {
    const colabora = [
      [
        both('Colabora', 'In cooperation with'),
        both('Museo de la Ciencia de Ejemplo', 'Example Science Museum'),
      ],
    ]
    expect(notesOf(claimOf('COM-3').specifiedBy)).toEqual(colabora)
    expect(notesOf(claimOf('COM-1').specifiedBy)).toEqual([])
    const degree = claimOf('COM')
    const parts = 'hasPart' in degree ? degree.hasPart : []
    expect(parts.map(({ specifiedBy }) => notesOf(specifiedBy))).toEqual([[], [], colabora, []])
    expect(parts.flatMap(notesOf)).toEqual([])
  })

  test('With any of them it follows the European rules', async () => {
    const programme = readProgramme(withData([approved, distinction], [approved]))
    for (const credential of credentialsOf(programme, gradesWith('MENCIÓN', { 8: 'De honor' })).values()) {
      const pictures = [{ language: concept('language', 'es'), pages: [Buffer.from('a picture')] }]
      const { valid, problems } = await validateCredential(withPictures(credential, pictures))
      expect([valid, problems]).toEqual([true, []])
    }
  })

  test('Of a microcredential that is not of any degree', () => {
    const text = JSON.parse(standaloneText) as Programme
    text.microcredentials[0]!.otherData = [approved, distinction]
    const rows = standaloneGradesText
      .trimEnd()
      .split('\n')
      .map((line) =>
        line.startsWith('#') ? line : line + (line.startsWith('id') ? ';MENCIÓN' : ';De honor'),
      )
    const credential = credentialsOf(readProgramme(JSON.stringify(text)), rows.join('\n'), 0).get('DATOS')!
    const claim = credential.credentialSubject.hasClaim
    expect([...notesOf(claim.specifiedBy), ...notesOf(claim)]).toEqual([
      [approved.label, approved.text],
      [distinction.label, { es: 'De honor' }],
    ])
  })
})

describe('In the grades', () => {
  const programme = readProgramme(withData([distinction], [{ ...distinction, column: 'ACTA' }]))
  const withActa = (grades: string): string =>
    grades
      .split('\n')
      .map((line, index) =>
        line.startsWith('id;')
          ? `${line};ACTA`
          : line.startsWith('0')
            ? `${line};${index === 2 ? 'A-7' : '-'}`
            : line,
      )
      .join('\n')
      .replaceAll(/(;COM-[23];.*|;PROYECTO;.*);-$/gm, '$1;')
  const read = (values: Readonly<Record<number, string>>) =>
    readGrades(withActa(gradesWith('MENCIÓN', values)), programme)
  const mistakesIn = (text: string, of = programme) => mistakesOf(() => readGrades(text, of))

  test('What is of the degree is in any row of the student, and what is of a part, in its own', () => {
    for (const line of [5, 7, 8]) {
      const [marcos, ines] = read({ [line]: 'De honor' })
      expect([...ines!.ownData]).toEqual([['MENCIÓN', 'De honor']])
      expect([...marcos!.results[0]!.ownData]).toEqual([['ACTA', 'A-7']])
      expect([...marcos!.results[1]!.ownData]).toEqual([])
    }
  })

  test.each(['-', '–', '—'])('With a hyphen, they do not have it: %s', (hyphen) => {
    const [, ines] = read({ 8: hyphen })
    expect(ines!.award).toMatchObject({ awarded: true })
    expect([...ines!.ownData, ...ines!.results[0]!.ownData]).toEqual([])
    const grades = withActa(gradesWith('MENCIÓN', { 8: hyphen }))
    for (const credential of credentialsOf(programme, grades).values())
      expect(credential.credentialSubject.hasClaim).not.toHaveProperty('additionalNote')
  })

  test('What starts with a hyphen is not one', () => {
    expect([...read({ 8: '-12' })[1]!.ownData]).toEqual([['MENCIÓN', '-12']])
  })

  test('If it is missing, it is said only of who is going to have that credential', () => {
    const empty = withActa(gradesWith('MENCIÓN', {})).replaceAll(/;(A-7|-)$/gm, ';')
    const mistakes = mistakesIn(empty)
    // Marcos and Inés have passed COM-1, and Noa has not. Only Inés has the degree.
    expect(mistakes.map(({ line, code, details }) => [line, code, details['name']])).toEqual([
      [3, 'own-data-missing', 'ACTA'],
      [5, 'own-data-missing', 'ACTA'],
      [8, 'own-data-missing', 'MENCIÓN'],
    ])
    expect(describeMistakes(mistakes)).toContain(
      'Línea 3: falta «ACTA». Si este estudiante no lo tiene, escribe un guion: «-».',
    )
  })

  test('If its column is missing, it is said once, and only when it is needed', () => {
    const others = gradesWith('MENCIÓN', { 8: '-' })
    expect(mistakesIn(others).map(({ line, code, details }) => [line, code, details['units']])).toEqual([
      [2, 'column-missing', ['COM-1']],
    ])
    const ofDegree = readProgramme(withData([distinction]))
    const without = gradesText.replaceAll(/;[^;\n]*$/gm, '')
    expect(mistakesIn(without, ofDegree).map(({ details }) => details['units'])).toEqual([['COM']])
    const first = without.split('\n').slice(0, 4).join('\n')
    expect(readGrades(first, ofDegree)).toHaveLength(1)
  })

  test('What does not agree', () => {
    const twice = gradesWith('REGISTRO', { 5: '2026-0412', 8: '2026-0421' })
    expect(summary(mistakesIn(twice, example))).toEqual(['8 student-differs'])
    const elsewhere = gradesWith('ACTA', { 4: 'A-7' })
    const ofUnit = readProgramme(withData([], [{ ...distinction, column: 'ACTA' }]))
    const mistakes = mistakesIn(elsewhere, ofUnit)
    expect(summary(mistakes)).toContain('4 cell-not-used')
    expect(describeMistakes(mistakes)).toContain('«ACTA» no es de COM-2. Deja la celda vacía.')
  })
})

describe('What is wrong in the data of the programme', () => {
  const wrong = (ofDegree: unknown[], ofUnit: unknown[] = []) => {
    const text = withData(ofDegree as OtherData[], ofUnit as OtherData[])
    return mistakesOf(() => readProgramme(text)).map(({ code, path, details }) => [
      code,
      path,
      details['value'] ?? details['label'],
    ])
  }

  test('It has to say something, and only in one way', () => {
    expect(
      wrong([{ label: approved.label }, { ...approved, column: 'X' }], [{ label: approved.label }]),
    ).toEqual([
      ['other-data-empty', 'microcredentials[0].otherData[0]', 'Aprobado por'],
      ['other-data-empty', 'otherData[0]', 'Aprobado por'],
      ['other-data-twice', 'otherData[1]', undefined],
    ])
  })

  test('Its column is only its own', () => {
    const inColumn = (column: string) => ({ label: approved.label, column })
    // A mark of this part, one that is always there, and the same one twice.
    const ofUnit = ['ASISTENCIA', 'email', 'ACTA', 'ACTA'].map(inColumn)
    expect(wrong([], ofUnit).map(([code, path, value]) => `${value} ${code} ${path}`)).toEqual([
      'ASISTENCIA code-repeated microcredentials[0].otherData[0].column',
      'email column-reserved microcredentials[0].otherData[1].column',
      'ACTA code-repeated microcredentials[0].otherData[3].column',
    ])
    // A row says things of a part and of the degree at the same time.
    expect(wrong([inColumn('SE 1'), inColumn('ACTA')], [inColumn('ACTA')])).toEqual([
      ['code-repeated', 'otherData[0].column', 'SE 1'],
      ['code-repeated', 'otherData[1].column', 'ACTA'],
    ])
    // But two parts can have the same one.
    const same = programmeWith(({ microcredentials }) => {
      for (const unit of microcredentials) unit.otherData = [inColumn('ACTA')]
    })
    expect(readProgramme(same).microcredentials).toHaveLength(3)
  })

  test('It is translated as all the rest', () => {
    const text = withData([{ label: 'Aprobado por', text: both('El rectorado', 'The rector') }])
    const mistakes = mistakesOf(() => readProgramme(text))
    expect(mistakes.map(({ code, path }) => [code, path])).toEqual([
      ['translation-missing', 'otherData[0].label'],
    ])
    expect(mistakes[0]!.line).toBe(lineOf(text, '"label": "Aprobado por"'))
  })

  test('Only a degree has the ones of a degree', () => {
    const text = JSON.stringify({ ...JSON.parse(standaloneText), otherData: [approved] })
    expect(mistakesOf(() => readProgramme(text)).map(({ details }) => details['name'])).toEqual([
      'code',
      'kind',
      'title',
      'ects',
    ])
  })
})

describe('In the diploma', () => {
  const long = 'Comisión de Títulos Propios, por delegación del Consejo de Gobierno, en su sesión ordinaria'
  const programme = readProgramme(
    withData([approved, { label: both('Acuerdo', 'Agreement'), text: both(long, long) }, distinction]),
  )
  const credential = credentialsOf(programme, gradesWith('MENCIÓN', { 8: 'De honor' })).get('COM')!
  const diploma = (language: Language) => contentOf(credential, language, university)

  test('With the rest of the data, and the long ones with the texts', () => {
    expect(factsOf(diploma('es'), 'Aprobado por', 'Acuerdo', 'Mención')).toEqual([
      'Aprobado por: El rectorado',
      'Mención: De honor',
    ])
    expect(factsOf(diploma('en'), 'Approved by', 'Distinction')).toEqual([
      'Approved by: The rector',
      'Distinction: De honor',
    ])
    const [about] = diploma('es').sections
    const texts = about!.type === 'texts' ? about!.texts : []
    expect(texts).toContainEqual({ heading: 'Acuerdo', text: long })
    expect(texts.map(({ heading }) => heading)).not.toContain('Aprobado por')
    // What does not say what it is about is where it was, and nothing is twice.
    const others = texts.find(({ heading }) => heading === 'Además')!.text
    expect(others).toContain('Unidad de Cultura Científica')
    expect(others).not.toMatch(/rectorado|Comisión/)
  })

  test('The viewer reads them too', () => {
    const { parts } = readDocument(credential as unknown as Thing, 'es')
    const notes = JSON.stringify(parts)
    for (const [topic, text] of [
      ['Aprobado por', 'El rectorado'],
      ['Mención', 'De honor'],
    ])
      expect(notes).toMatch(new RegExp(`"text":"${text}"[^}]*"topic":"${topic}"`))
  })

  test('A cover can have one of them, by its label in any language, or all of them', async () => {
    const html =
      '<p>{{note.Mención}} · {{note.Approved by}}</p>{{#notes}}<p>{{label}}={{value}}</p>{{/notes}}'
    expect(textOf(await lay(html, diploma('es')))).toBe(
      `De honor · El rectorado Aprobado por=El rectorado Acuerdo=${long} Mención=De honor`,
    )
    expect(textOf(await lay('<p>{{note.Mención}} · {{note.Aprobado por}}</p>', diploma('en')))).toBe(
      'De honor · The rector',
    )
  })

  test('A cover says it when it is not there', async () => {
    const without = contentOf(credentialsOf(example).get('COM-1')!, 'es', university)
    const { mistakes } = await lay('<p>{{student}}</p>{{note.Mencion}}', without)
    expect(said(mistakes)).toEqual([
      expect.stringMatching(/«{{note\.Mencion}}» está vacío.*el rótulo esté igual/),
    ])
    expect(
      textOf(await lay('<p>{{kind}}{{#note.Mención}}x{{/note.Mención}}{{^notes}}!{{/notes}}', without)),
    ).toBe('Microcredencial universitaria!')
    expect(await wrongIn('<p>{{note.}}</p>')).toEqual([expect.stringContaining('«{{note.}}» no existe')])
  })

  test('A preview has something in each one', async () => {
    const cover = await write('<p>{{student}}</p>{{#programme}}<p>{{note.Mención}}</p>{{/programme}}')
    const preview = await previewDiplomas({ programme, institution: { ...university, cover } }, { now })
    expect(said(preview.mistakes)).toEqual([])
  })

  test('Of a credential made with another program, the same', async () => {
    const note = (es: string, topic: string) => ({
      type: 'Note',
      noteLiteral: { es },
      subject: { type: 'Concept', prefLabel: { es: topic } },
    })
    const hasClaim = {
      type: 'LearningActivity',
      title: { es: 'Taller' },
      additionalNote: [note('Ana Muestra', 'Ponente'), note('Luis Prueba', 'Ponente')],
      specifiedBy: {
        type: 'LearningActivitySpecification',
        additionalNote: note('Ana Muestra', 'Ponente'),
      },
      hasPart: { type: 'LearningActivity', additionalNote: note('Nadie', 'Ponente') },
    }
    const workshop = { credentialSubject: { type: 'Person', fullName: { es: 'Inés Muestra' }, hasClaim } }
    const content = contentOfAny(workshop, { language: 'es', own: 'es' })
    expect(textOf(await lay('<p>{{note.Ponente}}</p>', content))).toBe('Ana Muestra, Luis Prueba')
  })
})

describe('In Word', () => {
  const name = 'Otro dato de'

  test('Each one says what it is and, after a colon, what it says', () => {
    const { programme } = new WordDraft().read()
    const { $schema: _, ...written } = JSON.parse(programmeText)
    expect(programme).toEqual(written)
  })

  test('For several parts, with only one row', () => {
    const draft = new WordDraft()
    draft.row(name, 'COM').splice(0, 4, 'COM, COM-1, PROYECTO', 'Web : https://example.org', 'Web: a: b', '')
    const { programme } = draft.read()
    const data = { label: both('Web', 'Web'), text: both('https://example.org', 'a: b') }
    expect(programme.otherData![0]).toEqual(data)
    expect(programme.microcredentials[0]!.otherData).toEqual([data])
    expect(programme.finalProject!.otherData).toEqual([data])
  })

  test('What is wrong, as it is in the document', () => {
    const draft = new WordDraft()
    draft.row(name, 'COM').splice(0, 4, 'COM', 'Aprobado por:', 'https://example.org', '')
    draft.row(name, 'COM-3').splice(0, 4, 'COM-3', 'Colabora: el museo', 'With', '')
    expect(draft.mistakes()).toEqual([
      'Otro dato de, fila 2 (COM): «Aprobado por» no dice nada. Si es lo mismo para todos, falta su texto («Rótulo: texto»); si cambia con cada estudiante, su columna en las notas («Columna en las notas»).',
      'Otro dato de, fila 4 (COM-3), Inglés: falta la traducción («Inglés»). Si un texto del título está traducido, tienen que estarlo todos.',
    ])
    const strange = new WordDraft()
    strange.row(name, 'COM')[0] = 'COM-9'
    expect(strange.mistakes()).toEqual([
      'Otro dato de, fila 2 (COM-9), Otro dato de: el título no tiene ninguna parte «COM-9». Tiene «COM», «COM-1», «COM-2», «COM-3», «PROYECTO».',
    ])
    // Without the code of the degree, there are only the ones of its parts.
    strange.set('Título', 'Código', '')
    expect(strange.mistakes()).toContainEqual(
      expect.stringMatching(/«COM-9»\. Tiene «COM-1», «COM-2», «COM-3», «PROYECTO»\.$/),
    )
    strange.set('Título', 'Código', 'COM').row(name, 'COM-9')[0] = ''
    expect(strange.mistakes()).toEqual([
      'Otro dato de, fila 2: falta «Otro dato de»: el código del título, de la microcredencial o del proyecto, o varios separados por comas.',
    ])
  })
})
