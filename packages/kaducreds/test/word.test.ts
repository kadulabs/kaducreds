import { describe, expect, it } from 'vitest'
import { filledDocument, templateDocument } from '../../../scripts/write_word_template.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import { type Unit, isDegree } from '../src/programme/schema.ts'
import { readProgrammeFromWord } from '../src/word/read-word.ts'
import { readTables } from '../src/word/tables.ts'
import { mistakesOf, programmeText } from './programme-support.ts'
import {
  WordDraft,
  cell,
  paragraph,
  row,
  table,
  wordExample,
  wordTemplate,
  wordWith,
} from './word-support.ts'

const { $schema: _, ...example } = JSON.parse(programmeText)
const draft = (): WordDraft => new WordDraft()
const UNIT = 'Microcredencial'

describe('the data of a programme, from Word', () => {
  it('are the same as in JSON', () => {
    const { programme, ignored } = readProgrammeFromWord(wordExample)
    expect(programme).toEqual(example)
    expect(ignored).toEqual([])
    expect(readProgramme(JSON.stringify(programme))).toEqual(programme)
  })

  it('can be written in the template, that says what is missing', () => {
    const missing = mistakesOf(() => readProgrammeFromWord(wordTemplate))
    expect(new Set(missing.map(({ code }) => code))).toEqual(new Set(['field-missing']))
    const names = missing.map(({ details }) => details['name'])
    expect(names).toContain('Nivel europeo (EQF)')
    expect(names).toContain('Resultado de aprendizaje')
    expect(names).toContain(UNIT)
    // It may not have it, and its table is still there, empty.
    expect(names).not.toContain('Proyecto final')
  })

  it('can be only of microcredentials, when what is of the degree is empty', () => {
    const own = ['Código', 'Tipo de título', 'Nombre', 'De qué trata', 'Para qué prepara', 'Créditos ECTS']
    const empty = draft()
    for (const label of [...own, 'Hay que acreditar los requisitos'])
      empty.set('Título', label, '').set('Título', label, '', { column: 2 })
    for (const cells of empty.table('Proyecto final').slice(1)) cells.fill('', 1)
    for (const name of ['Prueba', 'Requisito', 'Asignatura de'])
      for (const cells of empty.table(name)) if (cells.includes('PROYECTO')) cells.fill('')
    for (const cells of empty.table('Otro dato de')) if (cells[0] === 'COM') cells.fill('')
    const { programme } = empty.read()
    expect(isDegree(programme)).toBe(false)
    expect(programme.microcredentials).toEqual(example.microcredentials)

    // And with half of it, the rest is missing.
    empty.set('Título', 'Nombre', 'Comunicación de la ciencia')
    const missing = mistakesOf(() => empty.read()).map(({ cell: place, details }) => [place, details['name']])
    expect(missing).toEqual(['Código', 'Tipo de título', 'Créditos ECTS'].map((name) => ['Título', name]))
  })

  it('are in the documents that the repository has, that are the ones of the script', () => {
    expect(readTables(wordExample)).toEqual(readTables(filledDocument(example)))
    expect(readTables(wordTemplate)).toEqual(readTables(templateDocument()))
  })

  it('can be inside another document, in any order, and what is not read is said', () => {
    const changed = draft()
    const own = [
      ['Cronograma', 'Octubre'],
      ['Semana 1', 'Presentación'],
    ]
    changed.tables.splice(0, Infinity, ...changed.tables.toReversed(), own, [['', '']])
    const { programme, ignored } = changed.read()
    expect(ignored).toEqual(['Cronograma'])
    expect({ ...programme, microcredentials: programme.microcredentials.toReversed() }).toEqual(example)
  })

  it('are in one language when the other column is empty, or is not there', () => {
    const emptied = draft()
    const removed = draft()
    for (const cells of emptied.tables) {
      const column = cells[0]!.indexOf('Inglés')
      for (const texts of cells.slice(1)) texts[column] = ''
    }
    for (const cells of removed.tables) {
      const column = cells[0]!.indexOf('Inglés')
      for (const texts of cells) texts.splice(column, 1)
    }
    const { programme } = emptied.read()
    expect(programme.language).toBe('es')
    expect(programme.title).toBe('Comunicación de la ciencia')
    expect(JSON.stringify(programme)).not.toContain('"en":')
    expect(removed.read().programme).toEqual(programme)
  })

  it('have as main language the first one of the document with something', () => {
    const turned = draft()
    for (const cells of turned.tables) {
      const [es, en] = [cells[0]!.indexOf('Castellano'), cells[0]!.indexOf('Inglés')]
      for (const texts of cells.filter((one) => one.length > 2))
        [texts[es], texts[en]] = [texts[en] ?? '', texts[es] ?? '']
    }
    const onlyEnglish = draft()
    for (const cells of onlyEnglish.tables) {
      const column = cells[0]!.indexOf('Castellano')
      for (const texts of cells.slice(1)) if (texts[column + 1]) texts[column] = ''
    }
    expect(turned.read().programme).toEqual({ ...example, language: 'en' })
    expect(onlyEnglish.read().programme).toMatchObject({ language: 'en', title: 'Science Communication' })
  })

  it('can have the rows that were left over, and more than one table of a list', () => {
    const changed = draft()
    const parts = changed.table('Prueba')
    parts.splice(1, 0, ['', '', '', '', ''])
    changed.tables.push([parts[0]!, ...parts.splice(4)])
    expect(changed.read().programme).toEqual(example)
  })

  it('do not have what has not been chosen, even if a program has saved it as a text', () => {
    const { programme } = draft().set('Título', 'Hay que acreditar los requisitos', 'Elige…').read()
    expect(programme).not.toHaveProperty('entryMustBeProven')
  })

  it('can share a test between several microcredentials', () => {
    const changed = draft()
    for (const one of changed.table('Requisito').slice(1)) one[1] = 'COM-1, COM-3 y PROYECTO'
    const { microcredentials, finalProject } = changed.read().programme
    const codes = [...microcredentials, finalProject!].map(({ assessment }: Unit) =>
      assessment.requirements?.map(({ code }) => code),
    )
    expect(codes).toEqual([['ASISTENCIA'], undefined, ['ASISTENCIA'], ['ASISTENCIA']])
  })
})

describe('what is written in a cell', () => {
  it.each([
    [UNIT, 'Créditos ECTS', ['3,0', '3 ECTS', '3 créditos', '3.00 créditos ECTS'], 3],
    [UNIT, 'Horas de trabajo', ['75 h', '75 horas', ' 75 '], 75],
    [UNIT, 'Se puede cursar suelta', ['Sí', 'si', 'SÍ.'], true],
    [UNIT, 'Se califica', ['de 0 a 10', 'DE 0 A 10'], '0-10'],
    [
      'Título',
      'Empieza',
      ['6 de octubre de 2025', '6/10/2025', '06-10-2025', '2025-10-06', '6 octubre 2025'],
      '2025-10-06',
    ],
    ['Título', 'Áreas de estudio (ISCED-F)', ['0321', '0321 Periodismo, reportajes'], ['0321']],
    [
      'Título',
      'Idiomas en que se imparte',
      ['es, en', 'Español e inglés', 'castellano; INGLES'],
      ['es', 'en'],
    ],
  ])('is understood: %s, %s', (name, start, ways, expected) => {
    for (const way of ways) {
      const { programme } = draft().set(name, start, way).read()
      const thing = name === UNIT ? programme.microcredentials[0]! : programme
      const values: unknown[] = [
        ...Object.values(thing),
        ...Object.values(programme.microcredentials[0]!.assessment),
      ]
      expect(values).toContainEqual(expected)
    }
  })

  it.each([
    [UNIT, 'Créditos ECTS', 'tres', 'los créditos ECTS, un número mayor que 0'],
    [UNIT, 'Créditos ECTS', '0', 'los créditos ECTS, un número mayor que 0'],
    [UNIT, 'Horas de trabajo', '1.500', 'las horas de trabajo'],
    [UNIT, 'Semanas', '2,5', 'un número entero'],
    [UNIT, 'Se califica', 'De 0 a 100', '«De 0 a 10» o «Apto o no apto»'],
    [UNIT, 'Alguien vigila las pruebas', 'A veces', '«Sí» o «No»'],
    ['Título', 'Empieza', '31 de junio de 2026', 'una fecha, como «6 de octubre de 2025»'],
    ['Título', 'Empieza', 'octubre de 2026', 'una fecha'],
    ['Título', 'Empieza', '6 de brumario de 2026', 'una fecha'],
    ['Título', 'Áreas de estudio (ISCED-F)', 'Periodismo', 'los códigos ISCED-F 2013'],
    ['Título', 'Nivel europeo (EQF)', '9', 'de 1 a 8'],
    ['Título', 'Página web', 'example.org', 'una dirección web'],
  ])('or is not, and it is said only once: %s, %s, %s', (name, start, value, help) => {
    const mistakes = draft().set(name, start, value).mistakes()
    expect(mistakes).toHaveLength(1)
    const place = name === UNIT ? `${UNIT} COM-1` : name
    expect(mistakes[0]).toContain(`${place}, ${start}: `)
    expect(mistakes[0]).toContain('no vale. Lo que va aquí: ')
    expect(mistakes[0]).toContain(help)
  })
})

describe('what is wrong in a Word document', () => {
  it('is all said, each thing with its table and its row', () => {
    const changed = draft()
      .set(UNIT, 'Créditos ECTS', '', { position: 1 })
      .set('Título', 'Empieza', '31/2/2026')
    changed.table('Prueba')[3]![1] = 'COM-7'
    expect(changed.mistakes()).toEqual([
      'Título, Empieza: "31/2/2026" no vale. Lo que va aquí: una fecha, como «6 de octubre de 2025».',
      'Prueba, fila 4 (SE 1), De: el título no tiene ninguna parte «COM-7». Tiene «COM-1», «COM-2», «COM-3», «PROYECTO».',
      `${UNIT} COM-2: falta «Créditos ECTS»: los créditos ECTS, un número mayor que 0.`,
    ])
  })

  it.each<[string, (changed: WordDraft) => void, string[]]>([
    [
      'a label that is mistyped',
      (changed) => void (changed.row(UNIT, 'Créditos ECTS')[0] = 'Creditos ETCS'),
      [
        `${UNIT} COM-1: «Creditos ETCS» no es ningún dato de la plantilla. ¿Querías decir «Créditos ECTS»?`,
        `${UNIT} COM-1: falta «Créditos ECTS»: los créditos ECTS, un número mayor que 0.`,
      ],
    ],
    [
      'a label that is twice',
      (changed) => void changed.table('Título').push(['Página web', 'https://example.org', '']),
      ['Título: «Página web» está dos veces.'],
    ],
    [
      'a row without a label',
      (changed) => void changed.table('Título').push(['', 'https://example.org', '']),
      ['Título: hay algo escrito en una fila o en una columna que no tiene rótulo.'],
    ],
    [
      'a column that is missing',
      (changed) => void (changed.table('Prueba')[0]![1] = 'Parte'),
      [
        'Prueba: «Parte» no es ningún dato de la plantilla.',
        'Prueba: a la cabecera le falta la columna «De».',
      ],
    ],
    [
      'a column that is twice',
      (changed) => void (changed.table('Título')[0]![2] = 'Español'),
      ['Título: «Español» está dos veces.'],
    ],
    [
      'a table without languages',
      (changed) => void (changed.table('Ocupación de ESCO')[0] = ['Ocupación de ESCO', 'Nombre']),
      [
        'Ocupación de ESCO: «Nombre» no es ningún dato de la plantilla.',
        'Ocupación de ESCO: la cabecera no dice en qué idioma están los textos. Falta la columna «Castellano» o «Inglés».',
      ],
    ],
    [
      'a programme that is twice',
      (changed) => void changed.tables.push(changed.table('Título')),
      ['Título: la tabla «Título» está dos veces, y sólo puede haber una.'],
    ],
    [
      'a microcredential that is copied with its code',
      (changed) => void changed.set(UNIT, 'Código', 'COM-1', { position: 1 }),
      [
        `${UNIT} COM-1, Código: el código «COM-1» ya está en otro sitio.`,
        'Prueba, fila 4 (SE 1), De: el título no tiene ninguna parte «COM-2». Tiene «COM-1», «COM-3», «PROYECTO».',
        'Prueba, fila 5 (SE 2), De: el título no tiene ninguna parte «COM-2». Tiene «COM-1», «COM-3», «PROYECTO».',
      ],
    ],
    [
      'a value that does not change with the language, and does',
      (changed) => void changed.set('Título', 'Página web', 'https://example.org/en', { column: 2 }),
      ['Título, Página web: este dato es el mismo en todos los idiomas: sobra "https://example.org/en".'],
    ],
    [
      'a translation that is missing',
      (changed) => void changed.set('Prueba', 'SE 1', '', { column: 3 }),
      [
        'Prueba, fila 2 (SE 1), Inglés: falta la traducción («Inglés»). Si un texto del título está traducido, tienen que estarlo todos.',
      ],
    ],
    [
      'a row that does not say of what it is',
      (changed) => void changed.set('Asignatura de', 'COM-1', '', { column: 0 }),
      [
        'Asignatura de, fila 2: falta «Asignatura de»: el código de la microcredencial o del proyecto, o varios separados por comas.',
      ],
    ],
    [
      'an outcome that does not exist',
      (changed) => void (changed.table('Capacidad de ESCO')[1]![1] = 'CON 9'),
      [
        'Capacidad de ESCO, fila 2, De: «CON 9» no está en los resultados de aprendizaje del título, que son «CON 1», «CON 2», «HAB 1», «HAB 2», «HAB 3», «COM 1», «COM 2».',
      ],
    ],
    [
      'a text that is missing',
      (changed) => void (changed.table('Resultado de aprendizaje')[1] = ['CON 1', '', '', 'Conocimiento']),
      [
        'Resultado de aprendizaje, fila 2 (CON 1): falta «Castellano»: qué sabe o sabe hacer quien lo supera.',
      ],
    ],
    [
      'a value of a list that is not understood',
      (changed) => void (changed.table('Resultado de aprendizaje')[1]![3] = 'Saber'),
      [
        'Resultado de aprendizaje, fila 2 (CON 1), Tipo: "Saber" no vale. Lo que va aquí: «Conocimiento», «Habilidad» o «Competencia».',
      ],
    ],
    [
      'the tests that are missing',
      (changed) => void changed.table('Prueba').splice(5, 1),
      [
        `${UNIT} COM-3: falta «Prueba»: las pruebas que cuentan para la nota. Van en la tabla «Prueba», con su código en «De».`,
      ],
    ],
    [
      'weights that do not add up',
      (changed) => void changed.set('Prueba', 'SE 1', '30', { column: 4 }),
      [`${UNIT} COM-1: los pesos suman 90, y tienen que sumar 100.`],
    ],
    [
      'credits that do not add up',
      (changed) => void changed.set('Título', 'Créditos ECTS', '15'),
      ['Título, Créditos ECTS: el título dice 15 ECTS, y sus partes suman 12.'],
    ],
  ])('can be %s', (_what, change, expected) => {
    const changed = draft()
    change(changed)
    expect(changed.mistakes()).toEqual(expected)
  })

  it('can be that it does not have the tables', () => {
    const own = table(row(cell(paragraph('Cronograma')), cell(paragraph('x'))))
    const [only, ...others] = mistakesOf(() => readProgrammeFromWord(wordWith(own)))
    expect(others).toEqual([])
    expect(only).toMatchObject({ code: 'table-missing', details: { name: 'Título' } })
  })
})

describe('the labels of a university', () => {
  const labels = { 'Créditos ECTS': 'Crèdits ECTS', Sí: 'Sí, cal', Castellano: 'Català', Prueba: 'Prova' }
  /** The example with those labels, as the university would have it. */
  function translated(): WordDraft {
    const changed = draft()
    for (const cells of changed.tables)
      for (const texts of cells)
        for (const [index, text] of texts.entries())
          texts[index] = labels[text as keyof typeof labels] ?? text
    return changed
  }

  it('are read as the ones of the template', () => {
    expect(translated().read({ labels }).programme).toEqual(example)
    expect(translated().mistakes()).not.toEqual([])
  })

  it('are the ones that the mistakes say', () => {
    const changed = translated()
      .set(UNIT, 'Crèdits ECTS', 'tres')
      .set(UNIT, 'Se comprueba la identidad', 'Sí')
    expect(changed.mistakes({ labels })).toEqual([
      `${UNIT} COM-1, Crèdits ECTS: "tres" no vale. Lo que va aquí: los créditos ECTS, un número mayor que 0.`,
      `${UNIT} COM-1, Se comprueba la identidad: "Sí" no vale. Lo que va aquí: «Sí, cal» o «No».`,
    ])
  })
})
