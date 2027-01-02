import { useEffect, useRef, useState } from 'react'
import type { Mark, Result } from './answer.ts'
import { Icon } from './icon.tsx'
import { useWords } from './language.tsx'
import { Stamp } from './marks.tsx'

interface DiplomaProps {
  pages: readonly string[]
  result: Result
  mark: Mark | undefined
  /** Why it has a mark, for who looks only at the page in large. */
  reason: string | undefined
}

export function Diploma({ pages, result, mark, reason }: DiplomaProps) {
  const { diploma } = useWords()
  const [page, setPage] = useState(0)
  const [isLarge, setIsLarge] = useState(false)
  const alternative = diploma.alternative[result]
  return (
    <div className="diploma">
      <button type="button" className="diploma__page" onClick={() => setIsLarge(true)}>
        <span className="diploma__sheet">
          <img src={pages[page]} alt={alternative(page + 1)} />
          {mark && <Stamp />}
        </span>
        <span className="diploma__large">
          <Icon name="full" />
          {diploma.large}
        </span>
      </button>
      {pages.length > 1 && (
        <div className="diploma__foot">
          <ul className="diploma__thumbs">
            {pages.map((source, index) => (
              // The pages do not change of place.
              // oxlint-disable-next-line react/no-array-index-key
              <li key={index}>
                <button
                  type="button"
                  aria-label={diploma.page(index + 1)}
                  aria-current={index === page || undefined}
                  onClick={() => setPage(index)}
                >
                  <img src={source} alt="" />
                  {mark && <Stamp />}
                </button>
              </li>
            ))}
          </ul>
          <p className="diploma__count">{diploma.pageOf(page + 1, pages.length)}</p>
        </div>
      )}
      {isLarge && (
        <Large
          pages={pages}
          page={page}
          result={result}
          mark={mark}
          reason={reason}
          onPage={setPage}
          onClose={() => setIsLarge(false)}
        />
      )}
    </div>
  )
}

interface LargeProps extends DiplomaProps {
  page: number
  onPage(page: number): void
  onClose(): void
}

function Large({ pages, page, result, mark, reason, onPage, onClose }: LargeProps) {
  const words = useWords()
  const { diploma } = words
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])
  const move = (step: number): void => {
    if (pages[page + step]) onPage(page + step)
  }
  return (
    <dialog
      ref={dialog}
      className={`large ${mark ? `large--${mark === 'rejected' ? 'invalid' : 'unknown'}` : ''}`.trim()}
      aria-labelledby="large"
      onClose={onClose}
      onKeyDown={({ key }) => {
        if (key === 'ArrowLeft') move(-1)
        if (key === 'ArrowRight') move(1)
      }}
    >
      <div className="large__head">
        <h2 id="large" aria-live="polite">
          {diploma.pageOf(page + 1, pages.length)}
        </h2>
        {pages.length > 1 && (
          // With `disabled` they would lose the focus in the last page, and the arrows of the keyboard would do nothing.
          <>
            <button
              type="button"
              className="button large__step"
              aria-disabled={page === 0}
              onClick={() => move(-1)}
            >
              <Icon name="back" />
              <span>{diploma.previous}</span>
            </button>
            <button
              type="button"
              className="button large__step"
              aria-disabled={page === pages.length - 1}
              onClick={() => move(1)}
            >
              <span>{diploma.next}</span>
              <Icon name="next" />
            </button>
          </>
        )}
        <button type="button" className="button" onClick={onClose}>
          <Icon name="close" />
          {diploma.close}
        </button>
      </div>
      {mark && (
        <p className="large__state">
          <Icon name={mark === 'rejected' ? 'cross' : 'unknown'} />
          {[words.verdict[mark], reason].filter(Boolean).join('. ')}.
        </p>
      )}
      <div className="large__page">
        <div className="diploma__sheet">
          <img src={pages[page]} alt={diploma.alternative[result](page + 1)} />
          {mark && <Stamp />}
        </div>
      </div>
    </dialog>
  )
}

interface PaperProps extends Omit<DiplomaProps, 'reason'> {
  at: string
  institution: string | undefined
}

/** Only on paper: each page of the diploma in its own sheet, with what is known of it. */
export function Paper({ pages, result, mark, at, institution }: PaperProps) {
  const { diploma } = useWords()
  return (
    <div className="paper" aria-hidden="true">
      {pages.map((source, index) => (
        // oxlint-disable-next-line react/no-array-index-key
        <PaperSheet key={index} source={source} hasStamp={mark !== undefined}>
          <Icon name={mark === 'rejected' ? 'cross' : mark ? 'unknown' : 'info'} />
          <span>
            {mark && <strong>{diploma.stampOnPaper[mark]}</strong>}{' '}
            {diploma.onPaper[result](at, institution ? diploma.at(institution) : '')}
          </span>
        </PaperSheet>
      ))}
    </div>
  )
}

function PaperSheet(props: { source: string; hasStamp: boolean; children: React.ReactNode }) {
  const [sense, setSense] = useState('landscape')
  return (
    <div className={`paper__sheet paper__sheet--${sense}`}>
      <p className="paper__state">{props.children}</p>
      <div className="diploma__sheet">
        <img
          src={props.source}
          alt=""
          onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) =>
            setSense(naturalWidth < naturalHeight ? 'portrait' : 'landscape')
          }
        />
        {props.hasStamp && <Stamp />}
      </div>
    </div>
  )
}
