import type { ReactNode } from 'react'
import type { Written } from '../reading/languages.ts'
import type { Field, Value } from '../reading/reader.ts'
import { useWords } from './language.tsx'
import { briefly } from './words/format.ts'

/** A text of the credential. If it is in another language, who reads it aloud has to know it. */
export const Text = ({ text, language }: Written) => (language ? <span lang={language}>{text}</span> : text)

const capital = (text: string): string => text.charAt(0).toLocaleUpperCase() + text.slice(1)
const isEsco = (href: string | undefined): boolean => /^https?:\/\/data\.europa\.eu\/esco\//.test(href ?? '')

/** A property that nobody has given a name: `somethingNew` is «Something new». */
const inWords = (property: string): string =>
  capital(
    property.replaceAll(
      /([a-z\d])([A-Z])/g,
      (_, end: string, start: string) => `${end} ${start.toLowerCase()}`,
    ),
  )

export function useLabel(): (property: string) => string {
  const { properties } = useWords()
  return (property) => (Object.hasOwn(properties, property) ? properties[property]! : inWords(property))
}

export function Day({ date }: { date: string }) {
  const { formats } = useWords()
  return <time dateTime={date}>{formats.day(date)}</time>
}

/** What can be said in a line. */
export function isBrief(value: Value): boolean {
  return value.kind !== 'group' && value.kind !== 'outcome' && value.kind !== 'picture'
}

export function ValueView({ value }: { value: Value }) {
  const words = useWords()
  const label = useLabel()
  switch (value.kind) {
    case 'text':
      return (
        <>
          <Text {...value} />
          {value.detail && <small> {value.detail}</small>}
        </>
      )
    case 'concept':
      return <Text {...value} text={capital(value.text)} />
    case 'link':
      return <Link href={value.href}>{value.text.replace(/^https?:\/\/(.*?)\/?$/, '$1')}</Link>
    case 'date':
      return <Day date={value.date} />
    case 'period':
      return words.said.period(value.from, value.until)
    case 'boolean':
      return value.value ? words.said.yes : words.said.no
    case 'duration':
    case 'credits':
      return briefly(value, words.formats)
    case 'picture':
      return <img className="picture" src={value.source} alt={words.said.picture} />
    case 'outcome':
      return (
        <>
          <Text {...value.name} />
          {value.skills.length > 0 && <Tags skills={value.skills} />}
          <Rows fields={value.fields} />
        </>
      )
    case 'group': {
      const { name, fields } = value
      const [only, ...others] = fields
      // What something is, under its name.
      if (name && only?.name === 'description' && others.length === 0)
        return (
          <>
            <Text {...name} />
            {only.values.map((one) => (
              <small className="under" key={JSON.stringify(one)}>
                <ValueView value={one} />
              </small>
            ))}
          </>
        )
      return (
        <>
          {name && <Text {...name} />}
          <dl className="inside">
            {fields.map((field) => (
              <div key={field.name}>
                <dt>{label(field.name)}</dt>
                <Said values={field.values} />
              </div>
            ))}
          </dl>
        </>
      )
    }
  }
}

/** It is opened in another tab: the credential would be lost. */
function Link({
  href,
  className = 'link',
  children,
}: {
  href: string
  className?: string
  children: ReactNode
}) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer nofollow">
      {children}
    </a>
  )
}

/** The values of a property. Some words of a vocabulary are a list; some texts are paragraphs. */
function Said({ values }: { values: readonly Value[] }) {
  const { formats } = useWords()
  if (values.length > 1 && values.every(({ kind }) => kind === 'concept'))
    return <dd>{capital(formats.list(values.map((value) => (value as Written).text)))}</dd>
  return values.map((value) => (
    <dd key={JSON.stringify(value)}>
      <ValueView value={value} />
    </dd>
  ))
}

interface RowsProps {
  fields: readonly Field[]
  className?: string
  /** Other names for some of the properties. */
  labels?: Readonly<Record<string, string>>
}

export function Rows({ fields, className = 'rows', labels = {} }: RowsProps) {
  const label = useLabel()
  const { said } = useWords()
  if (fields.length === 0) return null
  return (
    <dl className={className}>
      {fields.map(({ name, values }) => (
        <div key={name}>
          <dt>{labels[name] ?? label(name)}</dt>
          <Said values={values} />
          {name === 'accreditation' && (
            <dd>
              <small>{said.notChecked}</small>
            </dd>
          )}
        </div>
      ))}
    </dl>
  )
}

/** Short values, with their name over each one. */
export function Facts({ facts }: { facts: readonly { label: string; value: ReactNode }[] }) {
  if (facts.length === 0) return null
  return (
    <dl className="facts">
      {facts.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** What is known to do, with its name in the European classification. */
export function Outcomes({ outcomes }: { outcomes: readonly Extract<Value, { kind: 'outcome' }>[] }) {
  const { said } = useWords()
  return (
    <>
      <ul className="outcomes">
        {outcomes.map((outcome) => (
          <li key={JSON.stringify(outcome)}>
            <p className="outcomes__code">
              {outcome.code && <strong>{outcome.code}</strong>}{' '}
              {outcome.type && <span>{capital(outcome.type)}</span>}
            </p>
            <div>
              <p>
                <Text {...outcome.name} />
              </p>
              <Rows fields={outcome.fields} />
            </div>
            {outcome.skills.length > 0 && <Tags skills={outcome.skills} />}
          </li>
        ))}
      </ul>
      {outcomes.some(({ skills }) =>
        skills.some((skill) => skill.kind === 'concept' && isEsco(skill.href)),
      ) && <p className="part__note">{said.aboutEsco}</p>}
    </>
  )
}

function Tags({ skills }: { skills: readonly Value[] }) {
  const { said } = useWords()
  const areOfEsco = skills.every((skill) => skill.kind === 'concept' && isEsco(skill.href))
  return (
    <ul className="tags" aria-label={areOfEsco ? said.inEsco : undefined}>
      {skills.map((skill) => (
        <li key={JSON.stringify(skill)}>
          {skill.kind === 'concept' && skill.href ? (
            <Link className="tag" href={skill.href}>
              <Text {...skill} />
            </Link>
          ) : (
            <span className="tag">
              <ValueView value={skill} />
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
