import type { Canvas, SKRSContext2D } from '@napi-rs/canvas'
import type { DiplomaContent } from './diploma.ts'
import { encodePng } from './png.ts'

// The same drawing, as a picture and as a PDF. The library that draws is only loaded here: who seals or verifies does not
// have to wait for it.

/** A4 in points, that is the unit of a PDF. The library only admits whole numbers. */
const POINTS = { width: 842, height: 595 }

const load = async () => ({
  ...(await import('@napi-rs/canvas')),
  ...(await import('./draw.ts')),
})

/** Each page of the diploma, in PNG. */
export async function drawPages(content: DiplomaContent): Promise<Uint8Array[]> {
  const { PAGE, createCanvas, drawDiploma } = await load()
  const pages: Canvas[] = []
  await drawDiploma(content, () => {
    const page = createCanvas(PAGE.width, PAGE.height)
    pages.push(page)
    return page.getContext('2d')
  })
  return pages.map((page) => {
    const { data } = page.getContext('2d').getImageData(0, 0, PAGE.width, PAGE.height)
    return encodePng(data, PAGE.width, PAGE.height)
  })
}

/** All the languages in the same PDF, one after the other. */
export async function drawPdf(contents: readonly DiplomaContent[]): Promise<Uint8Array> {
  const { PAGE, PDFDocument, drawDiploma } = await load()
  const [main] = contents
  const document = new PDFDocument({
    title: main ? `${main.title}. ${main.student}` : '',
    author: main?.institution.name ?? '',
    creator: 'Kadu Creds',
    compressionLevel: 6,
  })
  let open = false
  for (const content of contents)
    await drawDiploma(content, () => {
      if (open) document.endPage()
      open = true
      // The library says that it is the one of a browser, and it is its own.
      const context = document.beginPage(POINTS.width, POINTS.height) as SKRSContext2D
      context.scale(POINTS.width / PAGE.width, POINTS.height / PAGE.height)
      return context
    })
  if (open) document.endPage()
  return document.close()
}
