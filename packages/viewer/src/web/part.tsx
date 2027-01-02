import type { Part } from '../reading/document.ts'
import type { Field, Value } from '../reading/reader.ts'
import { useWords } from './language.tsx'
import { Day, Facts, Outcomes, Rows, Text, ValueView, isBrief, useLabel } from './values.tsx'

/** What goes in the tree: the rest is a section of the part that it explains. */
export const isBranch = ({ kind }: Part): boolean => kind === 'achievement' || kind === 'claim'

/** Short and about all of it. Each one has a place, in this order. */
const FACTS = [
  ['creditReceived', 'creditPoint'],
  ['workload', 'volumeOfLearning'],
  ['educationLevel', 'eqfLevel'],
  ['mode'],
  ['language'],
  ['thematicArea'],
  ['learningSetting'],
]
const MOST_IN_A_FACT = 2
const WEIGHT = /^\d+([.,]\d+)?\s?%$/

const without = (fields: readonly Field[], ...names: string[]): Field[] =>
  fields.filter(({ name }) => !names.includes(name))
const valuesOf = (fields: readonly Field[], name: string): Value[] =>
  fields.find((field) => field.name === name)?.values ?? []
/** The dates that are the one that is already said of the part. */
const withoutDate = (fields: readonly Field[], date: string | undefined): Field[] =>
  fields.filter(
    ({ name, values: [value] }) =>
      !(['dateIssued', 'awardingDate'].includes(name) && value?.kind === 'date' && value.date === date),
  )

interface PartViewProps {
  part: Part
  /** The drawing that is behind what cannot be trusted. */
  watermark: React.ReactNode
  onChoose(id: string): void
}

/** What was achieved, with how it was assessed and what was done. */
export function PartView({ part, watermark, onChoose }: PartViewProps) {
  const words = useWords()
  const label = useLabel()
  const { said } = words
  const kind = [part.category?.text ?? said.kinds[part.kind], part.code && said.code(part.code)]
  const facts: { label: string; value: React.ReactNode }[] = [
    ...(part.grade ? [{ label: said.grade, value: <Text {...part.grade} /> }] : []),
    ...(part.date ? [{ label: words.summary.date, value: <Day date={part.date} /> }] : []),
  ]
  let rest = withoutDate(without(part.fields, 'grade', 'description'), part.date)
  for (const names of FACTS) {
    const name = names.find((one) => valuesOf(rest, one).length > 0)
    if (!name) continue
    const values = valuesOf(rest, name)
    if (values.length > MOST_IN_A_FACT || !values.every(isBrief)) continue
    facts.push({
      label: label(name),
      value: values.map((value, index) => (
        <span key={JSON.stringify(value)}>
          {index > 0 && ', '}
          <ValueView value={value} />
        </span>
      )),
    })
    rest = without(rest, name)
  }
  const outcomes = valuesOf(rest, 'learningOutcome').filter((value) => value.kind === 'outcome')
  const hasOnlyOutcomes = outcomes.length === valuesOf(rest, 'learningOutcome').length
  if (hasOnlyOutcomes) rest = without(rest, 'learningOutcome')
  const branches = part.parts.filter(isBranch)
  const sections = (['assessment', 'activity', 'entitlement'] as const)
    .map((section) => ({ section, parts: part.parts.filter((one) => one.kind === section) }))
    .filter(({ parts }) => parts.length > 0)

  return (
    <section className="part" aria-labelledby={`${part.id}-title`}>
      {watermark}
      <div>
        <h3 className="part__title" id={`${part.id}-title`} tabIndex={-1}>
          {part.name ? <Text {...part.name} /> : said.kinds[part.kind]}
        </h3>
        <p className="part__kind">{kind.filter(Boolean).join(' · ')}</p>
        <Paragraphs values={valuesOf(part.fields, 'description')} />
      </div>
      <Facts facts={facts} />
      {branches.length > 0 && (
        <section className="part__section">
          <h4>{said.pieces}</h4>
          <Pieces parts={branches} onChoose={onChoose} />
        </section>
      )}
      {hasOnlyOutcomes && outcomes.length > 0 && (
        <section className="part__section">
          <h4>{said.learned}</h4>
          <Outcomes outcomes={outcomes} />
        </section>
      )}
      {sections.map(({ section, parts }) => (
        <section className="part__section" key={section}>
          <h4>{said.sections[section]}</h4>
          {parts.map((one) => (
            <Inside key={one.id} part={one} around={part} isAlone={parts.length === 1} />
          ))}
        </section>
      ))}
      {rest.length > 0 && (
        <section className="part__section">
          <h4>{said.more}</h4>
          <Rows fields={rest} />
        </section>
      )}
    </section>
  )
}

function Paragraphs({ values }: { values: readonly Value[] }) {
  return values.map((value) => (
    <p className="part__text" key={JSON.stringify(value)}>
      <ValueView value={value} />
    </p>
  ))
}

/** The parts of something, each one with its result. */
function Pieces({ parts, onChoose }: { parts: readonly Part[]; onChoose(id: string): void }) {
  const { said } = useWords()
  const { table } = said
  return (
    <table className="table">
      <thead>
        <tr>
          <th scope="col">{table.name}</th>
          <th scope="col" className="table__extra">
            {table.type}
          </th>
          <th scope="col" className="table__extra">
            {table.date}
          </th>
          <th scope="col" className="table__number">
            {table.credits}
          </th>
          <th scope="col" className="table__number">
            {table.grade}
          </th>
        </tr>
      </thead>
      <tbody>
        {parts.map((part) => (
          <tr key={part.id}>
            <th scope="row">
              <button type="button" className="table__link" onClick={() => onChoose(part.id)}>
                <PartName part={part} />
              </button>
            </th>
            <td className="table__extra">{part.category ? <Text {...part.category} /> : said.part}</td>
            <td className="table__extra">{part.date && <Day date={part.date} />}</td>
            <td className="table__number">{part.credits && <ValueView value={part.credits} />}</td>
            <td className="table__number">
              {part.grade && (
                <strong>
                  <Text {...part.grade} />
                </strong>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function PartName({ part }: { part: Part }) {
  const { said } = useWords()
  const name = part.short ?? part.name
  return name ? <Text {...name} /> : said.kinds[part.kind]
}

/** An assessment, an activity or a right, inside what it explains. */
function Inside({ part, around, isAlone }: { part: Part; around: Part; isAlone: boolean }) {
  const { said, activityDescription } = useWords()
  const isActivity = part.kind === 'activity'
  // The only assessment has the grade that is already said of all of it.
  const isSameGrade = isAlone && part.grade?.text === around.grade?.text
  const named: Field[] = part.name ? [{ name: 'title', values: [{ kind: 'text', ...part.name }] }] : []
  const fields = withoutDate(
    without(part.fields, ...(isActivity ? [] : ['description']), ...(isSameGrade ? ['grade'] : []), 'title'),
    around.date,
  )
  const titles = [...(isAlone ? named : []), ...part.fields.filter(({ name }) => name === 'title')]
  const title = titles.length > 0 ? [{ name: 'title', values: titles.flatMap(({ values }) => values) }] : []
  const tests = part.parts.map((one) => ({ part: one, ...resultOf(one, part) }))
  const hasTable = tests.length > 0 && tests.every(({ others }) => others.length === 0)
  return (
    <>
      {!isAlone && part.name && (
        <h5>
          <Text {...part.name} />
        </h5>
      )}
      {!isActivity && <Paragraphs values={valuesOf(part.fields, 'description')} />}
      {hasTable && (
        <table className="table">
          <thead>
            <tr>
              <th scope="col">{said.test}</th>
              {tests.some(({ weight }) => weight) && (
                <th scope="col" className="table__number">
                  {said.weight}
                </th>
              )}
              <th scope="col" className="table__number">
                {said.grade}
              </th>
            </tr>
          </thead>
          <tbody>
            {tests.map(({ part: test, weight }) => (
              <tr key={test.id}>
                <th scope="row">
                  <PartName part={test} />
                </th>
                {tests.some((one) => one.weight) && <td className="table__number">{weight}</td>}
                <td className="table__number">
                  {test.grade && (
                    <strong>
                      <Text {...test.grade} />
                    </strong>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Rows fields={[...fields, ...title]} labels={isActivity ? { description: activityDescription } : {}} />
      {!hasTable && part.parts.map((one) => <Inside key={one.id} part={one} around={part} isAlone={false} />)}
    </>
  )
}

/** How much a test counts, if it is the only thing that is said of it, besides its grade. */
function resultOf(test: Part, around: Part): { weight: string | undefined; others: readonly unknown[] } {
  const [scheme, ...schemes] = valuesOf(test.fields, 'gradingScheme')
  const name =
    scheme?.kind === 'group' ? scheme.name?.text : scheme?.kind === 'text' ? scheme.text : undefined
  const weight = schemes.length === 0 && name && WEIGHT.test(name) ? name : undefined
  const fields = withoutDate(without(test.fields, 'grade', ...(weight ? ['gradingScheme'] : [])), around.date)
  return { weight, others: [...fields, ...test.parts] }
}

/** Who has it, who issues it, or what the file says of itself. */
export function SimplePart({ part, watermark }: { part: Part; watermark: React.ReactNode }) {
  const { said } = useWords()
  const property = part.kind === 'person' ? 'fullName' : 'legalName'
  const name: Field[] = part.name ? [{ name: property, values: [{ kind: 'text', ...part.name }] }] : []
  return (
    <section className="part" aria-labelledby={`${part.id}-title`}>
      {watermark}
      <h3 className="part__title" id={`${part.id}-title`} tabIndex={-1}>
        {said.kinds[part.kind]}
      </h3>
      <Rows fields={[...name, ...part.fields]} />
    </section>
  )
}
