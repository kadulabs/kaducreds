import type { ReactNode } from 'react'

const OCTAGON = 'M6.9 2.5h6.2l4.4 4.4v6.2l-4.4 4.4H6.9l-4.4-4.4V6.9z'
const CROSS = 'm7.4 7.4 5.2 5.2M12.6 7.4l-5.2 5.2'
const ICONS = {
  alert: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6.5v4M10 13.4v.1" />
    </>
  ),
  another: <path d="M5 3.5h6.25L15 7.25v9.25H5zM11.25 3.5v3.75H15M10 14V9.75M8 11.5l2-2 2 2" />,
  back: <path d="M12 5 7 10l5 5" />,
  bad: (
    <>
      <path className="icon__fill" d={OCTAGON} />
      <path className="icon__over" d={CROSS} />
    </>
  ),
  close: <path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />,
  cross: (
    <>
      <path d={OCTAGON} />
      <path d={CROSS} />
    </>
  ),
  date: (
    <path d="M5 5h10a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1M4 8.5h12M7 3.5V6M13 3.5V6" />
  ),
  down: <path d="M10 4.5v11M5.5 11l4.5 4.5 4.5-4.5" />,
  file: <path d="M5 3.5h6.25L15 7.25v9.25H5zM11.25 3.5v3.75H15M7.5 10.5h5M7.5 13.25h5" />,
  full: <path d="M4 7.5V4h3.5M12.5 4H16v3.5M16 12.5V16h-3.5M7.5 16H4v-3.5" />,
  info: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 9.25v4.25M10 6.5v.1" />
    </>
  ),
  lock: <path d="M5 9h10v7H5zM7 9V6.5a3 3 0 0 1 6 0V9" />,
  menu: <path d="m6 8 4 4 4-4" />,
  next: <path d="m8 5 5 5-5 5" />,
  ok: (
    <>
      <circle className="icon__fill" cx="10" cy="10" r="7.5" />
      <path className="icon__over" d="m6.75 10.2 2.2 2.2 4.3-4.7" />
    </>
  ),
  print: <path d="M6.5 8V4h7v4M6.5 13.5H4V8h12v5.5h-2.5M6.5 11.5h7V16h-7z" />,
  repeat: (
    <path d="M4 10a6 6 0 0 1 10.25-4.25L16 7.5M16 4v3.5h-3.5M16 10a6 6 0 0 1-10.25 4.25L4 12.5M4 16v-3.5h3.5" />
  ),
  seal: (
    <>
      <circle cx="10" cy="8" r="4.75" />
      <path d="M7.25 12 6 17.25l4-2 4 2L12.75 12M8 8.1l1.4 1.4L12 6.9" />
    </>
  ),
  tick: <path d="m4.5 10.5 3.5 3.5 7.5-8" />,
  unknown: (
    <>
      <circle cx="10" cy="10" r="7.5" strokeDasharray="3.1 2.8" />
      <path d="M8 8.25a2 2 0 1 1 2.9 1.8c-.6.3-.9.7-.9 1.35M10 13.75v.1" />
    </>
  ),
  who: <path d="M3.5 16h13M4.5 7.5 10 4l5.5 3.5zM5.5 7.5V16M14.5 7.5V16M8.5 10v3.5M11.5 10v3.5" />,
} satisfies Record<string, ReactNode>

export type IconName = keyof typeof ICONS

/** Only a drawing: what it means is always written next to it. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className={`icon icon--${name}`} viewBox="0 0 20 20" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}

/** The file with its seal. */
export function SealedFile() {
  return (
    <svg className="drop__drawing" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M14 6h24l12 12v24M50 18H38V6M14 6v52h20M22 26h20M22 34h16M22 42h10" />
      <path className="drop__seal" d="m41 49-3 11 7-3.5L52 60l-3-11" />
      <circle className="drop__seal" cx="45" cy="43" r="8.5" />
      <path d="m41.25 43.25 2.75 2.75 5-5.25" />
    </svg>
  )
}
