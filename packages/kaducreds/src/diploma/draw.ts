import type { SKRSContext2D } from '@napi-rs/canvas'
import type { DiplomaContent } from './diploma.ts'
import { layDetailPages } from './detail-pages.ts'
import { loadLogo } from './logo.ts'
import { drawUsualCover } from './usual-cover.ts'
import { PAGE, paletteOf } from './sheet.ts'
import type { Size } from './sheet.ts'

export { PAGE }

export interface DrawOptions {
  /** Which pages: all of them, if it is not said. The cover can be the one of the university. */
  pages?: 'cover' | 'details' | undefined
  /** Of the pages behind the cover: the one of the cover. The usual one is always `PAGE`, that is landscape. */
  size?: Size | undefined
}

/**
 * Draws the pages, each one in the context that `newPage` returns, which has to have as many units as the size that it
 * receives: to have another one, the caller scales it before.
 */
export async function drawDiploma(
  content: DiplomaContent,
  newPage: (size: Size) => SKRSContext2D,
  { pages, size = PAGE }: DrawOptions = {},
): Promise<void> {
  const { logo } = content.institution
  const picture = logo && (await loadLogo(logo))
  const palette = paletteOf(content.institution)
  const draw = (sheet: Size, paint: (ctx: SKRSContext2D) => void) => {
    const ctx = newPage(sheet)
    ctx.lang = content.language
    ctx.fillStyle = palette.paper
    ctx.fillRect(0, 0, sheet.width, sheet.height)
    paint(ctx)
  }
  if (pages !== 'details') draw(PAGE, (ctx) => drawUsualCover(ctx, content, palette, picture))
  if (pages === 'cover') return
  for (const paint of layDetailPages(content, palette, picture, size)) draw(size, paint)
}
