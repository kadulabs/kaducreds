import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import type { Credential } from '../src/elm/credential.ts'
import { contextUrls, validateCredential } from '../src/elm/validate.ts'
import { KaducredsError } from '../src/errors.ts'
import { describeMistake } from '../src/messages.ts'
import { prepareCredential } from '../src/prepare.ts'
import { openStatusRegister } from '../src/status/register.ts'
import { type FilledCredential, type TemplateIssueOptions, issueFromTemplate } from '../src/template/issue.ts'
import { readRecords } from '../src/template/records.ts'
import { DATES, readTemplate } from '../src/template/template.ts'
import { example, expectError, startAuthority } from './support.ts'

// A credential with holes, a table, and what comes out of them.

const read = (name: string) => readFile(new URL(`../../../${name}`, import.meta.url), 'utf8')
const [templateText, tableText] = await Promise.all([
  read('examples/attendance.jsonld'),
  read('examples/attendance.csv'),
])

interface Claim extends Record<string, unknown> {
  awardedBy: Record<string, unknown>
}
type Filled = Credential & {
  credentialSubject: Record<string, unknown> & { hasClaim: Claim }
}
/** The example, with some changes. */
function templateWith(change: (template: Filled) => void): string {
  const template = JSON.parse(templateText) as Filled
  change(template)
  return JSON.stringify(template, null, 2)
}
const claimOf = (credential: Credential): Claim => (credential as Filled).credentialSubject.hasClaim
const personOf = (credential: Credential) => (credential as Filled).credentialSubject

const recordsFrom = async (template: string, table: string) =>
  (await readRecords(table, readTemplate(template))).records
async function issued(options: TemplateIssueOptions): Promise<FilledCredential[]> {
  const all: FilledCredential[] = []
  for await (const one of issueFromTemplate(options)) all.push(one)
  return all
}
async function mistakesIn(work: () => unknown): Promise<string[]> {
  try {
    await work()
  } catch (error) {
    if (error instanceof KaducredsError && 'mistakes' in (error.details as object))
      return (error as KaducredsError<'table-wrong'>).details.mistakes.map(describeMistake)
    throw error
  }
  return []
}

describe('the example', async () => {
  const template = readTemplate(templateText)
  const { records, unused } = await readRecords(tableText, template)

  test('the template says which columns it needs', () => {
    expect(template.columns.map(({ name, optional }) => (optional ? `${name}?` : name))).toEqual([
      'id',
      'nombre',
      'apellidos',
      'correo?',
      'fecha',
      'horas',
      'póster?',
    ])
    expect(template.columns.filter(({ isDay }) => isDay).map(({ name }) => name)).toEqual(['fecha'])
  })

  test('each row is a credential with its data', () => {
    expect([records.map(({ id }) => id), unused]).toEqual([['0201', '0202', '0203'], []])
    const { credential } = records[0]!
    expect(personOf(credential)).toMatchObject({
      fullName: { es: 'Marcos Ejemplo Ejemplo' },
      contactPoint: { emailAddress: { id: 'mailto:marcos@example.org' } },
    })
    expect(claimOf(credential)).toMatchObject({
      workload: 'PT8H',
      // The day starts where the university is.
      awardedBy: { awardingDate: '2026-11-20T00:00:00+01:00' },
      additionalNote: [{}, { noteLiteral: { es: 'Las abejas de la ciudad' } }],
    })
    expect(JSON.stringify(records)).not.toContain('{{')
  })

  test('what somebody does not have disappears, with what was there only to say it', () => {
    const { credential } = records[2]!
    expect(personOf(credential)).not.toHaveProperty('contactPoint')
    expect(claimOf(credential)['additionalNote']).toHaveLength(1)
  })

  test('they are finished, sealed and verified', async () => {
    const authority = await startAuthority()
    const all = await issued({ records })
    expect(new Set(all.map(({ credential }) => credential['id'])).size).toBe(3)
    for (const { credential, pdf } of all) {
      expect((await validateCredential(credential)).problems).toEqual([])
      expect(Buffer.from(pdf).toString('latin1')).toMatch(/^%PDF/)
    }
    const sealed = await authority.sign({}, all[1]!.credential)
    expect((await authority.verify(sealed)).result).toBe('verified')
  })
})

describe('the holes', () => {
  const firstWith = async (change: (template: Filled) => void, table = tableText) =>
    (await recordsFrom(templateWith(change), table))[1]!.credential

  test('in the middle of a text, an empty one does not leave a space', async () => {
    const filled = await firstWith((template) => {
      claimOf(template)['description'] = { es: 'Con {{ póster? }} en {{horas}} horas' }
      claimOf(template)['title'] = { es: 'Taller', en: '{{póster?}}' }
    })
    expect(claimOf(filled)['description']).toEqual({ es: 'Con en 8 horas' })
    expect(claimOf(filled)['title']).toEqual({ es: 'Taller' })
  })

  test('what is in a cell is a text, and never a part of the file nor another hole', async () => {
    const table = tableText.replace('Inés;', () => '"Inés "", { {{horas}} $& \\n";')
    const [, record] = await recordsFrom(templateText, table)
    expect(personOf(record!.credential)['givenName']).toEqual({ es: 'Inés ", { {{horas}} $& \\n' })
  })

  test('the credits can be written with a comma', async () => {
    const { creditReceived } = claimOf(example()) as { creditReceived?: object }
    const table = tableText.replace('póster', 'póster;créditos').replaceAll(/^(\d.*)$/gm, '$1;1,5')
    const filled = await firstWith((template) => {
      Object.assign(claimOf(template), {
        type: 'LearningAchievement',
        workload: undefined,
        creditReceived: { ...creditReceived, point: '{{créditos}}' },
        description: { es: 'De {{horas}} horas' },
      })
    }, table)
    expect(claimOf(filled)).toMatchObject({ creditReceived: { point: '1.5' } })
  })

  test('a day is one in all the properties that are an instant', async () => {
    const contexts = await Promise.all(
      ['edc-ap-context', 'vc-v1'].map((name) => read(`packages/kaducreds/resources/${name}.jsonld`)),
    )
    const found = new Set<string>()
    JSON.parse(`[${contexts.join()}]`, (name: string, value: unknown) => {
      if ((value as { '@type'?: string } | null)?.['@type']?.endsWith('dateTime')) found.add(name)
      return value
    })
    // `created` and `expires` are of a proof, and `expiryDate` and the others are of the European one.
    expect([...found].filter((name) => !['created', 'expires'].includes(name)).toSorted()).toEqual(
      DATES.toSorted(),
    )
  })
})

describe('a template made from a credential that is already issued', () => {
  const made = (change: (template: Filled) => void = () => {}) =>
    templateWith((template) => {
      Object.assign(template, {
        '@context': contextUrls,
        id: 'urn:credential:one',
        issued: '2020-01-01T00:00:00Z',
        issuanceDate: '2020-01-01T00:00:00Z',
        credentialStatus: { id: 'https://example.org/list#7', statusListIndex: '7' },
        displayParameter: example().displayParameter,
      })
      personOf(template)['id'] = 'urn:person:1'
      const { type: _, ...claim } = claimOf(template)
      const achievement = { ...claim, id: 'urn:claim:2', type: 'LearningAchievement', workload: undefined }
      Object.assign(personOf(template), {
        hasClaim: [
          { ...claimOf(template), id: 'urn:claim:1', influences: 'urn:claim:2' },
          { ...achievement, influencedBy: { id: 'urn:claim:1' } },
        ],
      })
      change(template)
    })

  test('nothing of that one is left', async () => {
    const [record] = await recordsFrom(made(), tableText)
    for (const name of ['id', 'issued', 'issuanceDate', 'credentialStatus'])
      expect(record!.credential).not.toHaveProperty(name)
    expect(record!.credential.displayParameter).not.toHaveProperty('individualDisplay')
    expect(record!.credential.displayParameter).toHaveProperty('title')
  })

  test('what is different in each one has another identifier, the same in all the file', async () => {
    const records = await recordsFrom(made(), tableText)
    const ids = records.flatMap(({ credential }) => {
      const { id, hasClaim } = personOf(credential)
      const [activity, achievement] = hasClaim as unknown as [Claim, Claim]
      expect(activity['influences']).toBe(achievement['id'])
      expect(achievement['influencedBy']).toEqual({ id: activity['id'] })
      return [id, activity['id'], achievement['id']]
    })
    expect(new Set(ids).size).toBe(9)
    for (const id of ids) expect(id).toMatch(/^urn:(person|claim):[\da-f-]{36}$/)
  })

  test('its own identifier can have a hole, with the one of the row', async () => {
    const withId = (id: string) => made((template) => (template['id'] = id))
    const [record] = await recordsFrom(withId('urn:credential:taller:{{id}}'), tableText)
    expect(record!.credential['id']).toBe('urn:credential:taller:0201')
    expect(await mistakesIn(() => readTemplate(withId('urn:credential:{{fecha}}')))).toEqual([
      expect.stringContaining('tiene que llevar {{id}}'),
    ])
  })
})

describe('what is wrong', () => {
  test.for<[string, (template: Filled) => void, string]>([
    [
      'the name of a person in all of them',
      (one) => (personOf(one)['familyName'] = { es: 'Muestra' }),
      'Línea 40, credentialSubject.familyName: «familyName» sería el mismo para todos',
    ],
    ['half a hole', (one) => (claimOf(one)['workload'] = 'PT{horas}}H'), 'tiene un hueco mal escrito'],
    ['without a name', (one) => (claimOf(one)['workload'] = 'PT{{ }}H'), 'tiene un hueco mal escrito'],
  ])('in the template: %s', async ([, change, said]) => {
    expect(await mistakesIn(() => readTemplate(templateWith(change)))).toEqual([
      expect.stringContaining(said),
    ])
  })

  test('a credential without holes, and one that is sealed', async () => {
    const plain = templateText.replaceAll(/\{\{[^}]*\}\}/g, 'x')
    expect(await mistakesIn(() => readTemplate(plain))).toContain(
      'No tiene ningún hueco. Se escriben {{nombre}}, con el nombre de la columna.',
    )
    const { sign } = await startAuthority()
    const sealed = JSON.stringify(await sign())
    await expectError((async () => readTemplate(sealed))(), 'already-sealed')
    expect(
      (await mistakesIn(() => readTemplate(templateText.replace('"issuer": {', '"issuer" {'))))[0],
    ).toContain('no es JSON correcto')
  })

  test.for<[string, (table: string) => string, string[]]>([
    [
      'a column that is not there',
      (table) => table.replace('apellidos', 'apellido'),
      ['Línea 2: falta la columna «apellidos». ¿Es la que se llama «apellido»?'],
    ],
    [
      'what is missing, what is not a date and who is twice, all at the same time',
      (table) => table.replace('Inés', '').replace('2026-11-20;4', '20/11/2026;4').replace('0203', '0201'),
      [
        'Línea 4: falta «nombre». Si no todos lo tienen, escribe {{nombre?}} en el modelo.',
        'Línea 5: el «id» ya está en la línea 3, y da nombre a los ficheros.',
        'Línea 5: «20/11/2026» no es una fecha. Se escribe con el año delante, como 2026-01-20.',
      ],
    ],
    [
      'what cannot be the name of a file',
      (table) => table.replace('0202', '../0202'),
      [expect.stringContaining('Línea 4: «id» da nombre a los ficheros')],
    ],
    [
      'what the model does not admit, only in its row',
      (table) => table.replace(';4;', ';cuatro;'),
      [
        expect.stringMatching(
          /^Línea 5: la credencial no cumple el modelo europeo\. workload: tiene que ser una duración/,
        ),
      ],
    ],
    [
      'and once if it is in all of them',
      (table) => table.replaceAll(/;[48];/g, ';1,5;'),
      [expect.stringMatching(/^En todas las filas, la credencial no cumple el modelo europeo\. workload/)],
    ],
  ])('in the table: %s', async ([, change, said]) => {
    const mistakes = await mistakesIn(() => recordsFrom(templateText, change(tableText)))
    expect(mistakes).toEqual(said)
    // The line is enough to find who it is.
    expect(mistakes.join()).not.toMatch(/Marcos|Inés|Noa/)
  })

  test('a template is never taken for a credential', async () => {
    await expectError(prepareCredential(templateText), 'credential-with-holes')
  })
})

test('a column that the template does not use is only said', async () => {
  const table = tableText.replace('póster', 'póster;grupo').replaceAll(/^(\d.*)$/gm, '$1;A')
  expect((await readRecords(table, readTemplate(templateText))).unused).toEqual(['grupo'])
})

test('each one has its own place in the list of the ones that are revoked', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'kaducreds-template-'))
  afterAll(() => rm(directory, { recursive: true }))
  const status = await openStatusRegister(
    join(directory, 'register.jsonl'),
    'https://example.org/list.jsonld',
  )
  const records = await recordsFrom(templateText, tableText)
  const places = (await issued({ records, status })).map(
    ({ credential }) => (credential.credentialStatus as { statusListIndex: string }).statusListIndex,
  )
  expect([new Set(places).size, status.assigned]).toEqual([3, 3])
})
