import type { SKRSContext2D } from '@napi-rs/canvas'
import type { DiplomaContent } from './diploma.ts'
import { layDetailPages } from './detail-pages.ts'
import { drawFirstPage, loadLogo } from './first-page.ts'
import { PAGE, paletteOf } from './sheet.ts'

export { PAGE }

export interface DrawOptions {
  /** Which pages: all of them, if it is not said. The first one can be the one of the university. */
  pages?: 'first' | 'details' | undefined
}

/**
 * Draws the pages, each one in the context that `newPage` returns, which has to have `PAGE.width` ×
 * `PAGE.height` units: to have another size, the caller scales it before.
 */
export async function drawDiploma(
  content: DiplomaContent,
  newPage: () => SKRSContext2D,
  { pages }: DrawOptions = {},
): Promise<void> {
  const { logo, color } = content.institution
  const picture = logo && (await loadLogo(logo))
  const palette = paletteOf(color, logo?.forDark ?? false)
  const first = (ctx: SKRSContext2D) => drawFirstPage(ctx, content, palette, picture)
  const details = pages === 'first' ? [] : layDetailPages(content, palette)
  for (const draw of pages === 'details' ? details : [first, ...details]) {
    const ctx = newPage()
    ctx.lang = content.language
    ctx.fillStyle = palette.paper
    ctx.fillRect(0, 0, PAGE.width, PAGE.height)
    draw(ctx)
  }
}
