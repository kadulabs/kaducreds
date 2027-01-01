// A Word document is a ZIP with XML files: here is how they are put together.
import { crc32, deflateRawSync } from 'node:zlib'

export const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
export const namespaces =
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ' +
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'

const escapes: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
export const escape = (text: string): string => text.replaceAll(/[&<>"]/g, (character) => escapes[character]!)

const relationshipTypes = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const wordTypes = 'application/vnd.openxmlformats-officedocument.wordprocessingml'

function relationships(
  targets: readonly { id: string; type: string; target: string; external?: true }[],
): string {
  return (
    `${declaration}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    targets
      .map(
        ({ id, type, target, external }) =>
          `<Relationship Id="${id}" Type="${type}" Target="${target}"${external ? ' TargetMode="External"' : ''}/>`,
      )
      .join('') +
    '</Relationships>'
  )
}

const contentTypesXml =
  `${declaration}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
  Object.entries({
    '/word/document.xml': `${wordTypes}.document.main+xml`,
    '/word/styles.xml': `${wordTypes}.styles+xml`,
    '/word/numbering.xml': `${wordTypes}.numbering+xml`,
    '/word/settings.xml': `${wordTypes}.settings+xml`,
    '/word/fontTable.xml': `${wordTypes}.fontTable+xml`,
    '/word/footer1.xml': `${wordTypes}.footer+xml`,
    '/word/glossary/document.xml': `${wordTypes}.document.glossary+xml`,
    '/word/glossary/styles.xml': `${wordTypes}.styles+xml`,
    '/word/glossary/settings.xml': `${wordTypes}.settings+xml`,
    '/word/glossary/fontTable.xml': `${wordTypes}.fontTable+xml`,
    '/docProps/core.xml': 'application/vnd.openxmlformats-package.core-properties+xml',
    '/docProps/app.xml': 'application/vnd.openxmlformats-officedocument.extended-properties+xml',
  })
    .map(([name, type]) => `<Override PartName="${name}" ContentType="${type}"/>`)
    .join('') +
  '</Types>'

const packageRelationships = relationships([
  { id: 'document', type: `${relationshipTypes}/officeDocument`, target: 'word/document.xml' },
  {
    id: 'core',
    type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties',
    target: 'docProps/core.xml',
  },
  { id: 'app', type: `${relationshipTypes}/extended-properties`, target: 'docProps/app.xml' },
])

const sharedRelationships = [
  { id: 'styles', type: `${relationshipTypes}/styles`, target: 'styles.xml' },
  { id: 'settings', type: `${relationshipTypes}/settings`, target: 'settings.xml' },
  { id: 'fonts', type: `${relationshipTypes}/fontTable`, target: 'fontTable.xml' },
]

const documentRelationships = relationships([
  ...sharedRelationships,
  { id: 'numbering', type: `${relationshipTypes}/numbering`, target: 'numbering.xml' },
  { id: 'footer', type: `${relationshipTypes}/footer`, target: 'footer1.xml' },
  { id: 'glossary', type: `${relationshipTypes}/glossaryDocument`, target: 'glossary/document.xml' },
  { id: 'esco', type: `${relationshipTypes}/hyperlink`, target: 'https://esco.ec.europa.eu', external: true },
])

/** The date does not change, so that the same data always make the same file. */
const MADE_ON = '2026-01-01T00:00:00Z'

const coreXml = (title: string) =>
  `${declaration}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
  `<dc:title>${escape(title)}</dc:title><dc:creator>Kadu Creds</dc:creator><dc:language>es-ES</dc:language>` +
  `<dcterms:created xsi:type="dcterms:W3CDTF">${MADE_ON}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${MADE_ON}</dcterms:modified></cp:coreProperties>`

const appXml =
  `${declaration}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">` +
  '<Application>Kadu Creds</Application></Properties>'

/** A ZIP with the files in the given order, dated on the first day that the format admits. */
export function zip(files: Readonly<Record<string, string>>): Buffer {
  const entries: Buffer[] = []
  const directory: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name)
    const content = Buffer.from(text)
    const packed = deflateRawSync(content, { level: 9 })
    // What the two headers of a file have in common: from the version needed to the length of the extra field.
    const common = Buffer.alloc(26)
    common.writeUInt16LE(20, 0)
    common.writeUInt16LE(8, 4)
    common.writeUInt16LE(0x21, 8)
    common.writeUInt32LE(crc32(content), 10)
    common.writeUInt32LE(packed.length, 14)
    common.writeUInt32LE(content.length, 18)
    common.writeUInt16LE(nameBytes.length, 22)

    const local = [Buffer.from('PK\x03\x04', 'latin1'), common, nameBytes, packed]
    const rest = Buffer.alloc(14)
    rest.writeUInt32LE(offset, 10)
    directory.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, rest, nameBytes)
    entries.push(...local)
    offset += local.reduce((sum, part) => sum + part.length, 0)
  }
  const index = Buffer.concat(directory)
  const end = Buffer.alloc(22)
  end.write('PK\x05\x06', 'latin1')
  end.writeUInt16LE(Object.keys(files).length, 8)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(index.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...entries, index, end])
}

/** What is different in each document. */
export interface Parts {
  title: string
  document: string
  footer: string
  styles: string
  numbering: string
  settings: string
  fontTable: string
  /** The texts that Word puts back when what was chosen is deleted, and their styles. */
  glossary: string
  glossaryStyles: string
}

export const wordPackage = (parts: Parts): Buffer =>
  zip({
    '[Content_Types].xml': contentTypesXml,
    '_rels/.rels': packageRelationships,
    'word/document.xml': parts.document,
    'word/_rels/document.xml.rels': documentRelationships,
    'word/styles.xml': parts.styles,
    'word/numbering.xml': parts.numbering,
    'word/settings.xml': parts.settings,
    'word/fontTable.xml': parts.fontTable,
    'word/footer1.xml': parts.footer,
    'word/glossary/document.xml': parts.glossary,
    'word/glossary/_rels/document.xml.rels': relationships(sharedRelationships),
    'word/glossary/styles.xml': parts.glossaryStyles,
    'word/glossary/settings.xml': parts.settings,
    'word/glossary/fontTable.xml': parts.fontTable,
    'docProps/core.xml': coreXml(parts.title),
    'docProps/app.xml': appXml,
  })
