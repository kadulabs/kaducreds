import { describe, expect, test } from 'vitest'
import { describeMistakes } from '../src/messages.ts'
import { readGrades } from '../src/programme/read-grades.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import {
  gradesText,
  mistakesOf,
  programmeText,
  programmeWith,
  recordsWith,
  replaced,
  summary,
} from './programme-support.ts'

const programme = readProgramme(programmeText)
const mistakesIn = (content: string | Uint8Array) => mistakesOf(() => readGrades(content, programme))

test('What each student of the example has passed', () => {
  const records = readGrades(gradesText, programme).map(({ student, results, award }) => ({
    name: student.givenName,
    passed: results.filter(({ passed }) => passed).map(({ unit, mark }) => `${unit.code} ${mark}`),
    award,
  }))
  expect(records).toEqual([
    {
      name: 'Marcos',
      passed: ['COM-1 850'],
      award: { awarded: false, unitsMissing: ['COM-2', 'COM-3', 'PROYECTO'], entryNotProven: true },
    },
    {
      name: 'Inés',
      passed: ['COM-1 930', 'COM-2 770', 'COM-3 pass', 'PROYECTO 880'],
      award: { awarded: true, date: '2026-07-01' },
    },
    {
      name: 'Noa',
      passed: ['COM-3 pass'],
      award: { awarded: false, unitsMissing: ['COM-1', 'COM-2', 'PROYECTO'], entryNotProven: false },
    },
  ])
})

describe('The final mark', () => {
  const markOf = (one: string, two: string) =>
    recordsWith([`1;COM-1;${one};${two};SÍ;2025-12-04;`])[0]!.results[0]!

  test.each([
    // 40 % and 60 %
    ['4,95', '4,95', 500, true],
    ['4,94', '4,94', 490, false],
    ['10', '10', 1000, true],
    ['0', '0', 0, false],
    // 5.65 exactly, that with binary decimals is a bit less.
    ['5,5', '5,75', 570, true],
  ])('%s and %s', (one, two, mark, passed) => {
    expect(markOf(one, two)).toMatchObject({ mark, passed })
  })

  test('It is the exact average, whatever the marks are', () => {
    const pairs = Array.from(
      { length: 201 * 9 },
      (_, index) => [Math.floor(index / 9) * 5, (index % 9) * 125] as const,
    )
    const records = recordsWith(
      pairs.map(([one, two], index) => `${index};COM-1;${one / 100};${two / 100};SÍ;2025-12-04;`),
    )
    // With whole numbers, and the half goes up.
    const expected = pairs.map(([one, two]) => Math.floor((one * 40 + two * 60 + 500) / 1000) * 10)
    expect(records.map(({ results }) => results[0]!.mark)).toEqual(expected)
  })

  test('The minimum is the one of the programme', () => {
    const strict = readProgramme(
      programmeWith(({ microcredentials }) => {
        microcredentials[0]!.assessment.minimum = 7.5
      }),
    )
    const passed = (mark: string) =>
      recordsWith([`1;COM-1;${mark};${mark};SÍ;2025-12-04;`], strict)[0]!.results[0]!.passed
    expect([passed('7,4'), passed('7,5')]).toEqual([false, true])
  })
})

test('Without a requirement it is not passed, whatever the mark is', () => {
  const [record] = recordsWith(['1;COM-1;10;10;NO;2025-12-04;'])
  expect(record!.results[0]).toMatchObject({ passed: false, mark: 1000, requirementsNotMet: ['ASISTENCIA'] })
})

describe('The programme', () => {
  const all = (entryProven: string) => [
    `1;COM-1;5;5;SÍ;2025-12-04;${entryProven}`,
    '1;COM-2;5;5;;2026-02-12;',
    '1;PROYECTO;5;5;;2026-06-01;',
    '1;COM-3;APTO;;;2026-04-09;',
  ]

  test('With everything passed, on the day of the last minutes', () => {
    expect(recordsWith(all('SÍ'))[0]!.award).toEqual({ awarded: true, date: '2026-06-01' })
  })

  test('Without having proven the entry requirements', () => {
    expect(recordsWith(all(''))[0]!.award).toEqual({
      awarded: false,
      unitsMissing: [],
      entryNotProven: true,
    })
  })

  test('When it does not ask to prove them', () => {
    const open = readProgramme(
      programmeWith((one) => {
        delete one.entryMustBeProven
      }),
    )
    expect(recordsWith(all(''), open)[0]!.award).toMatchObject({ awarded: true })
  })

  test('Something is missing', () => {
    expect(recordsWith(all('SÍ').slice(1))[0]!.award).toMatchObject({
      awarded: false,
      unitsMissing: ['COM-1'],
    })
  })
})

describe('What is wrong', () => {
  test('Everything at once, each thing with its line', () => {
    const text = [
      ['COM-1;7,75;9;SÍ', 'COM-1;;11;QUIZÁ'],
      ['Inés;Muestra Ejemplo;ines@example.org;COM-2', 'Ines;Muestra Ejemplo;ines@example.org;COM-1'],
      [
        '0002;Inés;Muestra Ejemplo;ines@example.org;COM-3',
        '0002;Inés;Muestra Ejemplo;ines@example.org;COM-9',
      ],
      ['2026-07-01', '01/07/2026'],
      ['0003;Noa;Prueba Muestra;;COM-3;APTO;;', '0003;Noa;Prueba Muestra;;COM-3;7;5;'],
    ].reduce((changed, [from, to]) => replaced(changed, from!, to!), gradesText)
    const mistakes = mistakesIn(text)
    // The comment of the first line also counts, as in an editor.
    expect(summary(mistakes)).toEqual([
      '3 mark-missing',
      '3 mark-wrong',
      '3 yes-or-no',
      '6 student-differs',
      '6 row-repeated',
      '6 cell-empty',
      '7 unit-unknown',
      '8 date-wrong',
      '10 pass-or-fail',
      '10 cell-not-used',
    ])
    expect(describeMistakes(mistakes)).toContain(
      'Línea 3: la nota de «SE 2» es «11», y tiene que ser un número de 0 a 10',
    )
  })

  test.each([
    ['an identifier with a path', '1/../2;COM-1;5;5;SÍ;2025-12-04;', 'id-wrong'],
    ['three decimals', '1;COM-1;5,125;5;SÍ;2025-12-04;', 'mark-wrong'],
    ['a day that does not exist', '1;COM-1;5;5;SÍ;2026-02-30;', 'date-wrong'],
    ['a year ago', '1;COM-1;5;5;SÍ;2024-12-04;', 'date-before-start'],
    ['a day that has not come', '1;COM-1;5;5;SÍ;2999-12-04;', 'date-in-future'],
    ['no date', '1;COM-1;5;5;SÍ;;', 'cell-empty'],
    ['entryProven', '1;COM-1;5;5;SÍ;2025-12-04;quizá', 'yes-or-no'],
    ['a cell less', '1;COM-1;5;5;SÍ;2025-12-04', 'cells-count'],
    ['a cell more', '1;COM-1;5;5;SÍ;2025-12-04;SÍ;x', 'cells-count'],
  ])('%s', (_, row, code) => {
    const written = row.replace('1/../2;', '1/../2;Inés;Muestra;;')
    expect(mistakesOf(() => recordsWith([written])).map((one) => one.code)).toEqual([code])
  })

  test('The address of mail', () => {
    const text = replaced(gradesText, 'marcos@example.org', 'marcos en example.org')
    expect(summary(mistakesIn(text))).toEqual(['3 email-wrong', '4 student-differs'])
  })

  test('No message says who the student is', () => {
    const text = replaced(
      replaced(gradesText, 'marcos@example.org', 'marcos en'),
      'COM-1;9;9,5',
      'COM-1;19;x',
    )
    const message = describeMistakes(mistakesIn(text.replaceAll('0002;Inés', 'año 2;Inés')))
    expect(message).toContain('«id» da nombre a los ficheros')
    expect(message).not.toMatch(/Marcos|marcos|Inés|Muestra|año 2/)
  })
})

describe('The header', () => {
  test.each([
    ['a column that is needed', 'familyName', 'apellidos', ['2 column-missing', '2 column-unknown']],
    ['the one of a mark', 'SE 2', 'SE2', ['2 column-missing', '2 column-unknown']],
    ['twice', 'SE 2', 'SE 1', ['2 column-missing', '2 column-repeated']],
  ])('%s', (_, from, to, codes) => {
    expect(summary(mistakesIn(replaced(gradesText, from, to)))).toEqual(codes)
  })

  test('A column of a part that nobody has done yet is not needed', () => {
    const text = 'id,givenName,familyName,unit,SE 1,date\n1,Inés,Muestra,COM-3,APTO,2026-04-09'
    expect(readGrades(text, programme)[0]!.results[0]).toMatchObject({ passed: true, mark: 'pass' })
  })

  test.each([
    ['nothing', ''],
    ['only the header', 'id;givenName;familyName;unit;date\n'],
  ])('With %s', (_, text) => {
    expect(summary(mistakesIn(text))).toEqual(['- grades-empty'])
  })
})

describe('As a spreadsheet writes it', () => {
  const expected = readGrades(gradesText, programme)

  test('With commas, quotes, the mark of UTF-8, the lines of Windows and empty cells at the end', () => {
    const text = gradesText
      .replaceAll(/(\d),(\d)/g, '$1.$2')
      .replaceAll(';', ',')
      .replaceAll('Ejemplo Ejemplo', '"Ejemplo Ejemplo"')
      .replaceAll(/$/gm, ',,')
      .replaceAll('\n', '\r\n')
    expect(readGrades(Buffer.from(`\uFEFF${text}`), programme)).toEqual(expected)
  })

  test('With the separator, quotes and a new line inside a cell', () => {
    const text = replaced(
      gradesText,
      '0003;Noa;Prueba Muestra;;COM-1',
      '0004;Noa;"La ""Prueba""; de\nMuestra";;COM-1',
    )
    const names = readGrades(text, programme).map(({ student }) => student.familyName)
    expect(names).toContain('La "Prueba"; de\nMuestra')
    // The line is still the one of the editor.
    expect(summary(mistakesIn(replaced(text, 'Muestra;;COM-3;APTO', 'Muestra;;COM-3;?')))).toEqual([
      '11 pass-or-fail',
    ])
  })

  test('With quotes that are not closed', () => {
    expect(summary(mistakesIn(replaced(gradesText, '0002;Inés', '0002;"Inés')))).toEqual(['5 quote-open'])
  })

  test('If it is not in UTF-8, it is said, and the names are not broken', () => {
    const mistakes = mistakesIn(Buffer.from(gradesText, 'latin1'))
    expect(summary(mistakes)).toEqual(['- not-utf8'])
    expect(describeMistakes(mistakes)).toContain('CSV UTF-8')
  })
})
