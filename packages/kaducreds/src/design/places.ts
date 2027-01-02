import type { MeasuredNode } from '@takumi-rs/core'
import { type Mistake, mistake } from '../data/mistakes.ts'

interface Box {
  left: number
  right: number
  top: number
  bottom: number
}

/** A line of text, or a part of it, where it has been placed. */
export interface PlacedText extends Box {
  text: string
  /** It does not fit in the height or in the width that its element has. */
  isOut: boolean
  /** How much more to the right and lower it can really be: the space inside the edge of its element is not known. */
  slack: { x: number; y: number }
}

/** The signs of a letter, such as the ones of `Á` and `g`, can go out of the line a little without being seen. */
const MARGIN = 0.25

export function textsOf(root: MeasuredNode): PlacedText[] {
  const found: PlacedText[] = []
  const visit = ({ width, height, transform, runs, children }: MeasuredNode): void => {
    const slack = {
      x: Math.max(0, width - Math.max(0, ...runs.map((run) => run.x + run.width))),
      y: Math.max(0, height - Math.max(0, ...runs.map((run) => run.y + run.height))),
    }
    for (const run of runs) {
      if (run.text.trim() === '') continue
      const corners = [
        [run.x, run.y],
        [run.x + run.width, run.y],
        [run.x, run.y + run.height],
        [run.x + run.width, run.y + run.height],
      ].map(([x, y]) => placed(transform, x!, y!))
      const [xs, ys] = [corners.map(([x]) => x!), corners.map(([, y]) => y!)]
      found.push({
        text: run.text,
        isOut: run.y + run.height * (1 - MARGIN) > height + 1 || run.x + run.width > width + 1,
        slack,
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
      })
    }
    children.forEach(visit)
  }
  visit(root)
  return found
}

const placed = ([a, b, c, d, e, f]: MeasuredNode['transform'], x: number, y: number): [number, number] => [
  a * x + c * y + e,
  b * x + d * y + f,
]

/** What is out of its place, or over another text. `nameOf` says which one it is without saying anything of anybody. */
export function reviewPlaces(
  texts: readonly PlacedText[],
  page: { width: number; height: number },
  nameOf: (text: string) => string,
): Mistake[] {
  const bodies = texts.map((one) => ({ ...one, ...bodyOf(one) }))
  const isOut = ({ isOut: isOutOfItsPlace, left, right, top, slack }: PlacedText): boolean =>
    isOutOfItsPlace || left + slack.x < -1 || top + slack.y < -1 || right > page.width + 1
  const out = bodies.filter(isOut).map(({ text }) => nameOf(text))
  const low = bodies
    .filter((one) => !isOut(one) && one.bottom > page.height + 1)
    .toSorted((one, other) => one.top - other.top)
    .map(({ text }) => nameOf(text))
  // When something above takes too much, all the rest goes down, and none of it has any fault.
  const isFull = new Set(low).size > 1
  const outside = [
    ...[...out, ...(isFull ? [] : low)].map((text) => mistake('design-text-out', {}, { text })),
    ...(isFull ? [mistake('design-page-full', {}, { first: low[0]! })] : []),
  ]
  const covered = bodies.flatMap((one, index) =>
    bodies
      .slice(index + 1)
      .filter((other) => areOver(one, other))
      .map((other) => mistake('design-texts-over', {}, { texts: [nameOf(one.text), nameOf(other.text)] })),
  )
  return [...outside, ...covered]
}

/** Without the space that the line has above and below the letters. */
function bodyOf({ top, bottom }: Box): Pick<Box, 'top' | 'bottom'> {
  const space = (bottom - top) * MARGIN
  return { top: top + space, bottom: bottom - space }
}

/** They are, however low inside its element each one is. */
const areOver = (one: PlacedText, other: PlacedText): boolean =>
  Math.min(one.right, other.right) - Math.max(one.left, other.left) > 1 &&
  Math.min(one.bottom, other.bottom) - Math.max(one.top + one.slack.y, other.top + other.slack.y) > 1
