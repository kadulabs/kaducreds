import type { Canvas, SKRSContext2D } from '@napi-rs/canvas'
import type { Cover, LaidCover } from '../cover/cover.ts'
import type { Institution } from '../institution.ts'
import type { DiplomaContent } from './diploma.ts'
import { encodePng } from './png.ts'

// The same drawing, as a picture and as a PDF. The libraries that draw are only loaded here: who seals or verifies does not
// have to wait for them.

/** A4 in points, that is the unit of a PDF. The library only admits whole numbers. */
const POINTS = { long: 842, short: 595 }
/** In paper, twice the points of the picture of a screen: 300 in each inch. */
const PAPER_SCALE = 2

/** Who says that it has made a PDF. By the one of a preview, a command knows that it can write over it. */
const CREATOR = 'Kadu Creds'
export const PREVIEW = 'Kadu Creds preview'

const load = async () => ({
  ...(await import('@napi-rs/canvas')),
  ...(await import('./draw.ts')),
})

/** The first page of the university, if it has its own. */
export const coverOf = async (
  institution: Pick<Institution, 'cover'> | undefined,
): Promise<Cover | undefined> =>
  institution?.cover === undefined
    ? undefined
    : (await import('../cover/cover.ts')).openCover(institution.cover)

/** Each page of the diploma, in PNG or, if it has many colours, in JPEG. */
export async function drawPages(content: DiplomaContent, cover?: Cover): Promise<Uint8Array[]> {
  const { PAGE, createCanvas, drawDiploma } = await load()
  const own = cover && (await (await cover.lay(content)).draw())
  const pages: Canvas[] = []
  const newPage = (): SKRSContext2D => {
    const page = createCanvas(PAGE.width, PAGE.height)
    pages.push(page)
    return page.getContext('2d')
  }
  await drawDiploma(content, newPage, { pages: own && 'details' })
  const drawn = pages.map((page) => {
    const { data } = page.getContext('2d').getImageData(0, 0, PAGE.width, PAGE.height)
    return encodePng(data, PAGE.width, PAGE.height)
  })
  return own ? [own, ...drawn] : drawn
}

export interface PdfOptions {
  cover?: Cover | undefined
  /** Of which ones the rest of the pages go at the end, after all the covers. If it is not said, each one has its own after its cover. */
  detailsOf?: readonly DiplomaContent[]
  creator?: string
}

/** All the languages in the same PDF, one after the other. */
export async function drawPdf(
  contents: readonly DiplomaContent[],
  { cover, detailsOf, creator = CREATOR }: PdfOptions = {},
): Promise<Uint8Array> {
  const { PAGE, PDFDocument, drawDiploma, loadImage } = await load()
  const own = cover && (await drawOwn(contents, cover))
  const [main] = contents
  const document = new PDFDocument({
    title: main ? `${main.title}. ${main.student}` : '',
    author: main?.institution.name ?? '',
    creator,
    compressionLevel: 6,
    // Otherwise a photograph takes the same as all its points: fifteen megabytes.
    encodingQuality: own?.some(({ picture }) => isJpeg(picture)) ? JPEG_QUALITY : WITHOUT_LOSS,
  })
  let open = false
  const newPage = ({ width, height }: { width: number; height: number } = PAGE): SKRSContext2D => {
    if (open) document.endPage()
    open = true
    const size = width > height ? [POINTS.long, POINTS.short] : [POINTS.short, POINTS.long]
    // The library says that it is the one of a browser, and it is its own.
    const context = document.beginPage(size[0]!, size[1]!) as SKRSContext2D
    context.scale(size[0]! / width, size[1]! / height)
    return context
  }
  for (const [index, content] of contents.entries()) {
    const page = own?.[index]
    if (page) {
      const context = newPage(page)
      writeUnder(context, page.texts)
      context.drawImage(await loadImage(Buffer.from(page.picture)), 0, 0, page.width, page.height)
    } else await drawDiploma(content, () => newPage(), { pages: 'cover' })
    if (!detailsOf) await drawDiploma(content, () => newPage(), { pages: 'details' })
  }
  for (const content of detailsOf ?? []) await drawDiploma(content, () => newPage(), { pages: 'details' })
  if (open) document.endPage()
  return document.close()
}

/** With it, the letters are still clean, and a page with a photograph takes less than half a megabyte. */
export const JPEG_QUALITY = 90
const WITHOUT_LOSS = 101
export const isJpeg = (picture: Uint8Array): boolean => picture[0] === 0xff && picture[1] === 0xd8

type OwnPage = Pick<LaidCover, 'width' | 'height' | 'texts'> & { picture: Uint8Array }

async function drawOwn(contents: readonly DiplomaContent[], cover: Cover): Promise<OwnPage[]> {
  const pages: OwnPage[] = []
  for (const content of contents) {
    const page = await cover.lay(content)
    const { width, height, texts } = page
    pages.push({ width, height, texts, picture: await page.draw(PAPER_SCALE) })
  }
  return pages
}

/** A picture has no letters. These ones are under it: nobody sees them, and they can be selected, copied and read aloud. */
function writeUnder(context: SKRSContext2D, texts: LaidCover['texts']): void {
  context.fillStyle = '#ffffff'
  context.textBaseline = 'middle'
  // With them, `fi` is only one sign, and nobody finds `Delfina`.
  context.fontVariantLigatures = 'none'
  for (const { text, left, right, top, bottom } of texts) {
    context.font = `${(bottom - top) * 0.8}px "Diploma sans"`
    context.fillText(text, left, (top + bottom) / 2, right - left)
  }
}
