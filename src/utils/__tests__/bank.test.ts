import { describe, it, expect } from 'vitest'
import {
  parseMT940, scoreMatch, besteMatch, saldoControle, mt940Richting, gekoppeldeFactuurIds,
  isPspTransactie, zoekPspCombinatie, pspKandidaten, isBelastingdienstTransactie,
  txKey, bouwBankImport, herstelKoppelingVlaggen, isLeegMt940,
} from '../bank'
import { autoKoppelImport } from '../bankImportKoppeling'

const MT940_FIXTURE = [
  ':20:940S260716',
  ':25:NL91ABNA0417164300',
  ':28C:136/1',
  ':60F:C260710EUR1003,58',
  ':61:2607120712C25,00NTRFNONREF//REF123',
  ':86:/TRTP/SEPA OVERBOEKING/IBAN/NL00BANK0000000001/NAME/Bar Beta/REMI/Betaling F2026-0011',
  ':61:2607140714D54,50NTRFNONREF',
  ':86:NAAM: Mouterij Dingemans  OMSCHRIJVING: INK-77  KENMERK: X1',
  ':62F:C260714EUR974,08',
].join('\n')

describe('parseMT940', () => {
  it('een datum in het volgende jaar is deze eeuw, niet 19xx', () => {
    // Afschrift van 31 december met een valutadatum van 2 januari, ingelezen vóór de jaarwissel.
    const jaar = new Date().getFullYear()
    const nu = String(jaar % 100).padStart(2, '0')
    const straks = String((jaar + 1) % 100).padStart(2, '0')
    const p = parseMT940([
      ':20:STMT', ':25:NL00BANK0123456789', ':28C:00001',
      `:60F:C${nu}1230EUR1000,00`,
      `:61:${straks}01021231C50,00NTRFNONREF`, ':86:/NAME/Klant A/REMI/F2026-0001',
      `:62F:C${nu}1231EUR1050,00`, '-',
    ].join('\r\n'))
    expect(p.transacties[0].datum.startsWith('20')).toBe(true)
    expect(p.transacties[0].datum.slice(0, 4)).not.toBe(String(1900 + ((jaar + 1) % 100)))
  })

  const r = parseMT940(MT940_FIXTURE)

  it('leest kopvelden en saldi', () => {
    expect(r.iban).toBe('NL91ABNA0417164300')
    expect(r.afschriftNr).toBe('136/1')
    expect(r.beginsaldo).toBe(1003.58)
    expect(r.eindsaldo).toBe(974.08)
  })
  it('parseert transacties met datum, richting en bedrag', () => {
    expect(r.transacties).toHaveLength(2)
    expect(r.transacties[0]).toMatchObject({datum: '2026-07-12', type: 'C', bedrag: 25, referentie: 'REF123'})
    expect(r.transacties[1]).toMatchObject({datum: '2026-07-14', type: 'D', bedrag: 54.5})
  })
  it('parseert SEPA-gestructureerde én ABN-plain-text :86:-velden', () => {
    expect(r.transacties[0].tegenpartij).toBe('Bar Beta')
    expect(r.transacties[0].omschrijving).toBe('Betaling F2026-0011')
    expect(r.transacties[1].tegenpartij).toBe('Mouterij Dingemans')
    expect(r.transacties[1].omschrijving).toBe('INK-77')
  })
  it('debet-beginsaldo wordt negatief', () => {
    const d = parseMT940(':60F:D260101EUR100,00\n:62F:D260131EUR50,00')
    expect(d.beginsaldo).toBe(-100)
    expect(d.eindsaldo).toBe(-50)
  })

  describe('terugboekingen en korte bedragen (SWIFT)', () => {
    const afschrift = parseMT940([
      ':25:NL91ABNA0417164300',
      ':60F:C260501EUR1000,00',
      ':61:2605010501C50,00NTRFNONREF',
      ':86:/NAME/Klant A/REMI/F2026-0001',
      ':61:2605020502D100,NTRFNONREF',
      ':86:/NAME/Verhuurder/REMI/huur',
      ':61:2605030503C12,5NTRFNONREF',
      ':86:/NAME/Klant B/REMI/fooi',
      ':61:2605040504RD25,00NTRFNONREF',
      ':86:/NAME/Energie BV/REMI/storno incasso',
      ':61:2605050505RC30,00NTRFNONREF',
      ':86:/NAME/Klant C/REMI/storno bijschrijving',
      ':61:2605060506DR12,50NTRFNONREF',
      ':86:/NAME/Bank/REMI/kosten',
      ':62F:C260506EUR945,00',
    ].join('\n'))
    const tx = afschrift.transacties

    it('leest alle zes transacties', () => {
      expect(tx).toHaveLength(6)
      expect(afschrift.overgeslagen).toBe(0)
    })
    it('bedrag zonder of met één decimaal', () => {
      expect(tx[1]).toMatchObject({type: 'D', bedrag: 100})
      expect(tx[2]).toMatchObject({type: 'C', bedrag: 12.5})
    })
    it('RD = storno van een afschrijving → credit; RC = storno van een bijschrijving → debet', () => {
      expect(tx[3]).toMatchObject({type: 'C', bedrag: 25, storno: true})
      expect(tx[4]).toMatchObject({type: 'D', bedrag: 30, storno: true})
    })
    it("'DR' is debet met fondscode, geen terugboeking", () => {
      expect(tx[5]).toMatchObject({type: 'D', bedrag: 12.5})
      expect(tx[5].storno).toBeUndefined()
      expect(tx[0].storno).toBeUndefined()
    })
    it('het afschrift sluit intern weer aan', () => {
      expect(saldoControle(afschrift, tx).verschilIntern).toBe(0)
    })
  })

  it('telt onleesbare transactieregels en hangt hun :86: niet aan een andere transactie', () => {
    const r = parseMT940([
      ':61:2605010501C50,00NTRFNONREF',
      ':61:2605020502X100,00NTRFNONREF',
      ':86:/NAME/Onleesbaar/REMI/weg',
      ':61:2605030503D10,00NTRFNONREF',
      ':86:/NAME/Leverancier/REMI/ok',
    ].join('\n'))
    expect(r.overgeslagen).toBe(1)
    expect(r.transacties).toHaveLength(2)
    expect(r.transacties[0]).toMatchObject({type: 'C', bedrag: 50, tegenpartij: ''})
    expect(r.transacties[1]).toMatchObject({type: 'D', bedrag: 10, tegenpartij: 'Leverancier'})
  })

  it('mt940Richting', () => {
    expect(mt940Richting('C')).toBe('C')
    expect(mt940Richting('D')).toBe('D')
    expect(mt940Richting('RC')).toBe('D')
    expect(mt940Richting('RD')).toBe('C')
  })
})

describe('scoreMatch / besteMatch (ERP 2.4)', () => {
  it('bedrag is de toegangseis', () => {
    expect(scoreMatch({bedrag: 10}, {id: 1, bedrag: 11})).toBe(-1)
    expect(scoreMatch({bedrag: 10}, {id: 1, bedrag: 10.005})).toBe(0)
  })
  it('kenmerk (factuurnummer) weegt zwaarder dan naam', () => {
    const tx = {bedrag: 58.08, omschrijving: 'Factuur F2026-0001', tegenpartij: 'Cafe Test'}
    expect(scoreMatch(tx, {id: 1, bedrag: 58.08, nummer: 'F2026-0001'})).toBe(2)
    expect(scoreMatch(tx, {id: 1, bedrag: 58.08, naam: 'Cafe Test'})).toBe(1)
  })
  it('kandidaat met kenmerk wint van gelijk bedrag', () => {
    const r = besteMatch({bedrag: 58.08, omschrijving: 'F2026-0001'}, [
      {id: 1, bedrag: 58.08, nummer: 'F2026-0009'},
      {id: 2, bedrag: 58.08, nummer: 'F2026-0001'},
    ])
    expect(r.kandidaat?.id).toBe(2)
    expect(r.ambigu).toBe(false)
  })
  it('gelijke scores → ambigu, geen koppeling', () => {
    const r = besteMatch({bedrag: 100}, [
      {id: 1, bedrag: 100, naam: 'X BV'}, {id: 2, bedrag: 100, naam: 'Y BV'},
    ])
    expect(r.kandidaat).toBeNull()
    expect(r.ambigu).toBe(true)
  })
  it('één kandidaat op alleen bedrag koppelt gewoon (oude gedrag blijft)', () => {
    expect(besteMatch({bedrag: 42.5}, [{id: 7, bedrag: 42.5}]).kandidaat?.id).toBe(7)
  })
  it('slaat uitgesloten (elders gekoppelde) facturen over, ook voor "ambigu"', () => {
    const kandidaten = [{id: 1, bedrag: 100, naam: 'X BV'}, {id: 2, bedrag: 100, naam: 'Y BV'}]
    const r = besteMatch({bedrag: 100}, kandidaten, new Set([1]))
    expect(r.kandidaat?.id).toBe(2)
    expect(r.ambigu).toBe(false)
    expect(besteMatch({bedrag: 100}, kandidaten, new Set([1, 2]))).toEqual({kandidaat: null, ambigu: false})
  })
})

describe('gekoppeldeFactuurIds', () => {
  const koppelingen = {
    'a': {soort: 'verkoop', factuurId: 11},
    'b': {soort: 'inkoop', factuurId: 21},
    'c': {soort: 'psp', factuurIds: [12, 13], kostenFactuurId: 22, gemarkeerdBetaald: []},
    'd': {soort: 'btw', periodeKey: '2026-Q1'},
    'e': {soort: 'kapitaal', factuurId: 99},
  }
  it('verkoop: losse koppelingen plus PSP-bundels', () => {
    expect([...gekoppeldeFactuurIds(koppelingen, 'verkoop')].sort()).toEqual([11, 12, 13])
  })
  it('inkoop: losse koppelingen plus de PSP-kostenfactuur', () => {
    expect([...gekoppeldeFactuurIds(koppelingen, 'inkoop')].sort()).toEqual([21, 22])
  })
  it('laat de koppeling van de eigen transactie buiten beschouwing', () => {
    expect([...gekoppeldeFactuurIds(koppelingen, 'verkoop', 'c')]).toEqual([11])
    expect(gekoppeldeFactuurIds(null, 'inkoop').size).toBe(0)
  })

  it('twee bijschrijvingen van € 30 en één factuur: alleen de eerste wordt gekoppeld', () => {
    // Zoals importMT940 het doet: de set groeit met elke nieuwe koppeling.
    const bezet = gekoppeldeFactuurIds({}, 'verkoop')
    const facturen = [{id: 21, bedrag: 30, nummer: 'F2026-0021', naam: 'Jansen'}]
    const gekoppeld: (number | null)[] = []
    for (const tx of [
      {bedrag: 30, omschrijving: 'F2026-0021', tegenpartij: 'Jansen'},
      {bedrag: 30, omschrijving: 'bier', tegenpartij: 'Pietersen'},
    ]) {
      const m = besteMatch(tx, facturen, bezet)
      if (m.kandidaat) bezet.add(m.kandidaat.id)
      gekoppeld.push(m.kandidaat?.id ?? null)
    }
    expect(gekoppeld).toEqual([21, null])
  })

  it('een betaalde, al gekoppelde factuur wordt niet nog eens retro gekoppeld', () => {
    // Energievoorschot: januari is gekoppeld; de februari-afschrijving van
    // hetzelfde bedrag mag niet aan de januarifactuur blijven hangen.
    const bezet = gekoppeldeFactuurIds({'2026-01-05|D|150|x': {soort: 'inkoop', factuurId: 11}}, 'inkoop')
    const retro = besteMatch({bedrag: 150, tegenpartij: 'Energie BV'}, [{id: 11, bedrag: 150, naam: 'Energie BV'}], bezet)
    expect(retro.kandidaat).toBeNull()
  })
})

describe('saldoControle (ERP 2.4)', () => {
  it('controleert afschrift intern, aansluiting en koppel-sommen (cent-exact)', () => {
    const c = saldoControle(
      {beginsaldo: 1000, eindsaldo: 1003.58},
      [
        {type: 'D', bedrag: 54.5, gekoppeldInkoopId: 201},
        {type: 'C', bedrag: 58.08},
      ],
      990,
    )
    expect(c.mutatie).toBe(3.58)
    expect(c.somTransacties).toBe(3.58)
    expect(c.verschilIntern).toBe(0)
    expect(c.aansluitVerschil).toBe(10)
    expect(c.gekoppeldBedrag).toBe(-54.5)
    expect(c.ongekoppeldBedrag).toBe(58.08)
    expect(c.aantalGekoppeld).toBe(1)
  })
  it('signaleert een incompleet afschrift; zonder vorig saldo geen aansluitcheck', () => {
    const c = saldoControle({beginsaldo: 0, eindsaldo: 100}, [{type: 'C', bedrag: 60}], null)
    expect(c.verschilIntern).toBe(-40)
    expect(c.aansluitVerschil).toBeNull()
  })
  it('telt een SNd-afdracht als gekoppeld', () => {
    const c = saldoControle({beginsaldo: 100, eindsaldo: 89.2}, [{type: 'D', bedrag: 10.8, gekoppeldSndPeriode: '2026-Q1'}], null)
    expect(c.aantalGekoppeld).toBe(1)
    expect(c.ongekoppeldBedrag).toBe(0)
  })
})

describe('PSP-herkenning en -combinatie', () => {
  it('herkent PSP-uitbetalingen alleen op credit', () => {
    expect(isPspTransactie({type: 'C', tegenpartij: 'Mollie B.V.'})).toBe(true)
    expect(isPspTransactie({type: 'D', tegenpartij: 'Mollie B.V.'})).toBe(false)
    expect(isPspTransactie({type: 'C', omschrijving: 'STRIPE PAYOUT'})).toBe(true)
    expect(isPspTransactie({type: 'C', tegenpartij: 'Bakker'})).toBe(false)
  })
  it('vindt de factuurcombinatie met de laagste plausibele kosten', () => {
    const facturen = [
      {id: 1, bruto: 60}, {id: 2, bruto: 41}, {id: 3, bruto: 25},
    ]
    // Uitbetaling 100,20 = 60 + 41 − 0,80 kosten
    expect(zoekPspCombinatie(100.2, facturen)?.sort()).toEqual([1, 2])
  })
  it('geeft null wanneer geen combinatie binnen de kostenmarge past', () => {
    expect(zoekPspCombinatie(500, [{id: 1, bruto: 60}])).toBeNull()
  })

  it('vindt ook een bundel met al betaalde facturen erin', () => {
    // Precies het geval dat vastliep: één factuur uit de bundel stond al op
    // betaald. Zolang hij in de kandidatenlijst zit, klopt de som weer.
    const facturen = [
      {id: 1, bruto: 60, status: 'open'},
      {id: 2, bruto: 41, status: 'betaald'},
      {id: 3, bruto: 25, status: 'open'},
    ]
    expect(zoekPspCombinatie(100.2, facturen)?.sort()).toEqual([1, 2])
  })

  it('vindt een bundel met veel kleine facturen (voorbij de oude grens van 24)', () => {
    // 40 orders van uiteenlopende bedragen; de uitbetaling is de som minus
    // €0,30 kosten per order. De oude zoektocht keek maar naar 24 facturen
    // (de grootste) en vond zo'n bundel nooit.
    const facturen = Array.from({length: 40}, (_, i) => ({id: i + 1, bruto: 10 + i * 0.55}))
    const som = facturen.reduce((s, f) => s + f.bruto, 0)
    const uitbetaald = Math.round((som - 40 * 0.30) * 100) / 100
    const gevonden = zoekPspCombinatie(uitbetaald, facturen)
    expect(gevonden).not.toBeNull()
    expect(gevonden!.length).toBe(40)
  })

  it('rekent op centen, niet op zwevende komma\'s', () => {
    const facturen = [{id: 1, bruto: 0.1}, {id: 2, bruto: 0.2}]
    expect(zoekPspCombinatie(0.3, facturen)?.sort()).toEqual([1, 2])
  })

  it('geeft null bij een leeg of nul bedrag', () => {
    expect(zoekPspCombinatie(0, [{id: 1, bruto: 10}])).toBeNull()
    expect(zoekPspCombinatie(10, [])).toBeNull()
  })
})

describe('pspKandidaten', () => {
  const facturen = [
    {id: 1, bruto: 60, datum: '2026-08-10', status: 'open'},
    {id: 2, bruto: 41, datum: '2026-08-12', status: 'betaald'},
    {id: 3, bruto: 25, datum: '2026-08-13', status: 'credit'},
    {id: 4, bruto: 0, datum: '2026-08-13', status: 'open'},
    {id: 5, bruto: 30, datum: '2026-08-20', status: 'open'},   // order pas ná de uitbetaling afgerond
    {id: 6, bruto: 30, datum: '2025-01-01', status: 'betaald'}, // te oud
    {id: 7, bruto: 30, datum: '2026-11-01', status: 'open'},    // veel te ver vooruit
  ]
  it('houdt open én betaalde facturen over, nieuwste eerst', () => {
    expect(pspKandidaten(facturen, {datum: '2026-08-15'}).map(f => f.id)).toEqual([5, 2, 1])
  })
  it('weert facturen die al aan een andere transactie hangen', () => {
    expect(pspKandidaten(facturen, {datum: '2026-08-15', alGekoppeld: [2]}).map(f => f.id)).toEqual([5, 1])
  })
  it('zonder datum vervalt het datumfilter', () => {
    expect(pspKandidaten(facturen).map(f => f.id)).toEqual([7, 5, 2, 1, 6])
  })
})

describe('isBelastingdienstTransactie', () => {
  it('herkent de Belastingdienst op naam, omschrijving of rekeningnummer', () => {
    expect(isBelastingdienstTransactie({tegenpartij: 'Belastingdienst'})).toBe(true)
    expect(isBelastingdienstTransactie({omschrijving: 'BELASTINGDIENST OMZETBELASTING'})).toBe(true)
    expect(isBelastingdienstTransactie({tegenrekening: 'NL86 INGB 0002 4455 88'})).toBe(true)
  })
  it('laat gewone transacties met rust', () => {
    expect(isBelastingdienstTransactie({tegenpartij: 'Mouterij Dingemans'})).toBe(false)
    expect(isBelastingdienstTransactie({})).toBe(false)
  })
})

describe('txKey: twee gelijke boekingen zonder //-referentie', () => {
  // ABN AMRO-/Rabobank-stijl: geen '//' in :61:, dus geen referentie.
  const TWEE = [
    ':25:NL91ABNA0417164300', ':28C:12', ':60F:C261004EUR0,00',
    ':61:2610051005C120,00NTRFNONREF', ':86:/NAME/Cafe De Ton/REMI/Factuur 2026-0011',
    ':61:2610051005C120,00NTRFNONREF', ':86:/NAME/Cafe De Ton/REMI/Factuur 2026-0012',
    ':62F:C261005EUR240,00',
  ].join('\n')
  let n = 500
  const id = () => n++
  const nu = '2026-10-07T09:00:00.000Z'

  it('krijgen elk een eigen sleutel; de eerste houdt de basissleutel', () => {
    const p = parseMT940(TWEE)
    expect(p.transacties.map((x: any) => x.referentie)).toEqual(['', ''])
    const r = bouwBankImport(p, [], [], {maakId: id, nu})
    expect(r.nieuw).toHaveLength(2)
    const [a, b] = r.nieuw.map(txKey)
    expect(a).toBe('2026-10-05|C|120|Cafe De Ton')
    expect(b).toBe('2026-10-05|C|120|Cafe De Ton|#2')
    expect(r.nieuw[1].volgnr).toBe(2)
  })
  it('elk zijn eigen koppeling, ook na het herstel van de vlaggen', () => {
    const r = bouwBankImport(parseMT940(TWEE), [], [], {maakId: id, nu})
    const auto = autoKoppelImport(r.nieuw, {
      verkoopFacturen: [
        {id: 11, status: 'open', datum: '2026-10-01', bruto: 120, klant_naam: 'Cafe De Ton', factuurnummer: '2026-0011'},
        {id: 12, status: 'open', datum: '2026-10-02', bruto: 120, klant_naam: 'Cafe De Ton', factuurnummer: '2026-0012'},
      ],
    })
    expect(Object.keys(auto.koppelingen)).toHaveLength(2)
    const hersteld = herstelKoppelingVlaggen(auto.transacties, auto.koppelingen)
    expect(hersteld.map((x: any) => x.gekoppeldFactuurId)).toEqual([11, 12])
  })
  it('opnieuw inlezen geeft niets dubbel, ook niet tegen records van vóór de nummering', () => {
    const eerste = bouwBankImport(parseMT940(TWEE), [], [], {maakId: id, nu})
    const tweede = bouwBankImport(parseMT940(TWEE), eerste.nieuw, [{...eerste.afschrift, afschriftNr: 'anders'}], {maakId: id, nu})
    expect(tweede.nieuw).toHaveLength(0)
    expect(tweede.dubbel).toBe(2)
    const oud = eerste.nieuw.map(({volgnr: _v, ...rest}: any) => rest)
    const derde = bouwBankImport(parseMT940(TWEE), oud, [{...eerste.afschrift, afschriftNr: 'nog anders'}], {maakId: id, nu})
    expect(derde.nieuw).toHaveLength(0)
    expect(derde.dubbel).toBe(2)
  })
  it('zonder volgnummer (of volgnr 1) blijft de sleutel ongewijzigd', () => {
    const tx = {datum: '2026-10-05', type: 'C', bedrag: 120, tegenpartij: 'Cafe De Ton'}
    expect(txKey(tx)).toBe('2026-10-05|C|120|Cafe De Ton')
    expect(txKey({...tx, volgnr: 1})).toBe('2026-10-05|C|120|Cafe De Ton')
    expect(txKey({...tx, referentie: 'R1', volgnr: 3})).toBe('2026-10-05|C|120|R1|#3')
  })
})

describe('isLeegMt940', () => {
  it('een CSV of ander bestand levert niets op', () => {
    expect(isLeegMt940(parseMT940('Datum;Omschrijving;Bedrag\n2026-10-01;Koffie;-5,00\n'))).toBe(true)
    expect(isLeegMt940(parseMT940(''))).toBe(true)
    expect(isLeegMt940(null)).toBe(true)
  })
  it('een echt afschrift, ook zonder transacties, is niet leeg', () => {
    expect(isLeegMt940(parseMT940(MT940_FIXTURE))).toBe(false)
    expect(isLeegMt940(parseMT940([':25:NL91ABNA0417164300', ':60F:C261001EUR10,00', ':62F:C261001EUR10,00'].join('\n')))).toBe(false)
  })
})
