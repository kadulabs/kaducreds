import type { Mistake } from '../data/mistakes.ts'
import type { DiplomaContent } from '../diploma/diploma.ts'
import { KaducredsError } from '../errors.ts'
import type { Design } from './design.ts'

export interface DiplomaToReview {
  /** Whose it is, by its identifier. */
  name: string
  /** One for each language. */
  contents: readonly DiplomaContent[]
}
type Diplomas = Iterable<DiplomaToReview> | AsyncIterable<DiplomaToReview>

/** What is wrong in some diplomas, and what has no effect. What happens in many of them is said once, with which ones they are. */
export async function gatherMistakes(
  design: Design,
  diplomas: Diplomas,
): Promise<{ mistakes: Mistake[]; notes: Mistake[] }> {
  const [wrong, idle] = [new Gathered(), new Gathered()]
  let total = 0
  for await (const { name, contents } of diplomas) {
    total++
    for (const content of contents) {
      const { mistakes, notes } = await design.lay(content)
      wrong.add(mistakes, name)
      idle.add(notes, name)
    }
  }
  return { mistakes: wrong.all(total), notes: idle.all(total) }
}

class Gathered {
  readonly #found = new Map<string, { mistake: Mistake; names: Set<string> }>()

  add(mistakes: readonly Mistake[], name: string): void {
    for (const mistake of mistakes) {
      const key = JSON.stringify(mistake)
      const known = this.#found.get(key) ?? { mistake, names: new Set() }
      known.names.add(name)
      this.#found.set(key, known)
    }
  }

  all(total: number): Mistake[] {
    return [...this.#found.values()].map(({ mistake, names }) =>
      names.size === total ? mistake : { ...mistake, diplomas: [...names] },
    )
  }
}

/** Look at all of them before using any: a credential that is sealed cannot be corrected. If something is wrong, an error `design-wrong`. */
export async function reviewDiplomas(design: Design, diplomas: Diplomas): Promise<void> {
  const { mistakes } = await gatherMistakes(design, diplomas)
  if (mistakes.length > 0) throw new KaducredsError('design-wrong', { file: design.file, mistakes })
}
