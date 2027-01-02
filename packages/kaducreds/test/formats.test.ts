import { describe, expect, test } from 'vitest'
import { briefly, formatsOf } from '../src/reading/formats.ts'
import type { Value } from '../src/reading/reader.ts'

describe('how dates and amounts are written', () => {
  const formats = formatsOf('es')

  test('a day is the one of the credential, in any time zone', () => {
    // At that moment, in Greenwich, it was still the day before.
    expect(formats.day('2026-12-04T00:00:00+01:00')).toBe('4 de diciembre de 2026')
    expect(formats.day('1990-01-31')).toBe('31 de enero de 1990')
    expect(formatsOf('en-GB').day('1990-01-31')).toBe('31 January 1990')
    expect(formats.day('a good day')).toBe('a good day')
  })

  test.each([
    ['PT75H', '75 horas'],
    ['P56D', '56 días'],
    ['P1Y2M', '1 año y 2 meses'],
    ['P1M', '1 mes'],
    ['PT1H30M', '1 hora y 30 minutos'],
    // Nothing, or something that is not one: as it is.
    ['PT0S', 'PT0S'],
    ['two weeks', 'two weeks'],
  ])('the duration %s', (written, said) => {
    expect(formats.duration(written)).toBe(said)
  })

  test('what there is in a cell of a table', () => {
    const said = (value: Value) => briefly(value, formats)
    expect(said({ kind: 'text', text: 'Apto' } as Value)).toBe('Apto')
    expect(said({ kind: 'date', date: '2026-12-04' } as Value)).toBe('4 de diciembre de 2026')
    expect(said({ kind: 'duration', duration: 'PT75H' } as Value)).toBe('75 horas')
    expect(said({ kind: 'credits', points: '3', framework: 'ECTS' } as Value)).toBe('3 ECTS')
  })

  test('the name of a language is the one that it gives to itself', () => {
    expect(formats.languageName('ca')).toBe('Català')
    expect(formats.languageName('en')).toBe('English')
  })
})
