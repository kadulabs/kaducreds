// How the Word template looks: its colours, its letters and its styles. Garnet is what has to be there, grey what may be left
// out, and blue what the person writes.
import { languages } from '../packages/kaducreds/src/languages.ts'
import { languageNames } from '../packages/kaducreds/src/word/template.ts'
import { declaration, namespaces } from './word_package.ts'

export const color = {
  accent: '7B1E3A',
  text: '1F1D1C',
  help: '5A5451',
  ink: '1B3F8B',
  label: 'F4F1EF',
  line: 'B9B1AC',
  optional: '6E6561',
  optionalBar: 'C9C1BC',
}
const sans = 'Arial'
const serif = 'Palatino Linotype'

// Lengths are in twentieths of a point (567 are a centimetre), and letter sizes in half points, as in the file.
const page = { width: 11906, height: 16838, side: 1134, top: 1077, bottom: 1134, footer: 567 }
export const textWidth = page.width - 2 * page.side
export const labelWidth = 3458
export const rowHeight = { short: 510, long: 964, ofList: 454 }

/** The size of the page, and its footer. */
export const sectionXml =
  '<w:sectPr><w:footerReference w:type="default" r:id="footer"/>' +
  `<w:pgSz w:w="${page.width}" w:h="${page.height}"/>` +
  `<w:pgMar w:top="${page.top}" w:right="${page.side}" w:bottom="${page.bottom}" w:left="${page.side}" w:header="567" w:footer="${page.footer}" w:gutter="0"/></w:sectPr>`

interface Letters {
  font?: string
  size?: number
  bold?: boolean
  italic?: boolean
  color?: string
  underline?: boolean
  caps?: boolean
  spacing?: number
  /** What the spelling checker does with it. */
  language?: string | false
}

const toggle = (name: string, value?: boolean): string => {
  const off = value ? '' : ' w:val="0"'
  return value === undefined ? '' : `<w:${name}${off}/><w:${name}Cs${off}/>`
}
function letters(options: Letters): string {
  const { font, size, bold, italic, color: ink, underline, caps, spacing, language } = options
  const properties =
    (font ? `<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:eastAsia="${font}" w:cs="${font}"/>` : '') +
    toggle('b', bold) +
    toggle('i', italic) +
    (caps ? '<w:caps/>' : '') +
    (language === false ? '<w:noProof/>' : '') +
    (ink ? `<w:color w:val="${ink}"/>` : '') +
    (spacing ? `<w:spacing w:val="${spacing}"/>` : '') +
    (size ? `<w:sz w:val="${size}"/><w:szCs w:val="${size}"/>` : '') +
    (underline ? '<w:u w:val="single"/>' : '') +
    (language ? `<w:lang w:val="${language}"/>` : '')
  return properties && `<w:rPr>${properties}</w:rPr>`
}

interface Shape {
  keepNext?: boolean
  keepLines?: boolean
  numbering?: number
  bar?: string
  fill?: string
  tabs?: string
  before?: number
  after?: number
  line?: number
  left?: number
  right?: number
  hanging?: number
  outline?: number
}

const attributes = (values: Record<string, number | undefined>): string =>
  Object.entries(values)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => ` w:${name}="${value}"`)
    .join('')
function shape(options: Shape): string {
  const {
    keepNext,
    keepLines,
    numbering,
    bar,
    fill,
    tabs,
    before,
    after,
    line,
    left,
    right,
    hanging,
    outline,
  } = options
  const spacing = attributes({ before, after, line }) + (line ? ' w:lineRule="auto"' : '')
  const indent = attributes({ left, right, hanging })
  const properties =
    (keepNext ? '<w:keepNext/>' : '') +
    (keepLines ? '<w:keepLines/>' : '') +
    (numbering ? `<w:numPr><w:numId w:val="${numbering}"/></w:numPr>` : '') +
    (bar ? `<w:pBdr><w:left w:val="single" w:sz="36" w:space="4" w:color="${bar}"/></w:pBdr>` : '') +
    (fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : '') +
    (tabs ?? '') +
    (spacing && `<w:spacing${spacing}/>`) +
    (indent && `<w:ind${indent}/>`) +
    (outline === undefined ? '' : `<w:outlineLvl w:val="${outline}"/>`)
  return properties && `<w:pPr>${properties}</w:pPr>`
}

interface ParagraphStyle {
  name: string
  basedOn?: string
  /** The style of the paragraph that is written after it. */
  next?: string
  /** One of those that Word already has. */
  builtIn?: boolean
  shape?: Shape
  letters?: Letters
}

const definitionIndent = { left: 2835, hanging: 2722 }

export const paragraphStyles: Record<string, ParagraphStyle> = {
  Title: {
    name: 'Title',
    builtIn: true,
    next: 'Normal',
    shape: { keepNext: true, after: 160, line: 240 },
    letters: { font: serif, size: 60, color: color.accent },
  },
  Subtitle: {
    name: 'Subtitle',
    builtIn: true,
    next: 'Normal',
    shape: { keepNext: true, after: 40, line: 240 },
    letters: { size: 19, bold: true, color: color.optional },
  },
  Entradilla: { name: 'Entradilla', next: 'Normal', shape: { after: 120 }, letters: { size: 22 } },
  Heading1: {
    name: 'heading 1',
    builtIn: true,
    next: 'Normal',
    shape: { keepNext: true, keepLines: true, numbering: 1, before: 560, after: 100, line: 240, outline: 0 },
    letters: { font: serif, size: 36, color: color.accent },
  },
  Heading2: {
    name: 'heading 2',
    builtIn: true,
    next: 'Normal',
    shape: { keepNext: true, keepLines: true, before: 280, after: 80, line: 240, outline: 1 },
    letters: { font: serif, size: 27, color: color.text },
  },
  Microcredencial: { name: 'Microcredencial', basedOn: 'Heading2', next: 'Normal', shape: { numbering: 2 } },
  Guia: {
    name: 'Guía',
    next: 'Normal',
    shape: { keepNext: true, keepLines: true, before: 360, after: 100, line: 240, outline: 0 },
    letters: { font: serif, size: 30, color: color.accent },
  },
  Definicion: {
    name: 'Definición',
    shape: { keepLines: true, before: 50, after: 50, line: 259, ...definitionIndent },
  },
  LeyendaObligatorio: {
    name: 'Leyenda obligatorio',
    basedOn: 'Definicion',
    shape: { bar: color.accent, fill: color.label },
  },
  LeyendaOpcional: {
    name: 'Leyenda opcional',
    basedOn: 'Definicion',
    shape: { bar: color.optionalBar, fill: color.label },
  },
  Ejemplo: { name: 'Ejemplo', shape: { keepLines: true, before: 100 } },
  Aviso: { name: 'Aviso', shape: { keepLines: true, before: 200, after: 60 } },
  Cabecera: {
    name: 'Cabecera de tabla',
    shape: { keepNext: true, before: 50, after: 50, line: 240 },
    letters: { size: 19, bold: true, color: 'FFFFFF' },
  },
  CabeceraOpcional: { name: 'Cabecera opcional', basedOn: 'Cabecera', letters: { bold: false } },
  Rotulo: {
    name: 'Rótulo',
    next: 'Ayuda',
    shape: { before: 50, after: 0, line: 240 },
    letters: { size: 19, bold: true },
  },
  RotuloOpcional: { name: 'Rótulo opcional', basedOn: 'Rotulo', next: 'Ayuda', letters: { bold: false } },
  Ayuda: {
    name: 'Ayuda',
    shape: { before: 20, after: 50, line: 240 },
    letters: { size: 17, color: color.help },
  },
  Respuesta: {
    name: 'Respuesta',
    shape: { before: 50, after: 50, line: 252 },
    letters: { size: 20, color: color.ink },
  },
  ...Object.fromEntries(
    languages.slice(1).map((language): [string, ParagraphStyle] => [
      `Respuesta${language.toUpperCase()}`,
      {
        name: `Respuesta en ${languageNames[language][0].toLowerCase()}`,
        basedOn: 'Respuesta',
        letters: { language: { es: 'es-ES', en: 'en-GB' }[language] },
      },
    ]),
  ),
  RespuestaCodigo: {
    name: 'Respuesta código',
    basedOn: 'Respuesta',
    letters: { bold: true, language: false },
  },
  RespuestaDireccion: {
    name: 'Respuesta dirección',
    basedOn: 'Respuesta',
    letters: { size: 16, language: false },
  },
  Footer: {
    name: 'footer',
    builtIn: true,
    shape: { tabs: `<w:tabs><w:tab w:val="right" w:pos="${textWidth}"/></w:tabs>`, after: 0, line: 240 },
    letters: { size: 16, color: color.help },
  },
}

export const characterStyles: Record<string, { name: string; builtIn?: boolean; letters: Letters }> = {
  Strong: { name: 'Strong', builtIn: true, letters: { bold: true } },
  Opcional: { name: 'Opcional', letters: { italic: true } },
  PlaceholderText: { name: 'Placeholder Text', builtIn: true, letters: { color: '767070' } },
  Enlace: { name: 'Enlace', letters: { color: color.accent, underline: true } },
  // The one that Word gives to the addresses that a person writes.
  Hyperlink: { name: 'Hyperlink', builtIn: true, letters: { color: color.ink, underline: true } },
}

const lines = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
  .map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="${color.line}"/>`)
  .join('')

export const stylesXml = (paragraphs: typeof paragraphStyles, characters: typeof characterStyles) =>
  `${declaration}<w:styles ${namespaces}><w:docDefaults><w:rPrDefault><w:rPr>` +
  `<w:rFonts w:ascii="${sans}" w:hAnsi="${sans}" w:eastAsia="${sans}" w:cs="${sans}"/><w:color w:val="${color.text}"/><w:sz w:val="20"/><w:szCs w:val="20"/>` +
  '<w:lang w:val="es-ES" w:eastAsia="es-ES" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>' +
  '<w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="269" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
  '<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/><w:unhideWhenUsed/></w:style>' +
  '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/>' +
  '<w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
  '<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/><w:unhideWhenUsed/></w:style>' +
  Object.entries(paragraphs)
    .map(
      ([id, style]) =>
        `<w:style w:type="paragraph"${style.builtIn ? '' : ' w:customStyle="1"'} w:styleId="${id}"><w:name w:val="${style.name}"/>` +
        `<w:basedOn w:val="${style.basedOn ?? 'Normal'}"/>${style.next ? `<w:next w:val="${style.next}"/>` : ''}<w:qFormat/>` +
        `${shape(style.shape ?? {})}${letters(style.letters ?? {})}</w:style>`,
    )
    .join('') +
  Object.entries(characters)
    .map(
      ([id, style]) =>
        `<w:style w:type="character"${style.builtIn ? '' : ' w:customStyle="1"'} w:styleId="${id}"><w:name w:val="${style.name}"/>` +
        `<w:basedOn w:val="DefaultParagraphFont"/><w:qFormat/>${letters(style.letters)}</w:style>`,
    )
    .join('') +
  '<w:style w:type="table" w:customStyle="1" w:styleId="Datos"><w:name w:val="Datos"/><w:basedOn w:val="TableNormal"/><w:qFormat/>' +
  `<w:tblPr><w:tblBorders>${lines}</w:tblBorders><w:tblCellMar><w:top w:w="28" w:type="dxa"/><w:left w:w="113" w:type="dxa"/><w:bottom w:w="28" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
  '</w:styles>'

/** The numbers of the sections, and the ones of the microcredentials, which go on when a table is copied. */
export const numberingXml =
  `${declaration}<w:numbering ${namespaces}>` +
  [
    { id: 1, style: 'Heading1', suffix: 'tab', text: '%1', indent: '<w:ind w:left="454" w:hanging="454"/>' },
    {
      id: 2,
      style: 'Microcredencial',
      suffix: 'space',
      text: '%1.ª',
      indent: '<w:ind w:left="0" w:firstLine="0"/>',
    },
  ]
    .map(
      ({ id, style, suffix, text, indent }) =>
        `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/>` +
        `<w:pStyle w:val="${style}"/><w:suff w:val="${suffix}"/><w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr>${indent}</w:pPr></w:lvl></w:abstractNum>`,
    )
    .join('') +
  [1, 2].map((id) => `<w:num w:numId="${id}"><w:abstractNumId w:val="${id}"/></w:num>`).join('') +
  '</w:numbering>'

export const settingsXml =
  `${declaration}<w:settings ${namespaces}><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/>` +
  '<w:characterSpacingControl w:val="doNotCompress"/>' +
  '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>' +
  '<w:themeFontLang w:val="es-ES"/><w:decimalSymbol w:val=","/><w:listSeparator w:val=";"/></w:settings>'

export const fontTableXml =
  `${declaration}<w:fonts ${namespaces}>` +
  `<w:font w:name="${sans}"><w:altName w:val="Helvetica"/><w:panose1 w:val="020B0604020202020204"/><w:charset w:val="00"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font>` +
  `<w:font w:name="${serif}"><w:altName w:val="Book Antiqua"/><w:panose1 w:val="02040502050505030304"/><w:charset w:val="00"/><w:family w:val="roman"/><w:pitch w:val="variable"/></w:font>` +
  '</w:fonts>'
