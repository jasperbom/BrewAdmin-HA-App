// De eerste lading mislukt: de server antwoordt met een 502 (de proxy van Home
// Assistant, de addon start nog) of is niet te bereiken.
//
// Tot 1.13.62 telde zo'n key als geladen: de app toonde een lege administratie
// met een groene stip, de migraties draaiden op lege data, en wie iets toevoegde
// raakte dat kwijt bij het eerste conflict (geen ijkpunt om samen te voegen).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Eigen nep-React: hier draait `useEffect` wél (de eerste lading), en de staten
// overleven een `resetModules`.
const staten = vi.hoisted(() => [] as {waarde: any}[])
vi.mock('react', () => ({
  useState: (init: any) => {
    const cel = {waarde: typeof init === 'function' ? init() : init}
    staten.push(cel)
    return [cel.waarde, (u: any) => { cel.waarde = typeof u === 'function' ? u(cel.waarde) : u }]
  },
  useRef: (v: any) => ({current: v}),
  useEffect: (f: () => void) => { f() },
}))

import { NepServer, geheugenOpslag, Verzoek } from './syncNep'

let server: NepServer
let api: typeof import('../api')
let meldingen: string[]

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  server = new NepServer()
  meldingen = []
  vi.stubGlobal('fetch', server.fetch)
  vi.stubGlobal('localStorage', geheugenOpslag())
  vi.stubGlobal('alert', (m: string) => { meldingen.push(m) })
  api = await import('../api')
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

const haak = (key: string) => {
  const [, save, refresh] = api.useStore(key, [])
  const cel = staten[staten.length - 1]
  return {save, refresh, lees: () => cel.waarde as any[]}
}
const loop = (ms: number) => vi.advanceTimersByTimeAsync(ms)

describe('mislukte eerste lading', () => {
  it('telt niet als geladen, en laadt vanzelf zodra de server er is', async () => {
    server.zet('klanten', [{id: 1, naam: 'Jansen'}])
    let weg = true
    server.netwerkFout = () => weg
    const h = haak('klanten')
    await loop(100)
    expect(api._fetchedKeys.has('klanten')).toBe(false)
    expect(api._serverReachable).toBe(false)
    weg = false
    await loop(3_000)
    expect(api._fetchedKeys.has('klanten')).toBe(true)
    expect(api._serverReachable).toBe(true)
    expect(h.lees()).toEqual([{id: 1, naam: 'Jansen'}])
  })

  it('een 502 van de proxy is geen bereikbare server', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Bad Gateway', {status: 502})))
    haak('klanten')
    await loop(100)
    expect(api._fetchedKeys.has('klanten')).toBe(false)
    expect(api._serverReachable).toBe(false)
  })

  it('een key die de server niet kent (404) is wél geladen', async () => {
    haak('klanten')
    await loop(100)
    expect(api._fetchedKeys.has('klanten')).toBe(true)
    expect(server.lees('klanten')).toEqual([])
  })

  it('wat er intussen is toegevoegd komt er bij, niets verdwijnt', async () => {
    server.zet('klanten', [{id: 1, naam: 'Jansen'}])
    localStorage.setItem('craftery_klanten', JSON.stringify([{id: 1, naam: 'Jansen'}]))
    let weg = true
    server.netwerkFout = () => weg
    const h = haak('klanten')
    await loop(100)
    weg = false
    h.save((p: any[]) => [...p, {id: 2, naam: 'De Vries'}])
    await loop(20_000)
    expect(server.lees('klanten')).toEqual([{id: 1, naam: 'Jansen'}, {id: 2, naam: 'De Vries'}])
    expect(h.lees()).toEqual([{id: 1, naam: 'Jansen'}, {id: 2, naam: 'De Vries'}])
    expect(meldingen).toEqual([])
  })
})

describe('herladen na een geweigerde save', () => {
  it('gooit een wijziging van tijdens het herladen niet weg', async () => {
    server.zet('lijst', [{id: 1}])
    const h = haak('lijst')
    await loop(100)
    // De save van record 2 wordt geweigerd; het herladen blijft hangen.
    let los: () => void = () => {}
    server.kapot.add('lijst')
    server.verboden.add('lijst')
    server.wacht = (v: Verzoek) => v.methode === 'GET' ? new Promise<void>(r => { los = r }) : undefined
    h.save((p: any[]) => [...p, {id: 2}])
    await loop(10)
    server.kapot.clear(); server.verboden.clear()
    h.save((p: any[]) => [...p.filter(r => r.id !== 2), {id: 3}])
    await loop(10)
    expect(server.lees('lijst')).toEqual([{id: 1}, {id: 3}])
    // Nu komt het oude antwoord (van vóór record 3) alsnog binnen.
    const oud = server.lees
    server.lees = () => [{id: 1}]
    los(); server.wacht = null
    await loop(10)
    server.lees = oud
    expect(h.lees()).toEqual([{id: 1}, {id: 3}])
    h.save((p: any[]) => [...p, {id: 4}])
    await loop(10)
    expect(server.lees('lijst')).toEqual([{id: 1}, {id: 3}, {id: 4}])
  })
})

describe('de pagina sluit binnen de terugweg', () => {
  it('stuurt de hele handeling in één kleine commit, met alleen de gewijzigde records', async () => {
    const veel = Array.from({length: 500}, (_, i) => ({id: i + 1, tekst: 'x'.repeat(200)}))
    server.zet('journaal', veel)
    server.zet('btw_aangiftes', [])
    const j = haak('journaal'); await loop(50)
    const b = haak('btw_aangiftes'); await loop(50)
    const echt = vi.fn(async (_u: any, _i?: any) => new Response('{}', {status: 200}))
    vi.stubGlobal('fetch', echt)
    j.save((p: any[]) => [...p, {id: 900, tekst: 'BTW'}])
    b.save((p: any[]) => [...p, {id: 1, periodeKey: '2026-Q3'}])
    api.verzendBijSluiten()
    expect(echt).toHaveBeenCalledTimes(1)
    const [url, init] = echt.mock.calls[0]
    expect(String(url)).toContain('api/commit')
    expect(init.keepalive).toBe(true)
    const body = JSON.parse(init.body)
    expect(body.data).toEqual({})
    expect(body.deltas.journaal).toEqual({upsert: [{id: 900, tekst: 'BTW'}], delete: []})
    expect(body.deltas.btw_aangiftes.upsert).toHaveLength(1)
    expect(body.versions).toEqual({journaal: server.versie('journaal'), btw_aangiftes: server.versie('btw_aangiftes')})
  })

  it('doet niets als er niets klaarstaat', () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    api.verzendBijSluiten()
    expect(f).not.toHaveBeenCalled()
  })
})
