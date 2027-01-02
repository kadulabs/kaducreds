import { join } from 'node:path'
import { inflateSync } from 'node:zlib'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { describe, expect, onTestFinished, test, vi } from 'vitest'
import { openCover } from '../src/cover/cover.ts'
import { contentOfAny } from '../src/diploma/content-of-any.ts'
import { drawPages, drawPdf } from '../src/diploma/render.ts'
import type { Institution } from '../src/institution.ts'
import {
  colourAt,
  diplomaOf,
  isPng,
  lay,
  microcredential,
  photograph,
  said,
  textOf,
  write,
  wrongIn,
} from './cover-support.ts'
import { example, expectError } from './support.ts'

// The cover of a credential, as a university has designed it.

describe('What is asked by its name', () => {
  const ALL =
    '<p>{{student}}<p>{{title}}<p>{{kind}}<p>{{institution}}<p>{{certifies}}<p>{{hasPassed}}<p>{{language}}<p>{{color}}'

  test('What every diploma has, in each language', async () => {
    expect(textOf(await lay(ALL))).toBe(
      'Inés Muestra Ejemplo Comunicar la ciencia en público Microcredencial universitaria Universidad de Ejemplo certifica que ha superado es #14532d',
    )
    expect(textOf(await lay(ALL, diplomaOf('COM-1', 'en')))).toBe(
      'Inés Muestra Ejemplo Communicating Science in Public University micro-credential Example University certifies that has passed en #14532d',
    )
  })

  test('Each of its data, and what it proves', async () => {
    const page = await lay('<p>{{credits}}<p>{{work}}<p>{{grade}}<p>{{level}}<p>{{date}}<p>{{notice}}')
    expect(textOf(page)).toContain(
      '3 ECTS 75 horas 9,3 / 10 Nivel 6 4 de diciembre de 2025 Esta copia no demuestra nada',
    )
    expect(page.mistakes).toEqual([])
  })

  test('What somebody does not have is not said, nor what is around it', async () => {
    const html =
      '<p>{{title}}{{#grade}}. Nota: {{grade}}{{/grade}}{{^grade}}. Sin nota{{/grade}}{{#until}}. Hasta {{until}}{{/until}}'
    expect(textOf(await lay(html))).toBe('Comunicar la ciencia en público. Nota: 9,3 / 10')
    expect(textOf(await lay(html, diplomaOf('COM')))).toBe('Comunicación de la ciencia. Sin nota')
  })

  test('All the data that there is, with its name', async () => {
    const html = '{{#facts}}<p>{{label}}: {{value}}, {{language}}</p>{{/facts}}'
    expect(textOf(await lay(html, diplomaOf('COM', 'en')))).toBe(
      'Credits: 12 ECTS, en Workload: 300 hours, en European level: Level 6, en Date: 1 July 2026, en',
    )
  })

  test('For some languages and for some diplomas', async () => {
    const html =
      '<p>{{#es}}hola{{/es}}{{#en}}hello{{/en}}{{^fr}}, no{{/fr}}{{#programme}} título{{/programme}}{{#unit}} parte{{/unit}}'
    expect(textOf(await lay(html))).toBe('hola, no parte')
    expect(textOf(await lay(html, diplomaOf('COM', 'en')))).toBe('hello, no título')
  })

  test('The rest, by its place in the credential', async () => {
    const html = `<p>{{credential.credentialSubject.identifier}}
      <p>{{credential.issuer.legalName}}
      <p>{{credential.credentialSubject.hasClaim.awardedBy.awardingDate}}
      <p>{{credential.credentialSubject.hasClaim.specifiedBy.learningOutcome.1.title}}
      <p>{{#credential.credentialSubject.nationality}}de {{credential.credentialSubject.nationality}}{{/credential.credentialSubject.nationality}}`
    expect(textOf(await lay(html))).toMatch(
      /^0002 Universidad de Ejemplo 4 de diciembre de 2025 Preparar y dar una charla de diez minutos .+previos\.?$/,
    )
  })

  test('And of a credential made with another program', async () => {
    const content = contentOfAny(example(), { language: 'es', own: 'es' })
    expect(textOf(await lay('<p>{{student}}<p>{{title}}', content))).toBe(
      `${content.student} ${content.title}`,
    )
  })

  test('What a text says does not change the cover', async () => {
    const title = 'Programar en <canvas> & «{{student}}» <script>alert(1)</script>'
    const page = await lay('<p title="{{title}}">{{title}}', { ...microcredential, title })
    expect(textOf(page)).toBe(title)
    expect(page.mistakes).toEqual([])
  })

  test('A comment is for people', async () => {
    const page = await lay(
      '<style>/* {{whatever}} @import\n */ p { color: {{color}} }</style><!-- <script> {{whatever}}\n {{#grade}} --><p>{{student}}',
    )
    expect(textOf(page)).toBe('Inés Muestra Ejemplo')
  })
})

describe('What is wrong in the file, with its line', () => {
  test.for([
    [
      'a name that does not exist',
      '<p>\n{{studnet}}',
      /^Línea 2: «\{\{studnet}}» no existe\. ¿Querías decir «\{\{student}}»\?$/,
    ],
    [
      'one that is not like any',
      '{{#firma_rector}}x{{/firma_rector}}',
      /^Línea 1: .*Los datos son «student», «title»/,
    ],
    ['a name of a list out of it', '{{label}}', /^Línea 1: «\{\{label}}» no existe/],
    ['what can only be asked for', '<p>\n\n{{programme}}', /^Línea 3: «\{\{programme}}» no existe/],
    ['without closing the braces', '<p>\n{{student}', /^Línea 2: Unas llaves no están bien/i],
    ['with nothing in them', '{{ }}', /^Línea 1: Unas llaves no están bien/i],
    [
      'a part that is not closed',
      '\n{{#grade}}a',
      /^Línea 2: «\{\{#grade}}» no se cierra\. Falta «\{\{\/grade}}»/,
    ],
    ['a part that is not open', '{{/grade}}', /^Línea 1: «\{\{\/grade}}» no cierra nada\.$/],
    [
      'in another order',
      '{{#grade}}{{#date}}{{/grade}}{{/date}}{{/grade}}',
      /^Línea 1: .*hay que cerrar antes «\{\{\/date}}»/,
    ],
    ['a program', '<p>a\n<SCRIPT src="a.js"></SCRIPT>', /^Línea 2: Hay un programa/i],
    [
      'a stylesheet of another web',
      '<link rel="stylesheet" href="https://fonts.example.org/a.css">',
      /^Línea 1: «<link>» no se lee\. .*«@font-face»/,
    ],
    ['a stylesheet inside another one', '<style>\n@import "a.css";</style>', /^Línea 2: «@import» no se lee/],
    ['another page', '<iframe src="a.html"></iframe>', /^Línea 1: «<iframe>» no se lee\. Quítalo\.$/],
    [
      'another size of page',
      '<style>\n@page { margin: 0; size: A3 }</style>',
      /^Línea 2: El tamaño «A3» no se admite/i,
    ],
  ] as const)('%s', async ([, html, message]) => {
    const [first, ...others] = await wrongIn(html)
    expect(first).toMatch(message)
    expect(others).toEqual([])
  })

  test('All of it at once, in order', async () => {
    const all = await wrongIn('{{a1}}\n<script></script><!-- a\n\nb -->\n{{#grade}}\n{{b2}}')
    expect(all.map((one) => one.slice(0, 7))).toEqual(['Línea 1', 'Línea 2', 'Línea 5', 'Línea 6'])
  })

  test('There is no file', async () => {
    const error = await expectError(openCover(join(import.meta.dirname, 'none.html')), 'cover-not-readable')
    expect(error.message).toContain('none.html')
  })
})

describe('What would spoil a diploma', () => {
  const box = (style: string, text = '{{student}}') =>
    `<body style="margin:0"><div style="position:absolute;${style}">${text}</div>`

  test.for([
    ['wider than its place', box('left:0;width:150px;font-size:30px;white-space:nowrap')],
    ['higher than its place', box('left:0;width:150px;height:40px;font-size:30px')],
    ['out of the page, at the right', box('left:1000px;white-space:nowrap')],
    ['out of the page, at the left', box('left:-40px;white-space:nowrap')],
    ['out of the page, above', box('left:50px;top:-15px')],
    ['out of the page, below', box('left:50px;top:785px')],
  ])('A text %s', async ([, html]) => {
    const [first] = said((await lay(html!)).mistakes)
    expect(first).toMatch(/^\{\{student}} no cabe en su sitio/)
  })

  test.for([
    ['as large as its place', box('left:0;width:400px;height:40px;font-size:30px')],
    [
      'that shrinks until it fits',
      box('left:0;width:150px;font-size:30px;white-space:nowrap;text-fit:shrink'),
    ],
    ['that is turned', box('left:200px;top:300px;transform:rotate(-90deg)')],
    ['close to the edge', box('left:0;top:0')],
    ['with its lines very close', box('left:20px;top:20px;width:200px;font-size:40px;line-height:0.9')],
  ])('But not one %s', async ([, html]) => {
    expect(said((await lay(html!)).mistakes)).toEqual([])
  })

  test('Two texts that cover each other', async () => {
    const two = (top: number) =>
      `${box('left:20px;top:20px;font-size:30px')}<div style="position:absolute;left:60px;top:${top}px">Hola</div>`
    expect(said((await lay(two(30))).mistakes)).toEqual([
      expect.stringMatching(/^\{\{student}} y «Hola» se tapan/),
    ])
    expect((await lay(two(80))).mistakes).toEqual([])
  })

  test('What is pushed out of the page is not what has to be changed', async () => {
    const html = (height: number) =>
      `<div style="height:${height}px">{{student}}</div><p>{{title}}<p>{{kind}}<p>{{date}}`
    expect(said((await lay(html(785))).mistakes)).toEqual([
      expect.stringMatching(/^No cabe todo en la página: \{\{title}} y lo que va detrás/),
    ])
    expect((await lay(html(600))).mistakes).toEqual([])
  })

  test('A part of a long text is said with its name, and not with the one of what it cites', async () => {
    const html = `<p>{{language}} {{institution}}{{#facts}}<i>{{value}}</i>{{/facts}}${box('left:0;width:400px;height:20px', '{{notice}}')}`
    expect(said((await lay(html)).mistakes)).toEqual([expect.stringMatching(/^\{\{notice}} no cabe/)])
  })

  test('Each text with its name, and the ones of the cover, as they are', async () => {
    const narrow = (text: string) => `<div style="width:10px;white-space:nowrap">${text}</div>`
    const facts = await lay(`{{#facts}}${narrow('{{value}}')}{{/facts}}`, diplomaOf('COM'))
    expect(said(facts.mistakes).map((one) => one.split(' ')[0])).toEqual([
      '{{credits}}',
      '{{work}}',
      '{{level}}',
      '{{date}}',
    ])
    // `es` is the language, and it is also in this text.
    const own = await lay(`<html lang="{{language}}">${narrow('Este texto es fijo')}`)
    expect(said(own.mistakes)).toEqual([expect.stringMatching(/^«Este texto es fijo» no cabe/)])
  })

  test('In the order of the lines, whatever it is', async () => {
    const { mistakes } = await lay('<img src="none.png">\n<p>{{grade}}', diplomaOf('COM'))
    expect(mistakes.map(({ line, code }) => [line, code])).toEqual([
      [1, 'cover-file-wrong'],
      [2, 'cover-value-empty'],
    ])
  })

  test('The lines of a text, over each other', async () => {
    const { mistakes } = await lay(box('left:20px;top:20px;width:200px;font-size:40px;line-height:0.3'))
    expect(said(mistakes)).toContainEqual(expect.stringMatching(/^\{\{student}} y \{\{student}} se tapan/))
  })

  test('What is drawn is not a text', async () => {
    const svg =
      '<svg style="position:absolute;left:0;top:0" width="400" height="100"><text x="0" y="40">I</text></svg>'
    expect((await lay(`${box('left:0;top:0')}${svg}`)).mistakes).toEqual([])
  })

  test('The name of nobody is said, however it is written', async () => {
    const styles = [
      'text-transform:uppercase',
      'overflow:hidden;text-overflow:ellipsis',
      'letter-spacing:2px',
      '',
    ]
    for (const style of styles) {
      const html = `${box(`left:1020px;width:150px;white-space:nowrap;${style}`)}<p style="position:absolute;left:1020px;top:0">Sr. {{student}}`
      const all = said((await lay(html)).mistakes).join()
      expect(all, style).not.toBe('')
      expect(all, style).not.toMatch(/In[eé]s|Muestra|Ejemplo/i)
    }
    // Written in a way that nobody knows whose it is.
    const html = box('left:1100px;white-space:nowrap;text-transform:uppercase')
    const { mistakes } = await lay(html, { ...microcredential, student: 'Jörg Weiß' })
    expect(said(mistakes)).toEqual([expect.stringMatching(/^Un texto no cabe/)])
  })

  test('A letter that no font has', async () => {
    const { mistakes } = await lay('<p>{{student}}', { ...microcredential, student: 'Mei 梅' })
    expect(said(mistakes)).toEqual([expect.stringContaining('Ninguna letra de la portada tiene «梅»')])
  })

  test('A text that is empty, when nothing says that it can be', async () => {
    const { mistakes } = await lay('<p>{{title}}\n<p>{{grade}}', diplomaOf('COM'))
    expect(said(mistakes)).toEqual([
      expect.stringMatching(/^Línea 2: «\{\{grade}}» está vacío\. .*«\{\{#grade}}»/),
    ])
  })

  test('What has no effect is said, and it is not a mistake', async () => {
    const { mistakes, notes } = await lay(
      '<style>\np { colr: red;\nborder-width :  very   big }\n</style><p style="font-family: Garamond">{{student}}',
    )
    expect(mistakes).toEqual([])
    expect(said(notes)).toEqual([
      expect.stringMatching(/^Línea 2: «colr» no tiene efecto/),
      expect.stringMatching(/^Línea 3: «border-width: .+» no tiene efecto/),
      expect.stringMatching(/^Línea 4: La letra «Garamond» no está/i),
    ])
  })
})

describe('Only the files of its directory', () => {
  test('Its pictures and its letters', async () => {
    const red = createCanvas(4, 4)
    red.getContext('2d').fillStyle = '#ff0000'
    red.getContext('2d').fillRect(0, 0, 4, 4)
    const page = await lay(
      '<body style="margin:0;background-image:url(\'mi%20fondo.png\');background-size:100% 100%">',
      microcredential,
      { 'mi fondo.png': red.toBuffer('image/png') },
    )
    expect(page.mistakes).toEqual([])
    expect(await colourAt(await page.draw(), 0.9, 0.9)).toEqual([255, 0, 0])
  })

  test('The logo and the colour of the configuration', async () => {
    const image = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="#0000ff"/></svg>',
    )
    const html =
      '<body style="margin:0;background:{{color}}">{{#logo}}<img src="{{logo}}" style="display:block;width:561px;height:397px">{{/logo}}'
    const picture = await (
      await lay(html, diplomaOf('COM-1', 'es', { logo: { image, forDark: false } }))
    ).draw()
    expect(await colourAt(picture, 0.25, 0.25)).toEqual([0, 0, 255])
    expect(await colourAt(picture, 0.75, 0.75)).toEqual([0x14, 0x53, 0x2d])
    expect(await colourAt(await (await lay(html)).draw(), 0.25, 0.25)).toEqual([0x14, 0x53, 0x2d])
  })

  test('The second colour, or the same one if there is no other', async () => {
    const html = '<p>{{color}} {{secondaryColor}}'
    const both = diplomaOf('COM-1', 'es', { secondaryColor: '#c8a24a' })
    expect(textOf(await lay(html, both))).toBe('#14532d #c8a24a')
    expect(textOf(await lay(html))).toBe('#14532d #14532d')
  })

  test('Whether the logo needs a dark background, that only is so if there is one', async () => {
    const html = '<p>{{kind}}{{#logoForDark}} dark{{/logoForDark}}{{^logoForDark}} light{{/logoForDark}}'
    const image = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>')
    const saidOf = async (institution: Partial<Institution>) =>
      textOf(await lay(html, diplomaOf('COM-1', 'es', institution)))
        .split(' ')
        .at(-1)
    expect(await saidOf({ logo: { image, forDark: true } })).toBe('dark')
    expect(await saidOf({ logo: { image, forDark: false } })).toBe('light')
    expect(await saidOf({})).toBe('light')
  })

  test('Nothing is asked to the network, and nothing is read from other places', async () => {
    const network = vi.spyOn(globalThis, 'fetch')
    onTestFinished(() => network.mockRestore())
    const urls = [
      ['https://example.org/a.png', 'está en otra web, y no se descarga nada'],
      ['//example.org/b.png', 'está en otra web'],
      ['../../secret.png', 'está fuera de la carpeta'],
      ['/etc/hostname', 'está fuera de la carpeta'],
      ['file:///etc/hostname', 'está fuera de la carpeta'],
      ['none.png', 'no está en la carpeta'],
      ['text.png', 'no se puede leer'],
    ] as const
    const html = urls.map(([url]) => `<img src="${url}" style="width:10px;height:10px">`).join('\n')
    const { mistakes } = await lay(html, microcredential, { 'text.png': 'This is not a picture' })
    const all = said(mistakes)
    for (const [index, [url, why]] of urls.entries())
      expect(all.find((one) => one.includes(`«${url}»`))).toMatch(new RegExp(`^Línea ${index + 1}: .*${why}`))
    expect(all).toHaveLength(urls.length)
    expect(network).not.toHaveBeenCalled()
  })

  test('A logo that is broken is called by its name', async () => {
    const logo = { image: Buffer.from('This is not a picture'), forDark: false }
    const { mistakes } = await lay('<p>a\n<img src="{{logo}}">', diplomaOf('COM-1', 'es', { logo }))
    expect(said(mistakes)).toEqual([expect.stringMatching(/^Línea 2: «\{\{logo}}» no se puede leer/)])
  })

  test('Nor a font', async () => {
    const network = vi.spyOn(globalThis, 'fetch')
    onTestFinished(() => network.mockRestore())
    const { mistakes } = await lay(
      '<style>@font-face { font-family: A; src: url(https://example.org/a.woff2) }</style><p style="font-family: A">a',
    )
    expect(said(mistakes)).toEqual([expect.stringContaining('está en otra web')])
    expect(network).not.toHaveBeenCalled()
  })
})

describe('The picture and the paper', () => {
  test('Landscape if nothing is said, or portrait', async () => {
    const sizeOf = async (html: string): Promise<number[]> => {
      const page = await lay(html)
      const { width, height } = await loadImage(await page.draw())
      expect([page.width, page.height]).toEqual([width, height])
      return [width, height]
    }
    expect(await sizeOf('<p>a')).toEqual([1754, 1240])
    expect(await sizeOf('<style>@page { size: A4 landscape }</style>')).toEqual([1754, 1240])
    expect(await sizeOf('<style>@page { size: A4; margin: 0 }</style>')).toEqual([1240, 1754])
    expect(await sizeOf('<style>@page { size: a4 portrait }</style>')).toEqual([1240, 1754])
  })

  test('A measure in millimetres is the one of the paper', async () => {
    const page = await lay(
      '<body style="margin:0"><div style="width:148.5mm;height:105mm;background:#000"></div>',
    )
    const picture = await page.draw()
    expect(await colourAt(picture, 0.49, 0.49)).toEqual([0, 0, 0])
    // Where nothing is painted, the paper is white.
    expect(await colourAt(picture, 0.51, 0.49)).toEqual([255, 255, 255])
    expect(await colourAt(picture, 0.49, 0.51)).toEqual([255, 255, 255])
  })

  test('With a photograph it keeps its colours, and it does not take too much', async () => {
    const page = await lay(
      '<body style="margin:0;background-image:url(a.jpg);background-size:100% 100%">',
      microcredential,
      { 'a.jpg': await photograph() },
    )
    const [picture, plain] = [await page.draw(), await (await lay('<p>{{student}}')).draw()]
    expect([isPng(picture), isPng(plain)]).toEqual([false, true])
    expect(picture.length).toBeLessThan(700_000)
    const [red, green, blue] = await colourAt(picture, 0.3, 0.3)
    expect(Math.abs(red! - 0xff) + Math.abs(green! - 0x88) + Math.abs(blue!)).toBeLessThan(20)
  })

  test('The rest of the pages are the ones of always', async () => {
    const cover = await openCover(await write('<body style="background:#ffcc00">'))
    const [own, usual] = [await drawPages(microcredential, cover), await drawPages(microcredential)]
    expect(own).toHaveLength(usual.length)
    expect(await colourAt(own[0]!, 0.5, 0.5)).toEqual([0xff, 0xcc, 0])
    expect(own.slice(1)).toEqual(usual.slice(1))
  })

  test('Behind a portrait one, the rest of the pages are portrait too', async () => {
    const cover = await openCover(await write('<style>@page { size: A4 portrait }</style><p>{{student}}'))
    const pages = await drawPages(microcredential, cover)
    expect(pages.length).toBeGreaterThan(1)
    for (const page of pages) {
      const { width, height } = await loadImage(page)
      expect([width, height]).toEqual([1240, 1754])
    }
    // They are drawn for that paper, and not stretched: there is paper until the edge, and the band is as high as in the others.
    expect(await colourAt(pages[1]!, 0.99, 10 / 1754)).toEqual([0x14, 0x53, 0x2d])
    expect(await colourAt(pages[1]!, 0.99, 30 / 1754)).toEqual([255, 255, 255])
  })

  test('A PDF with its letters under the picture, in each size of page', async () => {
    const pdfOf = async (html: string, files?: Record<string, Uint8Array>): Promise<string> => {
      const cover = await openCover(await write(html, files))
      return Buffer.from(await drawPdf([microcredential, diplomaOf('COM-1', 'en')], { cover })).toString(
        'latin1',
      )
    }
    const portrait = await pdfOf('<style>@page { size: A4 portrait }</style><p>{{student}}')
    expect(portrait.match(/\/Type\s*\/Page\b/g)).toHaveLength(4)
    expect(portrait.match(/\/MediaBox\s*\[0 0 595 842\]/g)).toHaveLength(4)
    const withPhoto = await pdfOf(
      '<body style="background-image:url(a.jpg);background-size:100% 100%">{{student}}',
      { 'a.jpg': await photograph() },
    )
    expect(withPhoto).toContain('/DCTDecode')
    expect(withPhoto.length).toBeLessThan(2_000_000)
    // A picture has no letters: these ones are the ones that can be selected.
    const cover = await openCover(await write('<p>{{student}}'))
    const first = Buffer.from(await drawPdf([microcredential], { cover, detailsOf: [] })).toString('latin1')
    expect(first).toContain('PublicSans-Regular')
    expect(first).toContain('/ToUnicode')
  })

  test('What is copied from the PDF has all its letters', async () => {
    const cover = await openCover(await write('<p>{{title}}'))
    const content = { ...microcredential, title: 'Oficina científica' }
    const pdf = Buffer.from(await drawPdf([content], { cover, detailsOf: [] }))
    // Which letters each sign is, in tables that are compressed.
    const tables = [...pdf.toString('latin1').matchAll(/stream\r?\n(.*?)\r?\nendstream/gs)]
      .map(({ 1: stream = '' }) => inflateSync(Buffer.from(stream, 'latin1')).toString('latin1'))
      .filter((text) => text.includes('beginbfchar'))
    expect(tables.length).toBeGreaterThan(0)
    // The sign `ﬁ`.
    expect(tables.join()).not.toMatch(/<FB01>/i)
  })
})
