// Twee kleine weergaveregels voor de schil en de dashboards. Bewust hier en
// niet in een component: wat er wél en niet getoond wordt is een beslissing,
// en die hoort een test te hebben.

/** Chips die óók op de pagina van hun eigen batch blijven staan: een storing hoort op elk scherm. */
export const NU_ACTIEF_ALTIJD: readonly string[] = ['alarm', 'waarschuwing']

/**
 * De chips van "Nu actief" die op dit scherm iets toevoegen. Op de pagina van
 * een batch zegt een chip over díe batch ("Werfhop IPA · Primary gereed") niets
 * nieuws: de pagina toont hetzelfde en de knop zou naar het scherm leiden waar
 * je al bent. Een tankalarm of -waarschuwing blijft staan.
 */
export function nuActiefZichtbaar<T extends { soort: string, batchId?: number | null }>(
  chips: readonly T[] | null | undefined,
  openBatchId: number | null | undefined,
): T[] {
  const lijst = [...(chips || [])]
  if (openBatchId === null || openBatchId === undefined) return lijst
  return lijst.filter(c => c.batchId !== openBatchId || NU_ACTIEF_ALTIJD.includes(c.soort))
}

/** Zoveel aandachtspunten staan er op een telefoon standaard open. */
export const ATTENTIE_KORT = 3

/**
 * De aandachtspunten in twee delen: wat meteen zichtbaar is en wat achter
 * "nog n" zit. Op een telefoon duwde een lijst van zeven de tanks onder de
 * vouw. Regels: nooit een rood punt verbergen (een allergeen dat op het etiket
 * ontbreekt, een incident), en niet inklappen voor één enkel punt extra.
 */
export function attentieIngekort<T extends { kleur?: string }>(
  posten: readonly T[] | null | undefined,
  max: number = ATTENTIE_KORT,
): { zichtbaar: T[], rest: T[] } {
  const lijst = [...(posten || [])]
  const rood = lijst.filter(p => p.kleur === 'rood').length
  const grens = Math.max(max, rood)
  if (lijst.length <= grens + 1) return { zichtbaar: lijst, rest: [] }
  return { zichtbaar: lijst.slice(0, grens), rest: lijst.slice(grens) }
}
