import { createCanvas, loadImage } from '@napi-rs/canvas'
import type { Canvas, SKRSContext2D } from '@napi-rs/canvas'
import type { Logo } from '../institution.ts'

export interface LogoPicture {
  picture: Canvas
  forDark: boolean
  /** It has the name of the university inside. */
  wide: boolean
}

interface Box {
  width: number
  height: number
}

/** An SVG drawn directly in a PDF becomes a picture of 72 dpi, so it is drawn here first, large. */
export async function loadLogo({ image, forDark }: Logo): Promise<LogoPicture> {
  const drawing = await loadImage(image)
  const scale = 1400 / Math.max(drawing.width, drawing.height)
  const picture = createCanvas(drawing.width * scale, drawing.height * scale)
  picture.getContext('2d').drawImage(drawing, 0, 0, picture.width, picture.height)
  return { picture, forDark, wide: drawing.width / drawing.height >= 2.5 }
}

/** As large as it fits, with its proportions. */
export function fitLogo({ picture }: LogoPicture, most: Box): Box {
  const scale = Math.min(most.width / picture.width, most.height / picture.height)
  return { width: picture.width * scale, height: picture.height * scale }
}

export function drawLogo(
  ctx: SKRSContext2D,
  { picture }: LogoPicture,
  x: number,
  y: number,
  { width, height }: Box,
) {
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(picture, x, y, width, height)
}
