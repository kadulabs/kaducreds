import { useWords } from './language.tsx'

export function Checking({ file, onCancel }: { file: File; onCancel(): void }) {
  const { checking } = useWords()
  return (
    <div className="page">
      <section className="block checking" aria-labelledby="checking" aria-busy="true">
        <h1 id="checking">{checking.title}</h1>
        <p className="checking__file">{file.name}</p>
        <div className="checking__bar" role="progressbar" aria-labelledby="checking" />
        <div role="status">
          <p>{checking.usually}</p>
          <p className="checking__long">{checking.long}</p>
        </div>
        <button type="button" className="button" onClick={onCancel}>
          {checking.cancel}
        </button>
      </section>
    </div>
  )
}
