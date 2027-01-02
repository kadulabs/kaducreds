import type { Checks, WhyNotChecked } from 'kaducreds'
import { describe, expect, test } from 'vitest'
import type { CheckedCredential } from '../src/api.ts'
import { type Value } from '../src/reading/reader.ts'
import { CHECKS, adviceOf, checkText, reasonsOf, stateOf } from '../src/web/answer.ts'
import { provenName } from '../src/web/names.ts'
import { en } from '../src/web/words/en.ts'
import { es } from '../src/web/words/es.ts'
import { briefly, formatsOf } from '../src/web/words/format.ts'
import { preferredLanguage } from '../src/web/preferred-language.ts'

const UNIVERSITY = { issuer: 'Universidad de Ejemplo', seal: 'UNIVERSIDAD DE EJEMPLO' }
const SEAL = {
  signer: { name: 'Sello', organization: 'UNIVERSIDAD DE EJEMPLO', organizationId: 'VATES-Q0000000J' },
  certificateIssuer: 'Autoridad',
  certificateValidUntil: '2026-06-01T10:00:00Z',
  sealedAt: '2026-12-04T11:00:00Z',
}
type Codes = { [Name in keyof Checks]?: Partial<{ state: string; code: string; details: unknown }> }

function checkedWith(codes: Codes = {}, result: CheckedCredential['result'] = 'verified', credential = {}) {
  const right = {
    format: { state: 'ok', code: 'valid', details: { problems: [] } },
    seal: { state: 'ok', code: 'sealed', details: SEAL },
    issuer: { state: 'ok', code: 'same', details: UNIVERSITY },
    validity: { state: 'ok', code: 'in-force', details: {} },
    status: { state: 'info', code: 'without-status', details: { why: 'list-unavailable' } },
    accreditation: { state: 'info', code: 'without-accreditation', details: { titles: [] } },
  }
  const checks = Object.fromEntries(
    Object.entries(right).map(([name, check]) => [name, { ...check, ...codes[name as keyof Checks] }]),
  )
  return {
    result,
    checks,
    credential: { validFrom: '2026-12-04T00:00:00+01:00', ...credential },
  } as unknown as CheckedCredential
}
const titles = (checked: CheckedCredential, words = es) =>
  reasonsOf(checked, words).map(({ state, title }) => [state, title])

describe('why it is the answer that it is', () => {
  test('of an authentic one, what people ask', () => {
    expect(reasonsOf(checkedWith(), es)).toMatchObject([
      { state: 'ok', title: 'Nadie la ha cambiado', text: 'desde que se selló, el 4 de diciembre de 2026.' },
      { state: 'ok', title: 'La emitió Universidad de Ejemplo', text: 'El sello está a su nombre.' },
      { state: 'ok', title: 'Sigue vigente', text: 'desde el 4 de diciembre de 2026. No caduca.' },
    ])
  })

  test('with the dates, if it has not been revoked', () => {
    const notRevoked = { state: 'ok', code: 'not-revoked' }
    const said = (credential: object) => {
      const reasons = reasonsOf(checkedWith({ status: notRevoked }, 'verified', credential), es)
      expect(reasons).toHaveLength(3)
      return reasons[2]!.text
    }
    expect(said({})).toBe('desde el 4 de diciembre de 2026. No caduca. No la han anulado.')
    expect(said({ validUntil: '2030-12-04T00:00:00+01:00' })).toBe(
      'desde el 4 de diciembre de 2026 hasta el 4 de diciembre de 2030. No la han anulado.',
    )
    expect(said({ validFrom: undefined })).toBe('No caduca. No la han anulado.')
  })

  test('of one that is not valid, only what is wrong', () => {
    const broken = { state: 'failed', code: 'broken' }
    const notProven = { state: 'info', code: 'not-proven' }
    const checked = checkedWith({ seal: broken, issuer: notProven }, 'rejected')
    expect(titles(checked)).toEqual([['failed', 'Alguien la ha cambiado']])
    // And who issued it is not known.
    expect(stateOf(checked, 'issuer')).toBe('unknown')
    expect(stateOf(checked, 'validity')).toBe('ok')
  })

  test('of one that is not known, first what is missing', () => {
    const unavailable = { state: 'unknown', code: 'lists-unavailable' }
    const checked = checkedWith(
      { seal: unavailable, issuer: { state: 'info', code: 'not-proven' } },
      'undetermined',
    )
    expect(titles(checked)).toEqual([
      ['unknown', 'No sabemos si el sello es de fiar'],
      ['ok', 'Sigue vigente'],
      // Nobody has changed it: that can be known without the lists.
      ['ok', 'Nadie la ha cambiado'],
    ])
  })
})

test.each([
  [{ seal: { state: 'failed', code: 'untrusted' } }, 'rejected'],
  [{ issuer: { state: 'failed', code: 'different' } }, 'rejected'],
  [{ validity: { state: 'failed', code: 'expired' } }, 'expired'],
  [{ validity: { state: 'failed', code: 'not-yet' } }, 'not-yet'],
  [{ format: { state: 'failed', code: 'not-valid' } }, 'not-valid'],
  // Who issued it has taken it back. If it has also expired, that is less.
  [{ status: { state: 'failed', code: 'revoked' } }, 'revoked'],
  [
    { status: { state: 'failed', code: 'suspended' }, validity: { state: 'failed', code: 'expired' } },
    'suspended',
  ],
  // It has expired, and besides it is of a stranger: what matters is the stranger.
  [{ seal: { state: 'failed', code: 'broken' }, validity: { state: 'failed', code: 'expired' } }, 'rejected'],
] as const)('what to do with %j', (codes, advice) => {
  expect(adviceOf(checkedWith(codes, 'rejected'), es)).toBe(es.lead[advice])
})

describe('who issues it is called as in the certificate', () => {
  test.each([
    ['Universidad de Ejemplo', 'UNIVERSIDAD DE EJEMPLO', { name: 'Universidad de Ejemplo' }],
    ['Universitat de València', 'UNIVERSITAT DE VALENCIA', { name: 'Universitat de València' }],
    [
      'Example University',
      'Universidad de Ejemplo',
      { name: 'Universidad de Ejemplo', written: 'Example University' },
    ],
    [undefined, 'Universidad de Ejemplo', { name: 'Universidad de Ejemplo' }],
    ['Universidad de Ejemplo', undefined, { name: 'Universidad de Ejemplo' }],
  ])('%s, with the seal of %s', (written, sealed, name) => {
    expect(provenName(written, sealed)).toEqual(name)
  })

  test('and if it calls itself something else, it is said', () => {
    const details = { issuer: 'Universidad de Ejemplo', seal: 'Academia Inventada' }
    const [, issuer] = reasonsOf(checkedWith({ issuer: { details } }), es)
    expect(issuer).toEqual({
      state: 'ok',
      title: 'La emitió Academia Inventada',
      text: 'El sello está a su nombre. En la credencial se llama «Universidad de Ejemplo».',
    })
  })
})

describe('in all the languages', () => {
  // An object for each check, so that none of its codes can be missing here.
  const codesOf: { [Name in keyof Checks]: Record<Checks[Name]['code'], 1> } = {
    seal: {
      sealed: 1,
      'not-sealed': 1,
      draft: 1,
      malformed: 1,
      broken: 1,
      untrusted: 1,
      'service-withdrawn': 1,
      'lists-unavailable': 1,
      'certificate-expired': 1,
      'personal-certificate': 1,
      revoked: 1,
      'revocation-unknown': 1,
    },
    issuer: { same: 1, 'other-name': 1, different: 1, 'not-comparable': 1, 'not-proven': 1 },
    validity: { 'in-force': 1, expired: 1, 'not-yet': 1 },
    status: { 'without-status': 1, 'not-revoked': 1, revoked: 1, suspended: 1, 'not-checked': 1 },
    format: { valid: 1, 'not-valid': 1 },
    accreditation: { declared: 1, 'without-accreditation': 1 },
  }
  const all = CHECKS.flatMap((name) => Object.keys(codesOf[name]).map((code) => [name, code] as const))

  test.each(all)('%s %s has its sentences, and they are not the same', (name, code) => {
    const credential = { validUntil: '2026-12-20T00:00:00+01:00' }
    const checked = checkedWith({ [name]: { code, state: 'failed' } }, 'rejected', credential)
    const said = [es, en].map((words) => [
      checkText(checked, name, words),
      ...reasonsOf(checked, words).flatMap(({ title, text }) => [title, text]),
    ])
    for (const text of said.flat()) expect(text).not.toMatch(/undefined|null|\[object|Invalid|NaN|\?/)
    expect(said[0]).not.toEqual(said[1])
    expect(said[0]!.length).toBe(said[1]!.length)
  })
})

test('why it is not known if it is revoked is not always the same', () => {
  const reasons: Record<WhyNotChecked, 1> = {
    'seal-not-trusted': 1,
    'type-unknown': 1,
    offline: 1,
    'list-unavailable': 1,
    'list-wrong': 1,
  }
  const all = Object.keys(reasons)
  for (const words of [es, en]) {
    const said = all.map((why) =>
      checkText(checkedWith({ status: { code: 'not-checked', details: { why } } }), 'status', words),
    )
    expect(new Set(said).size).toBe(all.length)
    expect(said.join()).not.toMatch(/undefined/)
  }
})

describe('the language of the page', () => {
  test.each([
    ['', ['es-ES', 'en'], 'es'],
    ['', ['en-GB'], 'en'],
    ['', ['ca-ES', 'en'], 'es'],
    ['', ['fr', 'es'], 'es'],
    ['', ['de-DE'], 'en'],
    ['', [], 'en'],
    ['?lang=en', ['es-ES'], 'en'],
    ['?lang=xx', ['es-ES'], 'es'],
    ['?lang=toString', ['es-ES'], 'es'],
  ])('with %j and %j', (search, languages, expected) => {
    expect(preferredLanguage(search, languages)).toBe(expected)
  })
})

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
