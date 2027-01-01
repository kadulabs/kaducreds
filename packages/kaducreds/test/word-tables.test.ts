import { describe, expect, it } from 'vitest'
import { namespaces, zip } from '../../../scripts/word_package.ts'
import { readTables } from '../src/word/tables.ts'
import { cell, paragraph, row, table, wordExample, wordWith } from './word-support.ts'

/** The first cell of the first table, whose paragraph has something inside. */
const firstCell = (content: string) =>
  readTables(wordWith(table(row(cell(`<w:p>${content}</w:p>`)))))[0]?.[0]?.[0]
const run = (text: string): string => `<w:r><w:t>${text}</w:t></w:r>`

describe('the tables of a Word document', () => {
  it('are read in order, with the paragraphs of each cell', () => {
    const body = [
      paragraph('Fuera de las tablas'),
      table(row(cell(paragraph('A') + paragraph('') + paragraph('ayuda')), cell(paragraph('1')))),
      table(row(cell('<w:p/>'), cell(paragraph('2 & 3')))),
    ].join('')
    expect(readTables(wordWith(body))).toEqual([[[['A', 'ayuda'], ['1']]], [[[], ['2 & 3']]]])
  })

  it.each([
    ['in several pieces', run('Comunicar la ') + run('ciencia'), 'Comunicar la ciencia'],
    ['in a link', `<w:hyperlink r:id="x">${run('https://example.org')}</w:hyperlink>`, 'https://example.org'],
    [
      'with a tab, a new line and spaces',
      '<w:r><w:t> uno</w:t><w:tab/><w:t>dos </w:t><w:br/><w:t>tres</w:t></w:r>',
      'uno dos tres',
    ],
    ['with a space that is not broken', run('SE\u00a01'), 'SE 1'],
    ['with a hyphen that is not broken', '<w:r><w:t>COM</w:t><w:noBreakHyphen/><w:t>1</w:t></w:r>', 'COM-1'],
    ['with marks that are not seen', run('comu\u00adnicar\u200b'), 'comunicar'],
    ['that is a field', `<w:r><w:instrText>PAGE</w:instrText></w:r>${run('7')}`, '7'],
  ])('have the text %s', (_, content, expected) => {
    expect(firstCell(content)).toEqual([expected])
  })

  it('have the text as it is when the changes are accepted', () => {
    const changed = `<w:del><w:r><w:delText>3</w:delText></w:r></w:del><w:ins>${run('4')}</w:ins><w:moveFrom>${run('5')}</w:moveFrom>`
    expect(firstCell(changed)).toEqual(['4'])
    const deletedRow = `<w:tr><w:trPr><w:del w:id="1"/></w:trPr>${cell(paragraph('quitada'))}</w:tr>`
    const rest = row(cell(paragraph('queda')))
    expect(readTables(wordWith(table(rest, deletedRow, rest)))).toEqual([[[['queda']], [['queda']]]])
  })

  it('are empty where nothing has been chosen', () => {
    const control = (properties: string) =>
      `<w:sdt><w:sdtPr>${properties}</w:sdtPr><w:sdtContent>${run('Elige…')}</w:sdtContent></w:sdt>`
    expect(firstCell(control('<w:showingPlcHdr/>'))).toEqual([])
    expect(firstCell(control('<w:showingPlcHdr w:val="0"/>'))).toEqual(['Elige…'])
    expect(firstCell(control('') + run(' otro'))).toEqual(['Elige… otro'])
  })

  it('keep the columns where some cells are joined', () => {
    const wide = `<w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr>${paragraph('ancha')}</w:tc>`
    const over = `<w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr>${paragraph('COM-1')}</w:tc>`
    const under = '<w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p/></w:tc>'
    const last = cell(paragraph('x'))
    expect(
      readTables(wordWith(table(row(wide, last), row(over, last, last), row(under, last, last)))),
    ).toEqual([
      [
        [['ancha'], [], ['x']],
        [['COM-1'], ['x'], ['x']],
        [['COM-1'], ['x'], ['x']],
      ],
    ])
  })

  it('are also read when they are inside another one', () => {
    const inside = table(row(cell(paragraph('dentro'))))
    const body = table(row(cell(paragraph('antes') + inside + paragraph('después'))))
    expect(readTables(wordWith(body))).toEqual([[[['antes', 'después']]], [[['dentro']]]])
  })

  it('are in the part that the document says', () => {
    const body = table(row(cell(paragraph('A'))))
    expect(readTables(wordWith(body, 'word/document2.xml'))).toEqual([[[['A']]]])
  })
})

describe('what is not a Word document', () => {
  const expectWhy = (content: Uint8Array, why: string): void =>
    expect(() => readTables(content)).toThrow(
      expect.objectContaining({ code: 'word-not-readable', details: { why } }),
    )

  it('is said, with the reason', () => {
    expectWhy(Buffer.from('d0cf11e0a1b11ae1'.padEnd(200, '0'), 'hex'), 'old-or-encrypted')
    expectWhy(zip({ 'xl/workbook.xml': '<workbook/>' }), 'another-kind')
    expectWhy(Buffer.from('{ "code": "COM" }'), 'broken')
    expectWhy(new Uint8Array(), 'broken')
    expectWhy(wordExample.subarray(0, 9000), 'broken')
  })

  it('is also the one whose inside is broken', () => {
    const cut = `<w:document ${namespaces}><w:body><w:tbl>`
    expectWhy(zip({ 'word/document.xml': cut }), 'broken')
    const twisted = Buffer.from(wordExample)
    twisted.fill(0xff, 1200, 1400)
    expectWhy(twisted, 'broken')
  })

  it('cannot open other files, nor define its own words', () => {
    const body = `<w:document ${namespaces}><w:body>${table(row(cell(paragraph('X').replace('X', '&own;'))))}</w:body></w:document>`
    for (const definition of ['<!ENTITY own "x">', '<!ENTITY own SYSTEM "file:///etc/passwd">'])
      expectWhy(zip({ 'word/document.xml': `<!DOCTYPE w:document [${definition}]>${body}` }), 'broken')
  })

  it('does not fill the memory', () => {
    const huge = zip({
      'word/document.xml': `<w:document ${namespaces}>${' '.repeat(65 * 1024 * 1024)}</w:document>`,
    })
    expect(huge.length).toBeLessThan(100_000)
    expectWhy(huge, 'broken')
  })
})
