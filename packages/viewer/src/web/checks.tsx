import type { ReactNode } from 'react'
import type { CheckedCredential } from '../api.ts'
import { CHECKS, type ShownState, checkText, stateOf } from './answer.ts'
import { Icon, type IconName } from './icon.tsx'
import { usePageLanguage, useWords } from './language.tsx'

const ICONS: Readonly<Record<ShownState, { icon: IconName; state: string; row?: string }>> = {
  ok: { icon: 'ok', state: 'ok' },
  failed: { icon: 'bad', state: 'bad', row: 'checks__bad' },
  unknown: { icon: 'unknown', state: 'unknown', row: 'checks__unknown' },
  info: { icon: 'info', state: 'info' },
}

interface ChecksProps {
  checked: CheckedCredential
  institution: string | undefined
}

/** Each thing that has been checked, also the ones that are right. */
export function CheckList({ checked, institution }: ChecksProps) {
  const words = useWords()
  const { problems } = checked.checks.format.details
  return (
    <>
      <ul className="checks">
        {CHECKS.map((name) => {
          const { icon, state, row } = ICONS[stateOf(checked, name)]
          return (
            <li key={name} className={row}>
              <h3>{words.checks.names[name]}</h3>
              <p className={`state state--${state}`}>
                <Icon name={icon} />
                {words.checks.states[stateOf(checked, name)]}
              </p>
              <p className="checks__text">{checkText(checked, name, words)}</p>
            </li>
          )
        })}
      </ul>
      {problems.length > 0 && (
        <Fold title={words.checks.problems(problems.length)}>
          <p className="soft">{words.checks.problemsNote}</p>
          <ul className="problems" lang="en">
            {problems.map((problem) => (
              <li key={JSON.stringify(problem)}>
                {problem.property && <strong>{problem.property}</strong>} {problem.message}{' '}
                {problem.node && <small>{problem.node}</small>}
              </li>
            ))}
          </ul>
        </Fold>
      )}
      <SealDetails checked={checked} institution={institution} />
    </>
  )
}

function Fold({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="fold">
      <summary>
        <Icon name="next" />
        {title}
      </summary>
      <div className="fold__body">{children}</div>
    </details>
  )
}

/** For who knows of seals. */
function SealDetails({ checked, institution }: ChecksProps) {
  const words = useWords()
  const { seal: labels, formats, said } = words
  const country = new Intl.DisplayNames([usePageLanguage()], { type: 'region' })
  const { state, code, details } = checked.checks.seal
  const { signer, sealedAt, claimedDate, timestamps = [], level, revocation, trust, qualification } = details
  if (!signer) return null

  const proof = timestamps.find(({ kind, trusted }) => kind === 'signature' && trusted)
  const rows: { label: string; values: ReactNode[] }[] = [
    {
      label: labels.signer,
      values: [signer.name, signer.organization && <small>{signer.organization}</small>],
    },
    { label: labels.identifier, values: [signer.organizationId] },
    { label: labels.certificateIssuer, values: [details.certificateIssuer] },
    {
      label: labels.certificateDates,
      values: [said.period(details.certificateValidFrom, details.certificateValidUntil)],
    },
    {
      label: labels.revocation,
      values: [
        revocation?.revokedSince
          ? labels.revokedSince(revocation.revokedSince)
          : revocation
            ? labels.notRevoked(revocation.date)
            : labels.revocationUnknown,
        revocation?.embedded && <small>{labels.embedded}</small>,
      ],
    },
    {
      label: labels.sealedAt,
      values: [sealedAt ? formats.moment(sealedAt, true) : claimedDate && labels.claimedDate(claimedDate)],
    },
    { label: labels.provenBy, values: [proof?.service] },
    { label: labels.level, values: [level, level && <small>{labels.levels[level]}</small>] },
    {
      label: labels.trust,
      values: [
        trust?.kind === 'european-list'
          ? labels.byList(trust.provider, country.of(trust.country) ?? trust.country)
          : trust
            ? labels.byConfiguration(institution)
            : code === 'lists-unavailable'
              ? labels.trustUnknown
              : labels.noTrust,
        trust?.kind === 'configuration' && <small>{labels.notInLists}</small>,
        trust?.kind === 'european-list' && qualification?.qualified && <small>{labels.qualified}</small>,
      ],
    },
    // In English, as the program says it: it is for who has to solve it.
    { label: labels.reason, values: [state !== 'ok' && details.reason && <small>{details.reason}</small>] },
  ]
  return (
    <Fold title={labels.title}>
      <dl className="rows rows--wide">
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
    </Fold>
  )
}
