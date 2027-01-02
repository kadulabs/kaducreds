import { describe, expect, test } from 'vitest'
import { example } from './support.ts'
import { briefly, formatsOf } from '../src/reading/formats.ts'
import { type Part, type ReadCredential, readDocument } from '../src/reading/document.ts'
import type { Thing } from '../src/reading/json.ts'
import { languagesOf } from '../src/reading/languages.ts'
import type { Value } from '../src/reading/reader.ts'

const PNG = 'iVBORw0KGgoAAAANSUhEUg=='
const achievement = (properties: Thing = {}): Thing => ({
  id: 'urn:achievement',
  type: 'LearningAchievement',
  title: { es: 'Comunicación', en: 'Communication' },
  ...properties,
})
const credentialOf = (claim: Thing | Thing[], properties: Thing = {}): Thing => ({
  type: ['VerifiableCredential', 'EuropeanDigitalCredential'],
  credentialSubject: { type: 'Person', fullName: { es: 'Inés Muestra' }, hasClaim: claim },
  ...properties,
})
const allParts = (parts: readonly Part[]): Part[] => parts.flatMap((part) => [part, ...allParts(part.parts)])
const partOf = (read: ReadCredential, id: string): Part =>
  allParts(read.parts).find((part) => part.id === id)!
/** What is said of the first achievement, by its property. */
function saidOf(claim: Thing, language = 'es'): Record<string, Value[]> {
  const { fields } = partOf(readDocument(credentialOf(achievement(claim)), language), 'achievement-1')
  return Object.fromEntries(fields.map(({ name, values }) => [name, values]))
}
const concept = (id: string, es: string): Thing => ({ id, type: 'Concept', prefLabel: { es } })

describe('the example', () => {
  const read = readDocument(example(), 'es')

  test('begins with what everybody asks', () => {
    expect(read).toMatchObject({
      title: { text: 'Microcredencial Universitaria en Comunicar la ciencia en público' },
      holder: { text: 'Marcos Ejemplo Ejemplo' },
      issuer: { text: 'Universidad de Ejemplo' },
      date: '2026-12-04T00:00:00+01:00',
      credits: { kind: 'credits', points: '3' },
    })
    expect(read.diploma?.pages).toEqual([expect.stringMatching(/^data:image\/png;base64,/)])
  })

  test('has each thing inside the one that it explains', () => {
    const outline = (parts: readonly Part[]): unknown[] =>
      parts.map(({ id, parts: children }) => (children.length > 0 ? [id, outline(children)] : id))
    expect(outline(read.parts)).toEqual([
      'person-1',
      ['achievement-1', [['assessment-1', ['assessment-2', 'assessment-3']], 'activity-1']],
      'issuer-1',
      'credential-1',
    ])
    // The same places in another language.
    expect(outline(readDocument(example(), 'en').parts)).toEqual(outline(read.parts))
  })

  test.each(['es', 'en'])('says in %s everything that the file says', (language) => {
    const said = JSON.stringify(readDocument(example(), language))
    // Said as people say them.
    const shorter: Record<string, string> = {
      'Sistema Europeo de Transferencia y Acumulación de Créditos': '"ECTS"',
      'European Credit Transfer System': '"ECTS"',
      SPA: language === 'es' ? '"español"' : '"Spanish"',
    }
    const texts = textsOf(example(), language)
    expect(texts.length).toBeGreaterThan(100)
    expect(
      texts.filter((text) => !said.includes(shorter[text] ?? JSON.stringify(text).slice(1, -1))),
    ).toEqual([])
  })

  test('says the grade without opening anything', () => {
    expect(partOf(read, 'achievement-1')).toMatchObject({
      grade: { text: '8,5 / 10' },
      credits: { kind: 'credits', points: '3' },
      date: '2026-12-04T00:00:00+01:00',
    })
  })
})

/** What is for people in a credential, in a language. Of the diploma, only its text: the other languages have their own. */
function textsOf(value: unknown, language: string, name = ''): string[] {
  if (['id', 'type', '@context', 'credentialSchema', 'individualDisplay', 'notation'].includes(name))
    return []
  if (Array.isArray(value)) return value.flatMap((one) => textsOf(one, language))
  if (typeof value !== 'object' || value === null) return [String(value)]
  const things = value as Thing
  if (name === 'displayParameter')
    return textsOf({ title: things['title'], description: things['description'] }, language)
  if ('en' in things || 'es' in things) return textsOf(things[language] ?? Object.values(things)[0], language)
  return Object.entries(things).flatMap(([property, one]) =>
    // Of a word of a vocabulary, only its name.
    things['type'] === 'Concept' && property !== 'prefLabel' ? [] : textsOf(one, language, property),
  )
}

describe('the languages', () => {
  const language = (code: string): Thing => ({
    id: `http://publications.europa.eu/resource/authority/language/${code}`,
    type: 'Concept',
  })

  test('are the ones of its texts, the main one first', () => {
    const display = { primaryLanguage: language('ENG'), individualDisplay: [{ language: language('CAT') }] }
    const claim = achievement({ mode: { type: 'Concept', prefLabel: { fr: 'En ligne' } } })
    expect(languagesOf(credentialOf(claim, { displayParameter: display }))).toEqual(['en', 'ca', 'es'])
    expect(languagesOf(credentialOf([]))).toEqual(['es'])
  })

  test('say when a text is in another one', () => {
    const claim = { description: { 'en-GB': 'In English', es: 'En español' }, altLabel: { ca: ['U', 'Dos'] } }
    expect(saidOf(claim, 'en')).toEqual({
      description: [{ kind: 'text', text: 'In English' }],
      altLabel: [
        { kind: 'text', text: 'U', language: 'ca' },
        { kind: 'text', text: 'Dos', language: 'ca' },
      ],
    })
  })

  test('choose the diploma, and say if it is another one', () => {
    const diploma = (code: string, content: string): Thing => ({
      language: language(code),
      displayDetail: [
        { page: 2, image: { content: `${PNG.slice(0, -2)}22` } },
        { page: 1, image: { content } },
      ],
    })
    const display = { individualDisplay: [diploma('SPA', `${PNG}`), diploma('ENG', '/9j/4AAQ')] }
    const read = (code: string) => readDocument(credentialOf([], { displayParameter: display }), code).diploma
    expect(read('en')?.pages[0]).toBe('data:image/jpeg;base64,/9j/4AAQ')
    expect(read('es')?.pages).toHaveLength(2)
    expect(read('fr')).toMatchObject({
      language: 'es',
      pages: [`data:image/png;base64,${PNG}`, expect.anything()],
    })
  })
})

describe('what it says', () => {
  test('is in few words if it can be', () => {
    const said = saidOf({
      awardedBy: { awardingBody: { type: 'Organisation', legalName: { es: 'Universidad de Ejemplo' } } },
      creditReceived: { type: 'CreditPoint', point: '3', framework: concept('urn:ects', 'ECTS') },
      homepage: { type: 'WebResource', contentURL: 'https://example.org/a', title: { es: 'La web' } },
      temporal: { type: 'PeriodOfTime', startDate: '2026-10-05', endDate: '2026-12-04' },
      workload: 'PT75H',
      isPartialQualification: false,
      language: [concept('http://example.org/es', 'español'), concept('urn:x', 'inglés')],
      location: {
        type: 'Location',
        address: {
          type: 'Address',
          fullAddress: { type: 'Note', noteLiteral: { es: 'Plaza Mayor, 1' } },
          countryCode: concept('urn:esp', 'España'),
        },
      },
    })
    expect(said).toEqual({
      awardingBody: [{ kind: 'text', text: 'Universidad de Ejemplo' }],
      creditReceived: [{ kind: 'credits', points: '3', framework: 'ECTS' }],
      homepage: [{ kind: 'link', text: 'La web', href: 'https://example.org/a' }],
      temporal: [{ kind: 'period', from: '2026-10-05', until: '2026-12-04' }],
      workload: [{ kind: 'duration', duration: 'PT75H' }],
      isPartialQualification: [{ kind: 'boolean', value: false }],
      language: [
        { kind: 'concept', text: 'español', href: 'http://example.org/es' },
        { kind: 'concept', text: 'inglés' },
      ],
      location: [{ kind: 'text', text: 'Plaza Mayor, 1', detail: 'España' }],
    })
  })

  test('has the learning outcomes with their skills', () => {
    const outcome = {
      type: 'LearningOutcome',
      title: { es: 'Dar una charla' },
      identifier: { type: 'Identifier', notation: 'HAB 1' },
      dcType: concept('urn:skill', 'capacidad'),
      relatedESCOSkill: concept('http://data.europa.eu/esco/skill/1', 'hablar en público'),
      additionalNote: { type: 'Note', noteLiteral: { es: 'En directo' } },
    }
    expect(saidOf({ specifiedBy: { learningOutcome: outcome } })['learningOutcome']).toEqual([
      {
        kind: 'outcome',
        name: { text: 'Dar una charla' },
        code: 'HAB 1',
        type: 'capacidad',
        skills: [{ kind: 'concept', text: 'hablar en público', href: 'http://data.europa.eu/esco/skill/1' }],
        fields: [{ name: 'additionalNote', values: [{ kind: 'text', text: 'En directo' }] }],
      },
    ])
  })

  test('is not lost if nobody expected it', () => {
    expect(saidOf({ somethingNew: { colour: 'azul', others: [1, { size: 2 }] } })).toEqual({
      somethingNew: [
        {
          kind: 'group',
          fields: [
            { name: 'colour', values: [{ kind: 'text', text: 'azul' }] },
            {
              name: 'others',
              values: [
                { kind: 'text', text: '1' },
                { kind: 'group', fields: [{ name: 'size', values: [{ kind: 'text', text: '2' }] }] },
              ],
            },
          ],
        },
      ],
    })
  })

  test('is said once, and what is new of something is said where it is', () => {
    const organisation = {
      id: 'urn:org',
      type: 'Organisation',
      legalName: { es: 'Universidad' },
      altLabel: { es: 'U' },
    }
    const claim = achievement({
      awardedBy: { awardingBody: organisation },
      assessedBy: { ...organisation, taxIdentifier: 'Q0' },
    })
    const read = readDocument(credentialOf(claim, { issuer: { id: 'urn:org', type: 'Organisation' } }), 'es')
    expect(read.issuer).toEqual({ text: 'Universidad' })
    expect(partOf(read, 'issuer-1').fields.map(({ name }) => name)).toEqual(['altLabel', 'taxIdentifier'])
    expect(partOf(read, 'achievement-1').fields).toEqual([
      { name: 'awardingBody', values: [{ kind: 'text', text: 'Universidad' }] },
      { name: 'assessedBy', values: [{ kind: 'text', text: 'Universidad' }] },
    ])
  })
})

describe('a part', () => {
  const identified = (id: string, title: string, properties: Thing = {}): Thing => ({
    id: `urn:${id}`,
    title: { es: title },
    ...properties,
  })

  test('does not say again what is next to it', () => {
    const whole = identified('whole', 'Título', {
      hasPart: [identified('one', 'Una'), identified('two', 'Dos')],
    })
    const specifiedBy = identified('one', 'Una', { isPartOf: { id: 'urn:whole' }, altLabel: { es: '1' } })
    const awardedBy = { id: 'urn:process', awardingDate: '2026-07-01' }
    const claim = {
      title: { es: 'Título' },
      specifiedBy: whole,
      awardedBy,
      hasPart: achievement({ id: 'urn:child', title: { es: 'Una' }, specifiedBy, awardedBy }),
    }
    const { fields, parts } = partOf(readDocument(credentialOf(achievement(claim)), 'es'), 'achievement-1')
    expect(fields).toEqual([
      { name: 'awardingDate', values: [{ kind: 'date', date: '2026-07-01' }] },
      // The one that is not among what was achieved.
      { name: 'hasPart', values: [{ kind: 'text', text: 'Dos' }] },
    ])
    expect(parts).toEqual([
      expect.objectContaining({
        name: { text: 'Una' },
        short: { text: '1' },
        date: '2026-07-01',
        fields: [{ name: 'altLabel', values: [{ kind: 'text', text: '1' }] }],
      }),
    ])
  })

  test('has what the whole says of it, if it does not say it', () => {
    const scheme = { type: 'GradingScheme', title: { es: '40 %' } }
    const provenBy = {
      type: 'LearningAssessment',
      title: { es: 'Final' },
      specifiedBy: identified('final', 'Evaluación', {
        hasPart: identified('talk', 'Charla', { gradingScheme: scheme }),
      }),
      hasPart: {
        type: 'LearningAssessment',
        title: { es: 'Charla' },
        grade: { type: 'Note', noteLiteral: { es: '9' } },
      },
    }
    const read = readDocument(credentialOf(achievement({ provenBy })), 'es')
    expect(partOf(read, 'assessment-2')).toMatchObject({
      grade: { text: '9' },
      fields: [{ name: 'grade' }, { name: 'gradingScheme', values: [{ kind: 'text', text: '40 %' }] }],
    })
    expect(partOf(read, 'assessment-1').fields.map(({ name }) => name)).toEqual(['title'])
  })

  test('says once what was obtained, if it is what anybody obtains', () => {
    const credits = (point: string): Thing => ({ type: 'CreditPoint', point })
    const namesOf = (received: string): string[] =>
      Object.keys(saidOf({ creditReceived: credits(received), specifiedBy: { creditPoint: credits('3') } }))
    expect(namesOf('3')).toEqual(['creditReceived'])
    expect(namesOf('2')).toEqual(['creditReceived', 'creditPoint'])
  })
})

describe('a credential made to deceive', () => {
  test('cannot have links that are programs', () => {
    const page = (contentURL: string): Thing => ({ type: 'WebResource', contentURL })
    for (const address of [
      'javascript:alert(1)',
      ' javascript:alert(1)',
      'data:text/html,x',
      'https://',
      'file:///etc',
    ])
      expect(saidOf({ homepage: page(address) })['homepage'], address).toEqual([
        { kind: 'text', text: address },
      ])
    const [mode] = saidOf({ mode: concept('javascript:alert(1)', 'En línea') })['mode']!
    expect(mode).toEqual({ kind: 'concept', text: 'En línea' })
  })

  test('cannot have pictures of other webs, nor other files', () => {
    const attached = (content: string): Value[] =>
      saidOf({
        supplementaryDocument: { type: 'MediaObject', content, contentType: concept('urn:pdf', 'PDF') },
      })['supplementaryDocument']!
    expect(attached(PNG)).toEqual([{ kind: 'picture', source: `data:image/png;base64,${PNG}` }])
    for (const content of ['https://example.org/a.png', 'JVBERi0xLjcK', `${PNG}" onerror="alert(1)`])
      expect(attached(content), content).toEqual([{ kind: 'text', text: 'PDF' }])
  })

  test('cannot go round in circles', () => {
    const one = achievement({ id: 'urn:1', hasPart: { id: 'urn:2' }, isPartOf: { id: 'urn:2' } })
    const two = achievement({
      id: 'urn:2',
      hasPart: { id: 'urn:1' },
      related: [{ id: 'urn:1' }, { id: 'urn:2' }],
    })
    const read = readDocument(credentialOf([one, two]), 'es')
    expect(allParts(read.parts).map(({ id }) => id)).toEqual(['person-1', 'achievement-1', 'achievement-2'])
  })

  test('cannot be small and take for ever', () => {
    // Each one has the next one twice: there are more ways than atoms.
    const claims = Array.from({ length: 90 }, (_, index) =>
      achievement({
        id: `urn:${index}`,
        hasPart: [{ id: `urn:${index + 1}` }, { id: `urn:${index + 1}` }],
        related: [{ id: `urn:${index + 1}` }, { id: `urn:${index + 1}` }],
      }),
    )
    expect(allParts(readDocument(credentialOf(claims), 'es').parts)).toHaveLength(91)
  })

  test.each([
    {},
    { credentialSubject: null, issuer: 'urn:somebody', displayParameter: [] },
    { credentialSubject: ['Ana', 3, { hasClaim: ['x', null, { title: 4 }] }], displayParameter: 'x' },
    { credentialSubject: { fullName: {}, hasClaim: { type: 3, identifier: [[]], specifiedBy: 'nobody' } } },
    { displayParameter: { individualDisplay: { language: 7, displayDetail: { page: {}, image: 'x' } } } },
  ])('does not need to follow the model: %j', (credential) => {
    expect(languagesOf(credential)).toEqual([])
    expect(readDocument(credential, 'es').parts).toBeInstanceOf(Array)
  })
})

test('a note says what it is about', () => {
  const note = (subject?: Thing): Thing => ({
    type: 'Note',
    noteLiteral: { es: 'Acuerdo 3/2027' },
    ...(subject && { subject }),
  })
  const notes = (subject?: Thing) => saidOf({ additionalNote: note(subject) })['additionalNote']
  expect(notes()).toEqual([{ kind: 'text', text: 'Acuerdo 3/2027' }])
  const topic = { type: 'Concept', prefLabel: { es: 'Aprobado por', en: 'Approved by' } }
  const [said] = notes(topic)!
  expect(said).toEqual({ kind: 'text', text: 'Acuerdo 3/2027', topic: 'Aprobado por' })
  expect(briefly(said!, formatsOf('es'))).toBe('Aprobado por: Acuerdo 3/2027')
  // Without a name, it does not say anything that a person understands.
  expect(notes({ id: 'https://example.org/topics/3', type: 'Concept' })).toEqual([
    { kind: 'text', text: 'Acuerdo 3/2027' },
  ])
})

test('what is written only with its identifier has the name that it has in another place', () => {
  const [id, country] = ['https://example.org/#organisation', 'http://example.org/country/ESP']
  const fullAddress = { type: 'Note', noteLiteral: { es: 'Calle Mayor' } }
  const read = (legal: Thing): unknown => {
    const claim = achievement({
      awardedBy: {
        type: 'AwardingProcess',
        awardingBody: id,
        location: { type: 'Location', address: { type: 'Address', fullAddress, countryCode: country } },
      },
    })
    const issuer = { id, type: 'Organisation', legalName: { es: 'Otra Universidad' }, ...legal }
    return partOf(readDocument(credentialOf(claim, { issuer }), 'es'), 'achievement-1').fields
  }
  const valuesOf = (...values: object[]) => expect.objectContaining({ values })
  const body = valuesOf(expect.objectContaining({ text: 'Otra Universidad' }))
  const registered = { registration: { notation: '1', spatial: concept(country, 'España') } }
  expect(read(registered)).toEqual(expect.arrayContaining([body]))
  expect(read(registered)).toContainEqual(valuesOf({ kind: 'text', text: 'Calle Mayor', detail: 'España' }))
  // If it is not said anywhere, its code is the only thing that is known.
  expect(read({})).toContainEqual(valuesOf({ kind: 'text', text: 'Calle Mayor', detail: 'ESP' }))
})
