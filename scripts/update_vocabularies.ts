// Download from the European Union the concepts that a credential uses, with their official names, and write them in
// packages/kaducreds/resources/vocabularies.json: node scripts/update_vocabularies.ts
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const OUTPUT = fileURLToPath(new URL('../packages/kaducreds/resources/vocabularies.json', import.meta.url))
const SNB = 'http://data.europa.eu/snb'
const AUTHORITY = 'http://publications.europa.eu/resource/authority'
const LANGUAGES = ['es', 'en']
const AT_THE_SAME_TIME = 8

/** Of each vocabulary, the name that a concept has here and the one that it has in Europe. */
const VOCABULARIES: Record<string, Record<string, string>> = {
  credential: { generic: 'e34929035b' },
  'learning-assessment': { 'in-person': '9191af2ed9', online: '920fbb3cbe', hybrid: 'c_3a90b26d' },
  'learning-setting': { formal: '6fd4685715', 'non-formal': 'e207a81fc7' },
  'supervision-verification': {
    'supervised-with-id': '70be69aaf9',
    'supervised-without-id': '44314532f9',
    'unsupervised-with-id': 'df2880c5cb',
    'unsupervised-without-id': 'c598449d64',
  },
  accreditation: { 'internal-quality': 'c_58ad5217' },
  'education-credit': { ects: '6fcec5c5af' },
  eqf: Object.fromEntries(['1', '2', '3', '4', '5', '6', '7', '8'].map((level) => [level, level])),
  'skill-type': { knowledge: 'knowledge', skill: 'skill' },
  encoding: { base64: '6146cde7dd' },
  'file-type': { png: 'PNG', jpeg: 'JPEG' },
  language: pairs(
    'bg BUL ca CAT cs CES da DAN de DEU el ELL en ENG es SPA et EST eu EUS fi FIN fr FRA ga GLE gl GLG hr HRV hu HUN ' +
      'it ITA lt LIT lv LAV mt MLT nl NLD pl POL pt POR ro RON sk SLK sl SLV sv SWE ar ARA ja JPN ko KOR ru RUS ' +
      'uk UKR zh ZHO',
  ),
  country: pairs(
    'AT AUT BE BEL BG BGR CY CYP CZ CZE DE DEU DK DNK EE EST ES ESP FI FIN FR FRA GR GRC HR HRV HU HUN IE IRL ' +
      'IS ISL IT ITA LI LIE LT LTU LU LUX LV LVA MT MLT NL NLD NO NOR PL POL PT PRT RO ROU SE SWE SI SVN SK SVK',
  ),
}
const FROM_THE_AUTHORITIES = new Set(['language', 'country', 'file-type'])

function pairs(text: string): Record<string, string> {
  return Object.fromEntries(Array.from(text.matchAll(/(\S+) (\S+)/g), ([, name, id]) => [name, id]))
}

interface Concept {
  id: string
  [language: string]: string
}

async function download(url: string): Promise<string> {
  const response = await fetch(url, {
    headers: { accept: 'application/rdf+xml' },
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response.text()
}

const plain = (xml: string): string =>
  xml.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&')

async function readConcept(vocabulary: string, id: string): Promise<Concept> {
  const url = `${FROM_THE_AUTHORITIES.has(vocabulary) ? AUTHORITY : SNB}/${vocabulary}/${id}`
  const xml = await download(url)
  // The answer also has the concepts that are around this one.
  const start = xml.indexOf(`<rdf:Description rdf:about="${url}">`)
  const own = xml.slice(start, xml.indexOf('</rdf:Description>', start))
  const names = LANGUAGES.flatMap((language) => {
    const [, name] = new RegExp(`<skos:prefLabel xml:lang="${language}">([^<]+)<`).exec(own) ?? []
    return name === undefined ? [] : [[language, plain(name).trim()]]
  })
  if (start < 0 || names.length === 0) throw new Error(`${url} does not have a name.`)
  return { id, ...Object.fromEntries(names) }
}

/** The fields of education and training: all of them, that are about two hundred. */
async function fieldsOfStudy(): Promise<Record<string, string>> {
  const xml = await download(`${SNB}/isced-f/25831c2`)
  const codes = Array.from(xml.matchAll(/about="[^"]+\/isced-f\/(\d{2,4})"/g), ([, code]) => code!)
  return Object.fromEntries([...new Set(codes)].map((code) => [code, code]))
}

const wanted = Object.entries({ ...VOCABULARIES, 'isced-f': await fieldsOfStudy() }).flatMap(
  ([vocabulary, names]) => Object.entries(names).map(([name, id]) => ({ vocabulary, name, id })),
)
const concepts = new Map<string, Concept>()
const waiting = [...wanted]
await Promise.all(
  Array.from({ length: AT_THE_SAME_TIME }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift())
      concepts.set(`${next.vocabulary} ${next.name}`, await readConcept(next.vocabulary, next.id))
  }),
)

// A list, and not an object: JavaScript would put the names that are numbers before the others, and `0011` after `10`.
const result: Record<string, (Concept & { name: string })[]> = {}
for (const { vocabulary, name } of wanted)
  (result[vocabulary] ??= []).push({ name, ...concepts.get(`${vocabulary} ${name}`)! })
for (const list of Object.values(result)) list.sort((a, b) => (a.name < b.name ? -1 : 1))
const lines = Object.entries(result).map(
  ([vocabulary, list]) =>
    `  ${JSON.stringify(vocabulary)}: [\n${list.map((one) => `    ${JSON.stringify(one)}`).join(',\n')}\n  ]`,
)
await writeFile(OUTPUT, `{\n${lines.join(',\n')}\n}\n`)
console.log(`${wanted.length} concepts in ${OUTPUT}`)
