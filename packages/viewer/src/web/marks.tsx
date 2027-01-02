import type { Mark } from './answer.ts'
import { Icon } from './icon.tsx'
import { useWords } from './language.tsx'

// What a credential that is not authentic has in each part of the page. A capture or a printed page of any piece has to
// say it, so it does not depend only on what is at the beginning.

const ROWS = [
  [0, 1 / 3],
  [-0.5, 5 / 6],
  [0.5, 5 / 6],
] as const

/** The drawings that are repeated, once in the page. */
export function MarkPatterns({ mark }: { mark: Mark }) {
  const words = useWords()
  const text = words.mark[mark]
  const pattern = (id: string, className: string, size: number, width: number, height: number) => (
    <pattern
      id={id}
      width={width}
      height={height}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(-24)"
    >
      {ROWS.map(([x, y]) => (
        <text key={x} className={className} x={x * width} y={y * height} fontSize={size}>
          {text}
        </text>
      ))}
    </pattern>
  )
  return (
    <svg className="marks" aria-hidden="true">
      <defs>
        {pattern('mark-block', 'watermark__text', 30, Math.max(250, text.length * 21), 120)}
        {pattern(
          'mark-page',
          mark === 'rejected' ? 'stamp__invalid' : 'stamp__unknown',
          21,
          text.length * 16,
          72,
        )}
      </defs>
    </svg>
  )
}

/** Behind the text, that keeps its contrast. */
export const Watermark = () => (
  <svg className="watermark" aria-hidden="true">
    <rect width="100%" height="100%" fill="url(#mark-block)" />
  </svg>
)

/** Over a page of the diploma. It is drawn with the page: it is as large as it is. */
export const Stamp = () => (
  <svg className="stamp" viewBox="0 0 297 210" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width="297" height="210" fill="url(#mark-page)" />
  </svg>
)

/** At the end of the head of a block. */
export function MarkLabel({ mark }: { mark: Mark }) {
  const words = useWords()
  return (
    <span className="mark">
      <Icon name={mark === 'rejected' ? 'bad' : 'unknown'} />
      {words.state[mark]}
    </span>
  )
}
