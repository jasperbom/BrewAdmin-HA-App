import { describe, it, expect } from 'vitest'
import { importeerWcOrders, verwijderDubbeleWcOrders } from '../wcOrderImport'
import { resolveKlantSnapshot, findKlantVoorOrder } from '../klant'
import { wcVerzendAdres, metVerzendadres, verzendAdresTekst } from '../adres'
import { wcVoorraadVoorArtikel, vergeetGepushteVoorraad } from '../wcVoorraad'
import { bouwPakbonContext } from '../pakbonTemplate'
import { klantRegels } from '../factuurTemplate'

const order = (extra: any = {}): any => ({
  id: 3301, number: '3301', status: 'processing', date_created: '2026-12-22T10:00:00', date_paid: '2026-12-22T10:01:00',
  billing: {first_name: 'Jan', last_name: 'Jansen', email: 'jan@voorbeeld.nl', address_1: 'Nieuwstraat 5', postcode: '2000BB', city: 'Haarlem'},
  shipping: {first_name: 'Opa', last_name: 'Jansen', address_1: 'Cadeaulaan 9', postcode: '3000CC', city: 'Utrecht'},
  line_items: [], shipping_lines: [{method_id: 'flat_rate', method_title: 'Bezorgen', total: '0'}], fee_lines: [], meta_data: [], ...extra})
const importeer = async (o: any, klanten: any[] = [], bestellingen: any[] = []) =>
  importeerWcOrders({wcGet: async (p: string) => p.startsWith('orders?') ? [o] : [], refs: {}, bestellingen, klanten,
    wcCreds: {storeUrl: 'https://winkel.voorbeeld'}, t: (k: string) => k, bestellingPicks: []} as any)

describe('klantkaart en webshoporder', () => {
  const kaart = {id: 1, naam: 'Jan Jansen', email: 'jan@voorbeeld.nl', straat: 'Oudeweg', huisnummer: '1', postcode: '9000ZZ', stad: 'Groningen', telefoon: '06'}
  it('een verhuisde klant krijgt zijn pakket op het adres van de bestelling', async () => {
    const b = (await importeer(order(), [kaart])).nieuw[0]
    expect(b.klant_id).toBe(1)
    expect(resolveKlantSnapshot(b, [kaart])).toMatchObject({klant_straat: 'Nieuwstraat', klant_huisnummer: '5', klant_postcode: '2000BB', klant_stad: 'Haarlem', klant_telefoon: '06'})
  })
  it('een order zonder adres volgt de kaart nog steeds, net als een eigen bestelling', () => {
    expect(resolveKlantSnapshot({wc_order_id: 1, klant_id: 1}, [kaart])).toMatchObject({klant_straat: 'Oudeweg', klant_postcode: '9000ZZ'})
    expect(resolveKlantSnapshot({klant_id: 1, klant_straat: 'X', klant_postcode: '1'}, [kaart])).toMatchObject({klant_straat: 'Oudeweg', klant_postcode: '9000ZZ'})
  })
  it('een naamgenoot met een ander e-mailadres is een andere klant', () => {
    const o = {klant_naam: 'Jan Jansen', klant_email: 'andere.jan@voorbeeld.nl'}
    expect(findKlantVoorOrder(o, [kaart])).toBeFalsy()
    expect(findKlantVoorOrder(o, [{...kaart, email: ''}])).toMatchObject({id: 1})
    expect(findKlantVoorOrder({klant_naam: 'Jan Jansen'}, [kaart])).toMatchObject({id: 1})
  })
})

describe('afwijkend verzendadres', () => {
  const opa = {naam: 'Opa Jansen', straat: 'Cadeaulaan', huisnummer: '9', postcode: '3000CC', stad: 'Utrecht'}
  it('komt op de bestelling en de pakbon, de factuur houdt het factuuradres', async () => {
    const b = (await importeer(order())).nieuw[0]
    expect(b.verzend_adres).toEqual(opa)
    expect(b.klant_straat).toBe('Nieuwstraat')
    const pakbon: any = bouwPakbonContext({order: b, picks: [], afvullingen: [], batches: [], brewery: {}, appName: 'B'} as any)
    expect([pakbon.klant_titel, ...pakbon.klant_adres.map((r: any) => r.regel)].join(' ')).toContain('Cadeaulaan 9')
    expect([klantRegels(b).titel, ...klantRegels(b).rest].join(' ')).toContain('Nieuwstraat 5')
    expect(verzendAdresTekst(b.verzend_adres)).toBe('Opa Jansen, Cadeaulaan 9, 3000CC Utrecht')
  })
  it('komt ook op een order die we al hadden, één keer', async () => {
    const b = {...(await importeer(order())).nieuw[0], verzend_adres: undefined}
    const upd = (await importeer(order(), [], [b])).updates[b.id]
    expect(upd).toEqual({verzend_adres: opa})
    expect((await importeer(order(), [], [{...b, ...upd}])).updates).toEqual({})
  })
  it('niet bij afhalen, en niet als het alleen anders geschreven is', async () => {
    expect((await importeer(order({shipping_lines: [{method_id: 'local_pickup', method_title: 'Afhalen', total: '0'}]}))).nieuw[0].verzend_adres).toBeUndefined()
    expect(wcVerzendAdres(order({shipping: {address_1: 'nieuwstraat  5', postcode: '2000 bb', city: 'Haarlem'}}))).toBeNull()
    expect(wcVerzendAdres(order({shipping: {}}))).toBeNull()
    const zonder = {klant_straat: 'A'}
    expect(metVerzendadres(zonder)).toBe(zonder)
  })
})

describe('dubbele webshoporder', () => {
  it('ruimt ook een dubbel op dat alleen de automatische bevestiging kreeg, en onthoudt die mail', () => {
    const uit = verwijderDubbeleWcOrders([
      {id: 1, wc_order_id: 9, status: 'nieuw'}, {id: 2, wc_order_id: 9, status: 'bevestigd', mails_verstuurd: {bestelling: '2026-12-22'}}], [])!
    expect(uit.verwijderd.map((b: any) => b.id)).toEqual([2])
    expect(uit.lijst).toEqual([{id: 1, wc_order_id: 9, status: 'bevestigd', mails_verstuurd: {bestelling: '2026-12-22'}}])
  })
  it('laat een dubbel staan waar al iets mee gebeurd is', () => {
    const b = [{id: 1, wc_order_id: 9, status: 'nieuw'}, {id: 2, wc_order_id: 9, status: 'bevestigd'}]
    expect(verwijderDubbeleWcOrders(b, [{bestelling_id: 2}])).toBeNull()
  })
})

describe('voorraad voor de webshop', () => {
  const vp = [{id: 10, naam: 'Fles 33cl', type: 'fles'}, {id: 11, naam: 'Fles 75cl', type: 'fles'}]
  const ctx = (av: any[], pa: any[]): any => ({afvullingen: av, batches: [], verpakkingen: vp, reserveringen: [],
    beschikbaar: (a: any) => a.hoeveelheid, skuData: {producten: [{id: 1, naam: 'Blond'}], productArtikelen: pa}})
  const art = (sku: string, vpId: any) => ({id: 5, product_id: 1, _product_id: 1, verpakking_id: vpId, verpakking_type: 'fles', artikelnummer: sku})
  it('zonder artikelnummer op de afvulling telt 75 cl niet mee bij 33 cl', () => {
    const av = [{id: 1, product_id: 1, verpakking_id: 10, verpakking_type: 'Fles 33cl', hoeveelheid: 200},
      {id: 2, product_id: 1, verpakking_id: 11, verpakking_type: 'Fles 75cl', hoeveelheid: 12}]
    const pa = [art('BL33', '10'), art('BL75', 11)]
    expect(pa.map(a => wcVoorraadVoorArtikel(a as any, ctx(av, pa)))).toEqual([200, 12])
  })
  it('een gewijzigd artikelnummer zet de voorraad niet op nul', () => {
    const pa = [art('BLO-33', 10)]
    expect(wcVoorraadVoorArtikel(pa[0] as any, ctx([{id: 1, product_id: 1, verpakking_id: 10, verpakking_type: 'Fles 33cl', artikel_sku: 'BL33', hoeveelheid: 50}], pa))).toBe(50)
  })
  it('vergeet de laatst gestuurde voorraad na een annulering in de winkel', () => {
    const lijst = [{artikelnummer: 'BL33', wc: {voorraad_gepusht: 48, voorraad_gepusht_op: 'x', naam: 'B'}}, {artikelnummer: 'TR33', wc: {voorraad_gepusht: 5}}]
    expect(vergeetGepushteVoorraad(lijst, new Set(['BL33']))).toEqual([{artikelnummer: 'BL33', wc: {naam: 'B'}}, lijst[1]])
    expect(vergeetGepushteVoorraad(lijst, new Set(['ZZ']))).toBe(lijst)
  })
})
