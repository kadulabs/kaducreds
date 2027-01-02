import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { openDesign } from '../src/design/design.ts'
import { previewDiplomas } from '../src/design/preview.ts'
import { validateCredential } from '../src/elm/validate.ts'
import { type IssuedCredential, issueCredentials } from '../src/issue/issue.ts'
import { prepareCredential } from '../src/prepare.ts'
import { readProgramme } from '../src/programme/read-programme.ts'
import { issueFromTemplate } from '../src/template/issue.ts'
import { readRecords } from '../src/template/records.ts'
import { readTemplate } from '../src/template/template.ts'
import {
  colourAt,
  diplomaOf,
  now,
  photograph,
  programme,
  records,
  said,
  university,
  write,
} from './design-support.ts'
import { standaloneText } from './programme-support.ts'
import { example, expectError } from './support.ts'

// What is made with the design of a university.

const files = (name: string): Promise<string> =>
  readFile(new URL(`../../../examples/${name}`, import.meta.url), 'utf8')

describe('All of them are looked at before using any', () => {
  const FITS = '<p>{{student}}<p>{{title}}'
  /** There is only place for short names. */
  const NARROW = `<div style="width:170px;height:22px">{{student}}</div>`
  const issue = async (html: string): Promise<IssuedCredential> => {
    const diploma = await write(html)
    const institution = { ...university, diploma }
    // One is enough: if something is wrong, there is not even that one.
    for await (const one of issueCredentials({ institution, programme, records, now })) return one
    throw new Error('There is none')
  }
  const wrongOf = async (promise: Promise<unknown>): Promise<string> =>
    (await expectError(promise, 'design-wrong')).message

  test('The ones of a programme have it, in each language', async () => {
    const { credential } = await issue(FITS)
    const { individualDisplay } = credential.displayParameter
    expect(individualDisplay).toHaveLength(2)
    for (const { displayDetail } of individualDisplay) {
      expect(displayDetail).toHaveLength(3)
      expect(displayDetail[0]!.image.contentType.id).toMatch(/PNG$/)
    }
  })

  test('With a photograph, it says that it is another type of picture', async () => {
    const html = '<body style="background-image:url(a.jpg);background-size:100% 100%">{{student}}'
    const diploma = await write(html, { 'a.jpg': await photograph() })
    const { credential } = await prepareCredential(await files('own-credential.jsonld'), {
      institution: { diploma },
    })
    const [first] = (credential as unknown as IssuedCredential['credential']).displayParameter
      .individualDisplay
    const { content, contentType } = first!.displayDetail[0]!.image
    expect([content.slice(0, 4), contentType.id]).toEqual(['/9j/', expect.stringMatching(/\/JPEG$/)])
    expect((await validateCredential(credential)).problems).toEqual([])
  })

  test('With one that is wrong there is none, and it is said whose it is', async () => {
    const names = records.map(({ student }) => `${student.givenName} ${student.familyName}`)
    const longest = names.toSorted((one, other) => other.length - one.length)[0]!
    const { id } = records[names.indexOf(longest)]!.student
    const message = await wrongOf(issue(NARROW))
    expect(message).toMatch(new RegExp(`- ${id}-COM-\\d.*: \\{\\{student}} no cabe`, 'i'))
    for (const name of names) for (const word of name.split(' ')) expect(message).not.toContain(word)
  })

  test('What happens in all of them is said once', async () => {
    const message = await wrongOf(issue('<img src="none.jpg">'))
    expect(message.match(/none\.jpg/g)).toHaveLength(1)
    expect(message).not.toContain('COM-1')
  })

  test('The ones of a template', async () => {
    const template = readTemplate(await files('attendance.jsonld'))
    const { records: rows } = await readRecords(await files('attendance.csv'), template)
    const fill = async (html: string): Promise<number> => {
      const diploma = await write(html)
      let made = 0
      for await (const { credential } of issueFromTemplate({
        records: rows,
        institution: { diploma },
        now,
      })) {
        made++
        expect(JSON.stringify(credential)).toContain('file-type/PNG')
      }
      return made
    }
    expect(await fill(FITS)).toBe(3)
    expect(await wrongOf(fill('<p>{{student}}\n{{grade}}'))).toContain('- Línea 2: «{{grade}}» está vacío')
    expect(await wrongOf(fill(NARROW))).toMatch(/- 0\d{3}[^:]*: \{\{student}} no cabe/)
  })

  test('And the one of a credential made with another program', async () => {
    const own = await files('own-credential.jsonld')
    const diploma = await write(FITS)
    const { credential, drawPdf: pdf } = await prepareCredential(own, { institution: { diploma } })
    const [first] = (credential as unknown as IssuedCredential['credential']).displayParameter
      .individualDisplay
    const picture = Buffer.from(first!.displayDetail[0]!.image.content, 'base64')
    // The usual one has its colour there.
    expect(await colourAt(picture, 0.05, 0.5)).toEqual([255, 255, 255])
    expect(await pdf!()).toBeInstanceOf(Uint8Array)
    const wrong = prepareCredential(own, { institution: { diploma: await write('{{grade}}') } })
    expect(await wrongOf(wrong)).toContain('«{{grade}}» está vacío')
  })

  test('A credential that already has its diploma keeps it', async () => {
    const given = example()
    const { credential } = await prepareCredential(given, {
      institution: { diploma: await write('{{credential.nothing}}') },
    })
    expect(credential.displayParameter).toEqual(given.displayParameter)
  })
})

test('The example is right for everything that there is in the examples', async () => {
  const diploma = fileURLToPath(new URL('../../../examples/own-design/diploma.html', import.meta.url))
  const design = await openDesign(diploma)
  for (const code of ['COM-1', 'COM-3', 'COM'])
    for (const language of ['es', 'en'] as const) {
      const { mistakes, notes } = await design.lay(diplomaOf(code, language))
      expect([...mistakes, ...notes], code).toEqual([])
    }
  for (const name of ['own-credential.jsonld', 'attendance.jsonld']) {
    const institution = { ...university, diploma }
    const { mistakes, notes } = await previewDiplomas({ credential: await files(name) }, { institution })
    expect([...mistakes, ...notes], name).toEqual([])
  }
})

describe('A preview', () => {
  const pagesOf = (pdf: Uint8Array): number =>
    Buffer.from(pdf)
      .toString('latin1')
      .match(/\/Type\s*\/Page\b/g)!.length

  test('Of a programme, with everything passed, each language and a very long name', async () => {
    const diploma = await write(
      '<div style="width:600px;font-size:30px;white-space:nowrap">{{student}}</div>{{#unit}}<p>{{grade}}{{/unit}}',
    )
    const preview = await previewDiplomas({ programme, institution: { ...university, diploma } }, { now })
    expect(preview.pages).toBe(16)
    expect(pagesOf(preview.pdf)).toBe(16)
    expect(said(preview.mistakes)).toEqual([
      expect.stringMatching(
        /^Página 2, página 4, página 6, página 8, página 10 y 3 más: \{\{student}} no cabe/,
      ),
    ])
  })

  test('Without a design it is the one of always', async () => {
    const standalone = readProgramme(standaloneText)
    const preview = await previewDiplomas({ programme: standalone, institution: university }, { now })
    expect([preview.pages, pagesOf(preview.pdf), preview.mistakes, preview.notes]).toEqual([4, 4, [], []])
  })

  test('Of a credential, although it has its diploma, and of a template', async () => {
    const template = await files('attendance.jsonld')
    const html = '<p>{{student}} {{date}} {{#work}}{{work}}{{/work}}\n<p>{{grade}}'
    for (const credential of [example(), template]) {
      const institution = { diploma: await write(html) }
      const { pages, pdf, mistakes } = await previewDiplomas({ credential }, { institution, now })
      expect(pages).toBe(pagesOf(pdf))
      expect(pages % 2).toBe(0)
      for (const mistake of said(mistakes)) expect(mistake).toMatch(/^Línea 2: «\{\{grade}}» está vacío/)
    }
  })

  test('In the holes of a template, something that can be read', async () => {
    // There is place for `1 hora`, and not for `PThorasH`.
    const diploma = await write('<div style="width:60px;white-space:nowrap">{{work}}</div><p>{{date}}')
    const source = { credential: await files('attendance.jsonld') }
    const { mistakes } = await previewDiplomas(source, { institution: { diploma }, now })
    expect(mistakes).toEqual([])
  })
})
