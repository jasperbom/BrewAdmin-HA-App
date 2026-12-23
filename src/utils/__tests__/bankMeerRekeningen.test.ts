import { describe, it, expect } from 'vitest'
import { parseMT940, splitsMT940PerRekening, bouwBankImport, isDirectAfgerekend, koppelingenZonderInkoop, isPspTransactie } from '../bank'
import { autoKoppelImport } from '../bankImportKoppeling'
import { bankVoorstel } from '../bankVoorstel'
import { verkoopPrimaireActie, verkoopStand } from '../factuurTijdlijn'

const teller = () => { let i = 1; return () => i++ }
const TWEE = `:20:A
:25:NL11RABO0000000001
:28C:1
:60F:C261201EUR1000,00
:61:2612021202C50,00NTRFX
:86:/NAME/Klant A/REMI/bestelling 1/
:62F:C261202EUR1050,00
-
:20:B
:25:NL22RABO0000000002
:28C:1
:60F:C261201EUR9000,00
:61:2612021202D10,00NTRFX
:86:/NAME/Leverancier B/REMI/factuur 2/
:62F:C261202EUR8990,00
-`

describe('meer rekeningen in één MT940-bestand', () => {
  it('geeft elke rekening haar eigen transacties en saldo', () => {
    const delen = splitsMT940PerRekening(TWEE).map(parseMT940)
    expect(delen.map(d => [d.iban, d.beginsaldo, d.eindsaldo, d.transacties.length])).toEqual([
      ['NL11RABO0000000001', 1000, 1050, 1], ['NL22RABO0000000002', 9000, 8990, 1]])
  })
  it('laat een bestand met één rekening (ook meer dagafschriften) heel', () => {
    const een = TWEE.replace('NL22RABO0000000002', 'NL11RABO0000000001')
    expect(splitsMT940PerRekening(een)).toEqual([een])
    expect(splitsMT940PerRekening('')).toEqual([''])
  })
  it('twee dezelfde boekingen op twee rekeningen blijven twee transacties met een eigen sleutel', () => {
    const kosten = (iban: string) => parseMT940(`:20:A
:25:${iban}
:28C:1
:60F:C261201EUR100,00
:61:2612021202D9,95NTRFX
:86:/NAME/Bank/REMI/Kosten/
:62F:C261202EUR90,05
-`)
    const id = teller()
    const opties = {maakId: id, nu: '2026-12-22', bankSaldi: {}} as any
    const een = bouwBankImport(kosten('NL11RABO0000000001'), [], [], opties)
    const twee = bouwBankImport(kosten('NL22RABO0000000002'), een.nieuw, [een.afschrift], opties)
    expect(twee.nieuw).toHaveLength(1)
    expect(twee.nieuw[0].volgnr).not.toBe(een.nieuw[0].volgnr)
    // Opnieuw inlezen voegt niets dubbel toe.
    const weer = bouwBankImport(kosten('NL22RABO0000000002'), [...een.nieuw, ...twee.nieuw], [een.afschrift, twee.afschrift], opties)
    expect(weer.nieuw).toHaveLength(0)
  })
})

describe('MT940 van ING', () => {
  const tx = (regel86: string) => parseMT940(`:20:P1
:25:NL69INGB0123456789EUR
:28C:00001
:60F:C261201EUR1000,00
:61:2612021202C121,00NTRFEREF//26336110000001
/TRCD/00100/
:86:${regel86}
:62F:C261202EUR1121,00
-`).transacties[0]
  it('leest naam en omschrijving uit de codes, zonder USTD en NOTPROVIDED', () => {
    const t = tx('/EREF/NOTPROVIDED//CNTP/NL32INGB0000012345/INGBNL2A/Jansen Horeca///REMI/USTD//Factuur F2026-0044/')
    expect(t.tegenpartij).toBe('Jansen Horeca')
    expect(t.omschrijving).toContain('F2026-0044')
    expect(`${t.omschrijving} ${t.referentie}`).not.toMatch(/USTD|NOTPROVIDED/)
  })
  it('herkent een uitbetaling van Mollie', () => {
    expect(isPspTransactie(tx('/EREF/M1//CNTP/NL51DEUT0265262461/DEUTNL2A/MOLLIE///REMI/USTD//19463891.2609.02/'))).toBe(true)
  })
})

describe('contant of met pin betaald', () => {
  const f = {id: 7, bruto: 25, status: 'betaald', datum: '2026-12-08', betaald_datum: '2026-12-08', klant_naam: 'Balie', factuurnummer: 'F2026-0007'}
  const bij = [{datum: '2026-12-10', type: 'C', bedrag: 25, tegenpartij: 'P. de Vries', omschrijving: 'kerst', referentie: ''}]
  it('krijgt bij het inlezen geen bijschrijving van een ander', () => {
    expect(isDirectAfgerekend({...f, betaalwijze: 'contant'})).toBe(true)
    expect(isDirectAfgerekend(f)).toBe(false)
    expect(autoKoppelImport(bij, {verkoopFacturen: [{...f, betaalwijze: 'contant'}]} as any).koppelingen).toEqual({})
  })
  it('wint ook niet van een open factuur, en komt niet in het voorstel', () => {
    const open = {id: 8, bruto: 25, status: 'open', datum: '2026-12-08', klant_naam: 'Café De Kroeg', factuurnummer: 'F2026-0008'}
    const tx7 = [{...bij[0], omschrijving: 'F2026-0007 Balie'}]
    const k = (betaald: any) => Object.values(autoKoppelImport(tx7, {verkoopFacturen: [open, betaald]} as any).koppelingen)
    expect(k(f)).toEqual([{soort: 'verkoop', factuurId: 7}])
    expect(k({...f, betaalwijze: 'contant'})).toEqual([{soort: 'verkoop', factuurId: 8}])
    expect(k({...f, betaald_door_creditnota: 12})).toEqual([{soort: 'verkoop', factuurId: 8}])
    const stel = (x: any) => bankVoorstel(tx7[0] as any, {verkoopFacturen: [x]} as any)?.doelId
    expect(stel(f)).toBe(7)
    expect(stel({...f, betaalwijze: 'contant'})).toBeUndefined()
  })
  it('een inkoop die uit de kas is betaald krijgt geen afschrijving', () => {
    const ink = {id: 4, totaal_bruto: 25, status: 'betaald', datum: '2026-12-08', leverancier: 'Bouwmarkt', factuurnummer: 'B-1'}
    const af = [{...bij[0], type: 'D', omschrijving: 'B-1'}]
    const k = (x: any) => Object.values(autoKoppelImport(af, {inkoopFacturen: [x]} as any).koppelingen)
    expect(k(ink)).toEqual([{soort: 'inkoop', factuurId: 4}])
    expect(k({...ink, betaald_uit_kas: true})).toEqual([])
    expect(bankVoorstel(af[0] as any, {inkoopFacturen: [{...ink, betaald_uit_kas: true}]} as any)?.doelId).toBeUndefined()
  })
})

describe('koppelingenZonderInkoop — een inkoopfactuur wordt verwijderd', () => {
  it('haalt de koppeling weg, zodat de transactie weer te koppelen is', () => {
    expect(koppelingenZonderInkoop({a: {soort: 'inkoop', factuurId: 9}, b: {soort: 'verkoop', factuurId: 9}}, 9))
      .toEqual({b: {soort: 'verkoop', factuurId: 9}})
  })
  it('houdt bij een PSP-uitbetaling het kostenbedrag vast, alleen de kostenpost vervalt', () => {
    expect(koppelingenZonderInkoop({a: {soort: 'psp', factuurIds: [1], kostenFactuurId: 9}}, 9, 121))
      .toEqual({a: {soort: 'psp', factuurIds: [1], kostenCent: 121}})
  })
  it('geeft hetzelfde object terug als er niets aan hangt', () => {
    const k = {a: {soort: 'inkoop', factuurId: 8}}
    expect(koppelingenZonderInkoop(k, 9)).toBe(k)
  })
})

describe('te late factuur met een bijschrijving', () => {
  it('stelt "markeer betaald" voor in plaats van een herinnering', () => {
    const stand = verkoopStand({id: 1, status: 'open', datum: '2026-10-01', bruto: 100},
      {vandaagIso: '2026-12-22', klanten: [], breweryDetails: {betalingstermijn: 14}} as any)
    expect(stand.teLaat).toBe(true)
    expect(verkoopPrimaireActie(stand, true).soort).toBe('herinnering_mail')
    expect(verkoopPrimaireActie(stand, true, true)).toEqual({soort: 'betaald'})
  })
})
