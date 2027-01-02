import { createCanvas, loadImage } from '@napi-rs/canvas'
import { describe, expect, test } from 'vitest'
import { contentOfAny } from '../src/diploma/content-of-any.ts'
import type { DiplomaContent, Section } from '../src/diploma/diploma.ts'
import { PAGE, drawDiploma } from '../src/diploma/draw.ts'
import { drawPages, drawPdf } from '../src/diploma/render.ts'
import { contrast } from '../src/diploma/sheet.ts'
import { widthOf } from '../src/diploma/text.ts'
import type { Institution } from '../src/institution.ts'
import {
  type Drawn,
  SHAPES,
  diplomaOf,
  expectComplete,
  expectReadable,
  record,
  squeeze,
  svg,
  textsOf,
  words,
  written,
} from './diploma-support.ts'
import { example } from './support.ts'

describe('What it says comes from the credential', () => {
  test('A microcredential', () => {
    const { sections, notice, ...first } = diplomaOf('COM-1')
    expect(first).toMatchObject({
      scope: 'unit',
      institution: { name: 'Universidad de Ejemplo' },
      kind: 'Microcredencial universitaria',
      title: 'Comunicar la ciencia en público',
      student: 'Inés Muestra Ejemplo',
      facts: [
        { label: 'Créditos', value: '3 ECTS' },
        { label: 'Dedicación', value: '75 horas' },
        { label: 'Calificación', value: '9,3 / 10' },
        { label: 'Nivel europeo', value: 'Nivel 6' },
        { label: 'Fecha', value: '4 de diciembre de 2025' },
      ],
    })
    expect(notice).toContain('no demuestra nada por sí sola')
    expect(sections.map(({ type }) => type)).toEqual([
      'texts',
      'facts',
      'outcomes',
      'texts',
      'assessment',
      'facts',
    ])
    expect(sections[4]).toMatchObject({
      parts: [
        { text: 'Plan de la charla', weight: '40 %', grade: '9,0' },
        { text: 'Charla ante un tribunal', weight: '60 %', grade: '9,5' },
      ],
      total: { grade: '9,3 / 10' },
    })
  })

  test('A programme, with its parts', () => {
    const { scope, kind, sections } = diplomaOf('COM')
    expect([scope, kind]).toEqual(['programme', 'Título de experto'])
    const units = sections.find(({ type }) => type === 'units') as Extract<Section, { type: 'units' }>
    expect(units.units.map(({ code, credits, grade }) => [code, credits, grade])).toEqual([
      ['COM-1', '3', '9,3 / 10'],
      ['COM-2', '3', '7,7 / 10'],
      ['COM-3', '3', 'Apto'],
      ['PROYECTO', '3', '8,8 / 10'],
    ])
  })

  test('In English there is nothing in Spanish', () => {
    const { pageOf, ...content } = diplomaOf('COM-1', 'en')
    expect(content.title).toBe('Communicating Science in Public')
    expect(pageOf(2, 3)).toBe('Page 2 of 3')
    const spanish = textsOf(diplomaOf('COM-1')).filter((text) => /\p{Ll} \p{Lu}?\p{Ll}/u.test(text))
    // The name of the student, and what the university only has in one language.
    const same = textsOf(content).filter((text) => spanish.includes(text))
    expect(same).toEqual([
      'Inés Muestra Ejemplo',
      'Plaza Mayor, 1, 28000 Madrid',
      'Sistema de garantía de calidad: https://example.org/calidad',
    ])
  })

  describe.for(SHAPES)('In %s', ([, size]) => {
    test.for(['COM-1', 'COM-3', 'COM'])('all of it is drawn: %s', async (code) => {
      const content = diplomaOf(code)
      const pages = await record(content, size)
      expectComplete(content, pages)
      expectReadable(pages)
      expect(written(pages)).toContain(squeeze(content.pageOf(pages.length, pages.length)))
      // Behind the cover, only a page. In portrait, who issues the degree goes to another one.
      expect(pages).toHaveLength(code === 'COM' && size !== PAGE ? 3 : 2)
      expect(pages[1]).toMatchObject({ width: size.width, height: size.height })
    })
  })
})

describe('Of a credential made with another program', () => {
  const inSpanish = { language: 'es', own: 'es' } as const
  const note = (es: string, topic?: string) => ({
    type: 'Note',
    noteLiteral: { es },
    ...(topic && { subject: { type: 'Concept', prefLabel: { es: topic } } }),
  })
  const credentialOf = (hasClaim: object | object[], others: object = {}) => ({
    type: ['VerifiableCredential', 'EuropeanDigitalCredential'],
    issuer: { id: 'urn:issuer', type: 'Organisation', legalName: { es: 'Otra Universidad' } },
    credentialSubject: {
      type: 'Person',
      givenName: { es: 'Inés' },
      familyName: { es: 'Muestra' },
      fullName: { es: 'Inés Muestra' },
      nationalID: { type: 'LegalIdentifier', notation: '00000000T' },
      contactPoint: {
        type: 'ContactPoint',
        emailAddress: { id: 'mailto:ines@example.org', type: 'Mailbox' },
      },
      hasClaim,
    },
    ...others,
  })
  const activity = {
    type: 'LearningActivity',
    title: { es: 'Taller de divulgación' },
    awardedBy: { type: 'AwardingProcess', awardingDate: '2026-11-20T00:00:00+01:00' },
    workload: 'PT8H',
  }

  test('It says what the credential says, whatever it is', async () => {
    const supplement = { type: 'WebResource', contentURL: 'https://example.org/programa' }
    const content = contentOfAny(
      credentialOf(
        {
          ...activity,
          additionalNote: [note('Unidad de Cultura Científica', 'Organiza'), note('Mención de honor')],
          supplementaryDocument: supplement,
          entitlesTo: { type: 'LearningEntitlement', title: { es: 'Acceso al nivel avanzado' } },
        },
        { validUntil: '2030-11-20T00:00:00+01:00' },
      ),
      inSpanish,
    )
    expect(content).toMatchObject({
      institution: { name: 'Otra Universidad' },
      student: 'Inés Muestra',
      hasPassed: 'ha participado en',
      title: 'Taller de divulgación',
      facts: [
        { label: 'Dedicación', value: '8 horas' },
        { label: 'Fecha', value: '20 de noviembre de 2026' },
        { label: 'Vale hasta', value: '20 de noviembre de 2030' },
      ],
    })
    const said = JSON.stringify(content.sections)
    expect(said).toContain('{"label":"Organiza","value":"Unidad de Cultura Científica"}')
    for (const text of ['Mención de honor', supplement.contentURL, 'Acceso al nivel avanzado', '00000000T'])
      expect(said).toContain(text)
    // It is printed and shown.
    expect(said).not.toContain('ines@example.org')
    const pages = await record(content)
    expectComplete(content, pages)
    expectReadable(pages)
  })

  test.for([
    ['LearningAchievement', 'ha obtenido'],
    ['LearningActivity', 'ha participado en'],
    ['LearningEntitlement', 'tiene derecho a'],
  ] as const)('The sentence of a %s', ([type, hasPassed]) => {
    const claim = { ...activity, type }
    expect(contentOfAny(credentialOf(claim), inSpanish).hasPassed).toBe(hasPassed)
    const both = [claim, { ...activity, type: 'LearningAssessment', title: { es: 'Otra cosa' } }]
    expect(contentOfAny(credentialOf(both), inSpanish).hasPassed).toBe('ha obtenido')
  })

  test('With tests and with parts, their tables', () => {
    const testOf = (title: string, grade: string) => ({
      type: 'LearningAssessment',
      title: { es: title },
      grade: note(grade),
    })
    const part = { type: 'LearningAchievement', title: { es: 'Primera parte' } }
    const { sections, scope } = contentOfAny(
      credentialOf({
        ...part,
        title: { es: 'Título' },
        hasPart: [part],
        provenBy: { ...testOf('Evaluación', '8'), hasPart: [testOf('Trabajo', '7'), testOf('Examen', '9')] },
      }),
      inSpanish,
    )
    expect(scope).toBe('programme')
    expect(sections).toContainEqual(
      expect.objectContaining({
        type: 'units',
        units: [expect.objectContaining({ title: 'Primera parte' })],
      }),
    )
    expect(sections).toContainEqual(
      expect.objectContaining({
        type: 'assessment',
        columns: { part: 'Prueba', weight: '', grade: 'Nota' },
        parts: [
          { text: 'Trabajo', grade: '7' },
          { text: 'Examen', grade: '9' },
        ],
        total: { label: 'Calificación final', grade: '8' },
      }),
    )
  })

  test.for(['es', 'en'] as const)('The example, in %s', async (own) => {
    const content = contentOfAny(example(), { language: own, own })
    const pages = await record(content)
    expectComplete(content, pages)
    expectReadable(pages)
    expect(content.facts).toHaveLength(5)
  })

  test('In a language that has no words of ours, its texts and the ones in English', () => {
    const catalan = { type: 'LearningActivity', title: { ca: 'Taller de divulgació' }, workload: 'PT8H' }
    expect(contentOfAny(credentialOf(catalan), { language: 'ca', own: 'en' })).toMatchObject({
      hasPassed: 'has taken part in',
      title: 'Taller de divulgació',
      facts: [{ label: 'Workload', value: '8 hours' }],
    })
  })

  test('With nothing more than the name', async () => {
    const content = contentOfAny({ credentialSubject: { fullName: 'Inés Muestra' } }, inSpanish)
    expect(content).toMatchObject({ student: 'Inés Muestra', facts: [] })
    expectReadable(await record(content))
  })
})

describe('The image of each university', () => {
  test.for(['#000000', '#ffffff', '#fff36b', '#00ff00', '#8c8c8c', '#7b1e3a', undefined])(
    'All the texts are read with the colour %s',
    async (color) => {
      const image = color ? { color } : {}
      for (const forDark of [false, true])
        expectReadable(
          await record(diplomaOf('COM', 'es', { ...image, logo: { image: svg(300, 100), forDark } })),
        )
    },
  )

  test.for([
    ['two colours', { color: '#7b1e3a', secondaryColor: '#b07d2b' }, '#7b1e3a', '#b07d2b'],
    ['only one', { color: '#7b1e3a' }, '#7b1e3a', '#7b1e3a'],
    // Darkened, because on paper they would not be seen.
    ['a white one', { color: '#7b1e3a', secondaryColor: '#ffffff' }, '#7b1e3a', '#757575'],
    ['a main one almost white', { color: '#fffbe6', secondaryColor: '#00ff00' }, '#78766c', '#00ff00'],
  ] as const)('The colours are in each page: %s', async ([, colours, main, second]) => {
    const [cover, ...others] = await record(diplomaOf('COM', 'es', colours))
    expect([cover!.colourAt(10, 10), cover!.colourAt(PAGE.width - 10, 10)]).toEqual([main, second])
    expect(others.length).toBeGreaterThan(0)
    for (const { width, colourAt } of others)
      expect([colourAt(width / 2, 10), colourAt(width / 2, 23)]).toEqual([main, second])
  })

  test.for([
    ['wide', 900, 100],
    ['with a name', 400, 100],
    ['square', 100, 100],
    ['tall', 100, 400],
    ['very small', 12, 8],
  ] as const)('A logo that is %s keeps its proportions', async ([, width, height]) => {
    for (const forDark of [false, true])
      for (const [, size] of SHAPES) {
        const content = diplomaOf('COM-1', 'es', { logo: { image: svg(width, height), forDark } })
        const pages = await record(content, size)
        for (const { pictures } of pages) {
          const [logo, ...more] = pictures
          expect(more).toEqual([])
          expect((logo!.right - logo!.left) / (logo!.bottom - logo!.top)).toBeCloseTo(width / height, 1)
          expect(logo!.bottom - logo!.top).toBeLessThanOrEqual(112)
          // What is made for a dark background is on one, and the others, on the paper.
          expect(contrast(logo!.behind, '#ffffff') >= 4.5).toBe(forDark)
        }
        expectReadable(pages)
      }
  })

  test('The name is written when there is no logo, or when it cannot have it inside', async () => {
    const isName = ({ text }: Drawn): boolean => text.startsWith('Universidad')
    const placesIn = async (image: Partial<Institution>) =>
      (await record(diplomaOf('COM-1', 'es', image))).map(({ texts, height }) => ({
        head: texts.some((text) => isName(text) && text.bottom < 210),
        foot: texts.some((text) => isName(text) && text.top > height - 84),
      }))
    const inBoth = [
      { head: true, foot: false },
      { head: true, foot: true },
    ]
    expect(await placesIn({})).toEqual(inBoth)
    expect(await placesIn({ logo: { image: svg(100, 100), forDark: false } })).toEqual(inBoth)
    // Behind the cover it is always at the foot.
    expect(await placesIn({ logo: { image: svg(400, 100), forDark: false } })).toEqual([
      { head: false, foot: false },
      { head: false, foot: true },
    ])
  })
})

describe.for(SHAPES)('Nothing is cut, in %s', ([, size]) => {
  const long = (change: Partial<DiplomaContent>): DiplomaContent => ({ ...diplomaOf('COM'), ...change })

  test('A long title with twelve parts and fourteen outcomes', async () => {
    const title =
      'Comunicación de la ciencia y de la tecnología a públicos que no son especialistas, en museos, medios, redes sociales y centros educativos'
    const base = diplomaOf('COM')
    const sections = base.sections.map((section): Section => {
      if (section.type === 'units')
        return {
          ...section,
          units: Array.from({ length: 12 }, (_, index) => ({
            ...section.units[0]!,
            code: `P-${index}`,
            title,
          })),
        }
      if (section.type !== 'outcomes') return section
      const [first] = section.outcomes
      const skills = ['una', 'dos', 'tres']
      return {
        ...section,
        outcomes: Array.from({ length: 14 }, (_, index) => ({
          ...first!,
          code: `RA-${index}`,
          text: words(20 + index),
          skills,
        })),
      }
    })
    const content = long({
      title,
      sections,
      student: 'María de la Concepción Ejemplo-Muestra García de los Ejemplos',
    })
    const pages = await record(content, size)
    expect(pages.length).toBeGreaterThan(3)
    expectComplete(content, pages)
    expectReadable(pages)
  })

  test('What does not fit in a page goes on in the next one', async () => {
    const sections: Section[] = [
      { type: 'texts', title: 'Un texto', texts: [{ heading: 'De qué trata', text: words(1500) }] },
      {
        type: 'outcomes',
        title: 'Una fila',
        skillsLabel: 'ESCO',
        outcomes: [
          { code: 'RA-1', kind: 'Capacidad', text: words(900), skills: ['una', 'dos'] },
          { code: 'RA-2', kind: 'Capacidad', text: 'Corta', skills: words(80).split(' ') },
          { code: 'RA-3', kind: 'Capacidad', text: 'La última', skills: [] },
        ],
      },
    ]
    const pages = await record(long({ sections }), size)
    const all = pages.flatMap(({ texts }) => texts.flatMap(({ text }) => text.split(' ')))
    // Between two pages there are a foot and a head, so the words are looked for one by one.
    const counted = (word: string): number => all.filter((one) => one === word).length
    expect([counted('palabra1499'), counted('palabra899'), counted('palabra79')]).toEqual([1, 2, 3])
    for (const word of words(1500).split(' ')) expect(counted(word), word).toBeGreaterThan(0)
    expect(written(pages)).toContain('Laúltima')
    expectReadable(pages)
  })

  test('The skills of ESCO are not announced when there are none', async () => {
    const outcomesWith = (skills: string[]): Section[] => [
      {
        type: 'outcomes',
        title: 'Resultados',
        skillsLabel: 'En ESCO',
        outcomes: [{ code: 'RA-1', kind: 'Capacidad', text: 'Una', skills }],
      },
    ]
    expect(written(await record(long({ sections: outcomesWith(['una']) }), size))).toContain('EnESCO')
    expect(written(await record(long({ sections: outcomesWith([]) }), size))).not.toContain('EnESCO')
  })

  test.for([
    [
      'one very long word',
      'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft',
    ],
    ['many words', words(40)],
    ['one letter', 'X'],
  ] as const)('A name and a title with %s', async ([, text]) => {
    const institution = { name: text, color: '#7b1e3a', secondaryColor: '#7b1e3a' }
    const pages = await record(
      long({ student: `${text} Ejemplo`, title: text, kind: text, institution }),
      size,
    )
    expect(written(pages)).toContain(squeeze(`${text} Ejemplo`))
    expectReadable(pages)
  })

  test('The letters of a name that the main font does not have', async () => {
    // They come from the other font of the package, and not from the ones of the computer, that can have none.
    const style = { size: 100, leading: 100, color: '#000000' }
    expect(widthOf('ị', { face: 'serif', ...style })).toBe(widthOf('ị', { face: 'sans', ...style }))
    expect(widthOf('i', { face: 'serif', ...style })).not.toBe(widthOf('i', { face: 'sans', ...style }))
    const [page] = await record(long({ student: 'Thị Muestra' }), size)
    expect(page!.texts.some(({ text }) => text.includes('Thị'))).toBe(true)
    expectReadable([page!])
  })
})

describe('The files', () => {
  test('The pictures, that any program can open', async () => {
    const pages = await drawPages(diplomaOf('COM-1'))
    expect(pages.length).toBe(2)
    for (const page of pages) {
      const { width, height } = await loadImage(page)
      expect([width, height]).toEqual([PAGE.width, PAGE.height])
      expect(page.length).toBeLessThan(150_000)
    }
  })

  test('With so few colours, nobody notices the difference', async () => {
    const [encoded] = await drawPages(diplomaOf('COM-1'))
    const [original, reduced] = [createCanvas(PAGE.width, PAGE.height), createCanvas(PAGE.width, PAGE.height)]
    let isFirst = true
    await drawDiploma(diplomaOf('COM-1'), () => {
      const context = isFirst
        ? original.getContext('2d')
        : createCanvas(PAGE.width, PAGE.height).getContext('2d')
      isFirst = false
      return context
    })
    reduced.getContext('2d').drawImage(await loadImage(encoded!), 0, 0)
    const [one, other] = [original, reduced].map((canvas) => canvas.data())
    let most = 0
    for (let at = 0; at < one!.length; at++) most = Math.max(most, Math.abs(one![at]! - other![at]!))
    expect(most).toBeLessThanOrEqual(16)
  })

  test('A PDF with all the languages, and with letters and not a picture of them', async () => {
    const pdf = Buffer.from(await drawPdf([diplomaOf('COM-1'), diplomaOf('COM-1', 'en')]))
    const text = pdf.toString('latin1')
    expect(text.startsWith('%PDF-')).toBe(true)
    expect(text.match(/\/Type\s*\/Page\b/g)).toHaveLength(4)
    expect(text).toContain('/ToUnicode')
    // The fonts go inside: it looks the same in a computer that does not have them.
    for (const font of ['IbarraRealNova-SemiBold', 'PublicSans-Regular']) expect(text).toContain(font)
  })
})
