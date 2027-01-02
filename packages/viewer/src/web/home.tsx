import { type ReactNode, useEffect, useRef, useState } from 'react'
import { MOST_BYTES } from '../api.ts'
import type { Problem } from './check.ts'
import { Icon, type IconName, SealedFile } from './icon.tsx'
import { useWords } from './language.tsx'
import type { Source } from './source.ts'
import type { Words } from './words/es.ts'

interface Failure {
  problem: Problem
  source: Source
}

interface HomeProps {
  institution: string | undefined
  problem: Failure | undefined
  /** They were checking one, and have cancelled it. */
  isBack: boolean | undefined
  onOpen(file: File): void
  onRetry(source: Source): void
}

const QUESTIONS: readonly IconName[] = ['seal', 'who', 'date']
/** Trying again with the same file can go better. */
const CAN_TRY_AGAIN: readonly Problem[] = ['address-failed', 'busy', 'failed', 'offline', 'too-long']

export function Home({ institution, problem, isBack, onOpen, onRetry }: HomeProps) {
  const words = useWords()
  const { home } = words
  return (
    <>
      <div className="home-intro">
        <h1>{home.title}</h1>
        <p>{home.lead}</p>
      </div>
      <div className="page">
        <div className="home">
          <section className="block drop" aria-label={home.choose}>
            {problem && <ProblemMessage failure={problem} onRetry={() => onRetry(problem.source)} />}
            <div className="drop__area">
              <SealedFile />
              <ChooseFile
                className="button button--primary button--large"
                isFocused={isBack}
                onChoose={onOpen}
              >
                {home.choose}
              </ChooseFile>
              <p className="drop__or">
                <span className="drop__mouse">
                  {home.drop}
                  <br />
                </span>
                {home.endsWith[0]}
                <strong>.jsonld</strong>
                {home.endsWith[1]}
                <strong>.json</strong>
              </p>
            </div>
            <p className="drop__privacy">
              <Icon name="lock" />
              <span>{home.privacy(institution)}</span>
            </p>
          </section>
          <section className="block" aria-labelledby="questions">
            <div className="block__head">
              <h2 className="block__title" id="questions">
                {home.checked}
              </h2>
            </div>
            <ol className="questions">
              {home.questions.map(({ title, text }, index) => (
                <li key={title}>
                  <Icon name={QUESTIONS[index]!} />
                  <h3>{title}</h3>
                  <p>{text}</p>
                </li>
              ))}
            </ol>
            <p className="home__note">
              <strong>{home.onlyPaper}</strong> {home.askForIt}
            </p>
          </section>
        </div>
      </div>
    </>
  )
}

function ProblemMessage({ failure, onRetry }: { failure: Failure; onRetry(): void }) {
  const words = useWords()
  const message = useRef<HTMLDivElement>(null)
  // Who does not see the screen has to know it, and who uses the keyboard goes on from here.
  useEffect(() => message.current?.focus(), [failure])
  const { title, text } = messageOf(failure, words)
  // If not, Orca only says the text, and not what has happened.
  const said = { 'aria-labelledby': 'problem', 'aria-describedby': 'problem-text' }
  return (
    <div className="drop__error" role="alert" tabIndex={-1} ref={message} {...said}>
      <Icon name="alert" />
      <div>
        <h2 id="problem">{title}</h2>
        <p id="problem-text">{text}</p>
        {CAN_TRY_AGAIN.includes(failure.problem) && (
          <button type="button" className="button" onClick={onRetry}>
            <Icon name="repeat" />
            {words.tryAgain}
          </button>
        )}
      </div>
    </div>
  )
}

function messageOf(
  { problem, source }: Failure,
  { problems, formats }: Words,
): { title: string; text: string } {
  const { name } = source
  switch (problem) {
    case 'not-json':
    case 'not-a-credential':
      return problems.notCredential(name)
    case 'too-big':
      return problems.tooBig(name, formats.megabytes(MOST_BYTES))
    case 'too-deep':
      return problems.tooDeep(name)
    case 'too-long':
      return problems.tooLong(name)
    case 'busy':
      return problems.busy()
    case 'offline':
      return problems.offline(name)
    case 'address-not-allowed':
      return problems.addressNotAllowed()
    case 'address-not-found':
      return problems.addressNotFound()
    case 'address-failed':
      return problems.addressFailed(name)
    default:
      return problems.failed(name)
  }
}

interface ChooseFileProps {
  className: string
  /** From the first moment. */
  isFocused?: boolean | undefined
  onChoose(file: File): void
  children: ReactNode
}

export function ChooseFile({ className, isFocused, onChoose, children }: ChooseFileProps) {
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (isFocused) button.current?.focus()
  }, [isFocused])
  return (
    <>
      <button type="button" className={className} ref={button} onClick={() => input.current?.click()}>
        {children}
      </button>
      {/* Without `accept`: in some telephones, a `.jsonld` could not be chosen. */}
      <input
        ref={input}
        type="file"
        hidden
        onChange={({ currentTarget }) => {
          const file = currentTarget.files?.[0]
          // To be able to choose the same one again.
          currentTarget.value = ''
          if (file) onChoose(file)
        }}
      />
    </>
  )
}

/** A file can be dropped in any place of the page. Without this, the browser would open it. */
export function DropAnywhere({ onDrop }: { onDrop(file: File): void }) {
  const { home } = useWords()
  const [isOver, setIsOver] = useState(false)
  useEffect(() => {
    const hasFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes('Files') ?? false
    const over = (event: DragEvent): void => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setIsOver(true)
    }
    const leave = (event: DragEvent): void => {
      // It has gone out of the window, and not only from one element to another.
      if (!event.relatedTarget) setIsOver(false)
    }
    const drop = (event: DragEvent): void => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setIsOver(false)
      const file = event.dataTransfer?.files[0]
      if (file) onDrop(file)
    }
    addEventListener('dragover', over)
    addEventListener('dragleave', leave)
    addEventListener('drop', drop)
    return () => {
      removeEventListener('dragover', over)
      removeEventListener('dragleave', leave)
      removeEventListener('drop', drop)
    }
  }, [onDrop])
  if (!isOver) return null
  return (
    <div className="dropping">
      <p className="dropping__message">
        <SealedFile />
        <strong>{home.dropNow}</strong>
        <span>
          {home.endsWith[0]}.jsonld{home.endsWith[1]}.json
        </span>
      </p>
    </div>
  )
}
