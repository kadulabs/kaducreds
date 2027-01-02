import type { Value } from './reader.ts'

/** How people write dates and amounts in the language of the page. */
export interface Formats {
  /** The day as it is in the credential. Another time zone cannot change the day in which somebody was born. */
  day(text: string): string
  /** The day and the hour of something that has happened, where the person is. */
  moment(text: string, withSeconds?: boolean): string
  /** Only its day. */
  dayOf(text: string): string
  duration(text: string): string
  list(texts: readonly string[]): string
  megabytes(bytes: number): string
  languageName(language: string): string
}

const UNITS = ['year', 'month', 'week', 'day', 'hour', 'minute', 'second'] as const
const PARTS = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/

export function formatsOf(locale: string): Formats {
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' })
  const dayHere = new Intl.DateTimeFormat(locale, { dateStyle: 'long' })
  const moment = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' })
  const exact = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'medium' })
  const list = new Intl.ListFormat(locale)
  const size = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'megabyte',
    maximumFractionDigits: 1,
  })
  const amountOf = (unit: string, amount: number): string =>
    new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(amount)
  return {
    day: (text) => {
      const date = new Date(`${text.slice(0, 10)}T00:00:00Z`)
      return Number.isNaN(date.getTime()) ? text : day.format(date)
    },
    dayOf: (text) => dayHere.format(new Date(text)),
    moment: (text, withSeconds = false) => (withSeconds ? exact : moment).format(new Date(text)),
    duration: (text) => {
      const amounts = (PARTS.exec(text) ?? []).slice(1)
      const said = UNITS.flatMap((unit, index) => {
        const amount = Number(amounts[index] ?? 0)
        return amount > 0 ? amountOf(unit, amount) : []
      })
      return said.length > 0 ? list.format(said) : text
    },
    list: (texts) => list.format(texts),
    megabytes: (bytes) => size.format(bytes / 1_000_000),
    languageName: (language) => {
      const name = new Intl.DisplayNames([language], { type: 'language' }).of(language) ?? language
      return name.charAt(0).toLocaleUpperCase(language) + name.slice(1)
    },
  }
}

/** What is worth saying of a value in a few words, for a list or a table. */
export function briefly(value: Value, formats: Formats): string | undefined {
  switch (value.kind) {
    case 'text':
      return value.topic ? `${value.topic}: ${value.text}` : value.text
    case 'concept':
    case 'link':
      return value.text
    case 'date':
      return formats.day(value.date)
    case 'duration':
      return formats.duration(value.duration)
    case 'credits':
      return [value.points, value.framework].filter(Boolean).join(' ')
    default:
      return undefined
  }
}
