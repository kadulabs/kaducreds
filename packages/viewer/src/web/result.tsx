import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import type { CheckedCredential } from '../api.ts'
import { type ReadCredential, readDocument } from '../reading/document.ts'
import { languagesOf } from '../reading/languages.ts'
import type { Value } from '../reading/reader.ts'
import {
  type Mark,
  type Reason,
  type Result as Answer,
  adviceOf,
  datesOf,
  isOfItsIssuer,
  reasonsOf,
} from './answer.ts'
import { CheckList } from './checks.tsx'
import { Diploma, Paper } from './diploma.tsx'
import { ChooseFile } from './home.tsx'
import { Icon } from './icon.tsx'
import { usePageLanguage, useWords } from './language.tsx'
import { provenName } from './names.ts'
import { MarkLabel, MarkPatterns, Watermark } from './marks.tsx'
import { SaidBody } from './said.tsx'
import type { Source } from './source.ts'
import { Day, Text, ValueView } from './values.tsx'

interface ResultProps {
  source: Source
  checked: CheckedCredential
  /** When it was checked. */
  at: string
  institution: string | undefined
  onOpen(file: File): void
  onRetry(source: Source): void
}

export function Result({ source, checked, at, institution, onOpen, onRetry }: ResultProps) {
  const words = useWords()
  const page = usePageLanguage()
  const languages = useMemo(() => languagesOf(checked.credential), [checked])
  const [chosen, setChosen] = useState<string>()
  // While nobody chooses, the one of the page if it is there.
  const language = chosen ?? (languages.includes(page) ? page : (languages[0] ?? page))
  const read = useMemo(() => readDocument(checked.credential, language), [checked, language])

  const { result } = checked
  const mark: Mark | undefined = result === 'verified' ? undefined : result
  const reasons = reasonsOf(checked, words)
  // Only what is not valid: a doubt behind the text would be as strong as a fault.
  const watermark = mark === 'rejected' && <Watermark />
  const pages = read.diploma?.pages ?? []
  const what = [read.title, read.holder].flatMap((written) => (written ? written.text : []))
  return (
    <>
      {mark && <MarkPatterns mark={mark} />}
      <Verdict result={result} what={what.join(' · ')} />
      <div className="why">
        {mark === 'rejected' && <p className="why__lead">{adviceOf(checked, words)}</p>}
        <Reasons reasons={reasons} isRejected={mark === 'rejected'} />
        {mark === 'undetermined' && (
          <div className="why__retry">
            <button type="button" className="button" onClick={() => onRetry(source)}>
              <Icon name="repeat" />
              {words.tryAgain}
            </button>
            <p>{words.meanwhile}</p>
          </div>
        )}
        <a className="why__more" href="#checks" onClick={goToChecks}>
          {words.seeChecks}
          <Icon name="down" />
        </a>
      </div>
      <div className="page">
        <Toolbar
          source={source}
          at={at}
          languages={languages}
          language={language}
          onLanguage={setChosen}
          onOpen={onOpen}
        />
        <section className="block summary" aria-label={words.summary.title}>
          {mark && (
            <div className="block__head">
              <h2 className="block__title">
                {mark === 'rejected' && !isOfItsIssuer(checked)
                  ? words.summary.notToTrust
                  : words.summary.marked}
              </h2>
              <MarkLabel mark={mark} />
            </div>
          )}
          <Summary checked={checked} read={read} mark={mark} watermark={watermark}>
            {pages.length > 0 && (
              <Diploma
                // In another language it can have other pages.
                key={language}
                pages={pages}
                result={result}
                mark={mark}
                reason={reasons[0]?.title}
              />
            )}
          </Summary>
        </section>
        <section className="block said" aria-labelledby="said">
          <BlockHead id="said" title={words.said.title} mark={mark} />
          <SaidBody read={read} watermark={watermark} />
        </section>
        <section className="block" aria-labelledby="checks">
          <BlockHead id="checks" title={words.checks.title} mark={mark === 'rejected' ? mark : undefined} />
          <CheckList checked={checked} institution={institution} />
        </section>
        {pages.length > 0 && (
          <Paper pages={pages} result={result} mark={mark} at={at} institution={institution} />
        )}
      </div>
    </>
  )
}

/** As the browser does it, but without changing the address, that can say which credential is this. */
function goToChecks(event: MouseEvent): void {
  event.preventDefault()
  const title = document.getElementById('checks')
  title?.focus({ preventScroll: true })
  title?.scrollIntoView()
}

const DRAWINGS: Readonly<Record<Answer, ReactNode>> = {
  verified: (
    <>
      <circle className="verdict__mark-shape" cx="20" cy="20" r="17" />
      <path className="verdict__mark-sign" d="m12.5 20.5 5.25 5.25L28 14.5" />
    </>
  ),
  rejected: (
    <>
      <path className="verdict__mark-shape" d="M13 3h14l10 10v14L27 37H13L3 27V13z" />
      <path className="verdict__mark-sign" d="m13.75 13.75 12.5 12.5M26.25 13.75l-12.5 12.5" />
    </>
  ),
  undetermined: (
    <>
      <circle className="verdict__mark-shape" cx="20" cy="20" r="17" />
      <path
        className="verdict__mark-sign"
        d="M15.25 16a4.75 4.75 0 1 1 7 4.2c-1.5.8-2.25 1.75-2.25 3.3M20 28.75v.1"
      />
    </>
  ),
}

/** The answer. It stays in sight when going down, with what it is about. */
function Verdict({ result, what }: { result: Answer; what: string }) {
  const { verdict } = useWords()
  const title = useRef<HTMLHeadingElement>(null)
  // It is what was asked for: it is read aloud, and the keyboard goes on from here.
  useEffect(() => title.current?.focus({ preventScroll: true }), [])
  return (
    <div className="verdict">
      <svg className="verdict__mark" viewBox="0 0 40 40" aria-hidden="true">
        {DRAWINGS[result]}
      </svg>
      <h1 tabIndex={-1} ref={title}>
        {verdict[result]}
      </h1>
      <p className="verdict__of" aria-hidden="true">
        {what}
      </p>
    </div>
  )
}

const REASON_ICONS = { ok: 'tick', failed: 'cross', unknown: 'unknown' } as const

function Reasons({ reasons, isRejected }: { reasons: readonly Reason[]; isRejected: boolean }) {
  return (
    <ul className={`reasons ${isRejected || reasons.length < 3 ? '' : 'reasons--three'}`.trim()}>
      {reasons.map(({ state, title, text }) => (
        <li key={title} className={state === 'unknown' ? 'reasons__missing' : undefined}>
          <Icon name={REASON_ICONS[state]} />
          <h2>{title}</h2>
          <p>{text}</p>
        </li>
      ))}
    </ul>
  )
}

function BlockHead({ id, title, mark }: { id: string; title: string; mark: Mark | undefined }) {
  return (
    <div className="block__head">
      <h2 className="block__title" id={id} tabIndex={-1}>
        {title}
      </h2>
      {mark && <MarkLabel mark={mark} />}
    </div>
  )
}

interface ToolbarProps {
  source: Source
  at: string
  languages: readonly string[]
  language: string
  onLanguage(language: string): void
  onOpen(file: File): void
}

/** With more, there is no room for a button for each one. */
const MOST_BUTTONS = 3

function Toolbar({ source, at, languages, language, onLanguage, onOpen }: ToolbarProps) {
  const { file, formats } = useWords()
  return (
    <div className="toolbar">
      <p className="toolbar__file">
        <Icon name="file" />
        <span>
          {'address' in source ? (
            // Who has the link may want to keep it.
            <a className="toolbar__name" href={source.address}>
              {source.name}
            </a>
          ) : (
            <span className="toolbar__name">{source.name}</span>
          )}
          <span className="toolbar__when">{file.checkedAt(at)}</span>
        </span>
      </p>
      {languages.length > 1 && (
        <div className="toolbar__language" role="group" aria-labelledby="language">
          <span id="language">{file.language}</span>
          {languages.length > MOST_BUTTONS ? (
            <select
              aria-labelledby="language"
              value={language}
              onChange={({ currentTarget }) => onLanguage(currentTarget.value)}
            >
              {languages.map((one) => (
                <option key={one} value={one} lang={one}>
                  {formats.languageName(one)}
                </option>
              ))}
            </select>
          ) : (
            <div className="segments">
              {languages.map((one) => (
                <button
                  key={one}
                  type="button"
                  lang={one}
                  aria-pressed={one === language}
                  onClick={() => onLanguage(one)}
                >
                  {formats.languageName(one)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="toolbar__actions">
        <button type="button" className="button" onClick={() => print()}>
          <Icon name="print" />
          {file.print}
        </button>
        <ChooseFile className="button" onChoose={onOpen}>
          <Icon name="another" />
          {file.another}
        </ChooseFile>
      </div>
    </div>
  )
}

interface SummaryProps {
  checked: CheckedCredential
  read: ReadCredential
  mark: Mark | undefined
  watermark: ReactNode
  /** The diploma, if it has one. */
  children: ReactNode
}

function Summary({ checked, read, mark, watermark, children }: SummaryProps) {
  const { summary } = useWords()
  const [, until] = datesOf(checked)
  const issuer = read.parts.find(({ kind }) => kind === 'issuer')
  const [address] = issuer?.fields.find(({ name }) => name === 'location')?.values ?? []
  // What is authentic says who is behind, and not only what it calls itself.
  const { name: proven, written } = provenName(read.issuer?.text, checked.checks.issuer.details.seal)
  const isProven = !mark && written !== undefined
  const rows: { label: string; values: ReactNode[] }[] = [
    {
      label: mark ? summary.issuerSaid : summary.issuer,
      values: [
        isProven ? (
          <strong>{proven}</strong>
        ) : (
          read.issuer && (
            <strong>
              <Text {...read.issuer} />
            </strong>
          )
        ),
        isProven && <small>{summary.issuerWritten(written)}</small>,
        address?.kind === 'text' && (
          <small>
            <Text {...address} text={[address.text, address.detail].filter(Boolean).join(', ')} />
          </small>
        ),
      ],
    },
    { label: summary.date, values: [read.date && <Day date={read.date} />] },
    {
      label: summary.credits,
      values: [
        read.credits && (
          <>
            <strong>
              <ValueView value={read.credits} />
            </strong>{' '}
            {read.duration && (
              <small>
                <ValueView value={read.duration} />
              </small>
            )}
          </>
        ),
      ],
    },
    {
      label: summary.duration,
      values: [!read.credits && read.duration && <ValueView value={read.duration} />],
    },
    { label: summary.level, values: [read.level && <Level level={read.level} />] },
    { label: summary.validity, values: [until ? summary.validUntil(until) : summary.doesNotExpire] },
  ]
  const essentials = (
    <dl className="rows">
      {rows
        .map(({ label, values }) => ({ label, values: values.filter(Boolean) }))
        .filter(({ values }) => values.length > 0)
        .map(({ label, values }) => (
          <div key={label}>
            <dt>{label}</dt>
            {values.map((value, index) => (
              // oxlint-disable-next-line react/no-array-index-key
              <dd key={index}>{value}</dd>
            ))}
          </div>
        ))}
    </dl>
  )
  return (
    <div className="summary__body">
      {watermark}
      <div>
        <h2 className="summary__title">{read.title ? <Text {...read.title} /> : summary.withoutTitle}</h2>
        {read.category && (
          <p className="summary__kind">
            <Text {...read.category} />
          </p>
        )}
        {read.description && (
          <p className="summary__text">
            <Text {...read.description} />
          </p>
        )}
        {read.holder && (
          <p className="summary__person">
            <span>{mark ? summary.personSaid : summary.person}</span>
            <strong>
              <Text {...read.holder} />
            </strong>
          </p>
        )}
        {children && essentials}
      </div>
      {children || essentials}
    </div>
  )
}

/** Only the number, if it is one of the European framework: everybody asks of how many. */
function Level({ level }: { level: Value }) {
  const { summary } = useWords()
  const number = level.kind === 'concept' && /\/eqf\/([1-8])$/.exec(level.href ?? '')?.[1]
  if (!number) return <ValueView value={level} />
  return (
    <>
      {number} <small>{summary.levelNote}</small>
    </>
  )
}
