import { useEffect, useRef, useState } from 'react'
import type { Part, ReadCredential } from '../reading/document.ts'
import { Icon } from './icon.tsx'
import { useWords } from './language.tsx'
import { PartName, PartView, SimplePart, isBranch } from './part.tsx'
import { Text } from './values.tsx'

const isAboutWho = ({ kind }: Part): boolean =>
  kind === 'person' || kind === 'issuer' || kind === 'credential'
const allOf = (parts: readonly Part[]): Part[] =>
  parts.flatMap((part) => [part, ...allOf(part.parts.filter(isBranch))])

/** Everything that the credential says. With parts, one each time; without them, all together. */
export function SaidBody({ read, watermark }: { read: ReadCredential; watermark: React.ReactNode }) {
  const claims = read.parts.filter((part) => !isAboutWho(part))
  const others = read.parts.filter(isAboutWho)
  const all = allOf([...claims, ...others])
  const [chosen, setChosen] = useState<string>()
  const body = useRef<HTMLDivElement>(null)
  // The page changes a lot when another part is chosen: who does not see it goes to its title.
  useEffect(() => {
    if (chosen) body.current?.querySelector<HTMLElement>('.part__title')?.focus()
  }, [chosen])

  const part = all.find(({ id }) => id === chosen) ?? all[0]
  if (!part) return null
  const viewOf = (one: Part) =>
    isAboutWho(one) ? (
      <SimplePart key={one.id} part={one} watermark={watermark} />
    ) : (
      <PartView key={one.id} part={one} watermark={watermark} onChoose={setChosen} />
    )
  const hasTree = claims.length > 1 || claims.some((claim) => claim.parts.some(isBranch))
  return (
    <div className="said__body" ref={body}>
      {hasTree ? (
        <>
          <Tree claims={claims} others={others} chosen={part} onChoose={setChosen} />
          {viewOf(part)}
        </>
      ) : (
        all.map(viewOf)
      )}
    </div>
  )
}

interface TreeProps {
  claims: readonly Part[]
  others: readonly Part[]
  chosen: Part
  onChoose(id: string): void
}

function Tree({ claims, others, chosen, onChoose }: TreeProps) {
  const { said } = useWords()
  // Only in a telephone: in a larger screen it is always open.
  const [isOpen, setIsOpen] = useState(false)
  const choose = (id: string): void => {
    setIsOpen(false)
    onChoose(id)
  }
  const branch = (part: Part, isInside = false) => (
    <li key={part.id}>
      <button
        type="button"
        className="parts__button"
        aria-current={part === chosen || undefined}
        onClick={() => choose(part.id)}
      >
        <span className="parts__name">
          <PartName part={part} />
        </span>
        {part.grade && (
          <span className="parts__grade">
            <span className="visually-hidden">{said.grade}: </span>
            {/* `9,3 / 10` does not fit, and what it is over is in the part. */}
            <Text {...part.grade} text={part.grade.text.split(' / ')[0]!} />
          </span>
        )}
        {part.name && (
          <small>
            {part.category ? <Text {...part.category} /> : isInside ? said.part : said.kinds[part.kind]}
          </small>
        )}
      </button>
      {part.parts.some(isBranch) && (
        <ul className="parts__list">{part.parts.filter(isBranch).map((one) => branch(one, true))}</ul>
      )}
    </li>
  )
  return (
    <nav className="parts" aria-label={said.parts}>
      <button
        type="button"
        className="parts__toggle"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
      >
        <span>
          <span>{said.seeing}</span>
          <strong>
            <PartName part={chosen} />
          </strong>
        </span>
        <Icon name="menu" />
      </button>
      <div className="parts__inside">
        <p className="parts__group">{said.whatFor}</p>
        <ul className="parts__list">{claims.map((claim) => branch(claim))}</ul>
        <p className="parts__group">{said.who}</p>
        <ul className="parts__list">{others.map((one) => branch(one))}</ul>
      </div>
    </nav>
  )
}
