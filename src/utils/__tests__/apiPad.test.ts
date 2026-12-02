import { describe, it, expect } from 'vitest'
import {
  bijlageNaamGeldig, bijlagePadDeel, proxyPadVeilig, veiligProxyPad, veiligPadDeel, OnveiligPadFout,
} from '../apiPad'

/** Wat de browser van een adres maakt vóór hij het verzoek verstuurt. */
const route = (pad: string): string =>
  new URL(pad, 'http://ha.local:8123/api/hassio_ingress/TOKEN/').pathname

describe('bijlage in een adres', () => {
  it('neemt de namen aan die de server uitgeeft', () => {
    for (const naam of ['inkoop_1764600000000_4821.pdf', 'inbox_0a1b2c3d4e5f60718293.pdf', 'etiket-1.JPG', 'a.b.webp',
      'verlies_1700000000000_12.heic', 'afboek_1700000000000_7.tiff', 'oud.bmp', 'foto.HEIF']) {
      expect(bijlageNaamGeldig(naam)).toBe(true)
      expect(bijlagePadDeel(naam)).toBe(naam)
    }
  })

  it('weigert alles wat de route kan veranderen', () => {
    for (const naam of [
      '../data/gebruikers_rollen', '..', '.', '.verborgen.pdf', 'map/factuur.pdf', 'map\\factuur.pdf',
      'factuur.pdf?x=1', 'factuur.pdf#x', '%2e%2e%2fdata%2fx.pdf', 'factuur', 'factuur.exe', 'factuur.svg',
      '', null, undefined, 12, {}, 'a'.repeat(198) + '.pdf',
    ]) {
      expect(bijlageNaamGeldig(naam)).toBe(false)
      expect(bijlagePadDeel(naam)).toBe('ongeldig')
    }
  })

  it('een vergiftigde bijlage blijft op de bijlageroute', () => {
    // Zonder de toets: POST …/api/data/gebruikers_rollen met body {} — de rollen leeg.
    const kaal = route(`api/delete_upload/${'../data/gebruikers_rollen'}`)
    expect(kaal).toBe('/api/hassio_ingress/TOKEN/api/data/gebruikers_rollen')
    const veilig = route(`api/delete_upload/${bijlagePadDeel('../data/gebruikers_rollen')}`)
    expect(veilig).toBe('/api/hassio_ingress/TOKEN/api/delete_upload/ongeldig')
  })
})

describe('pad naar een proxy', () => {
  it('laat gewone paden door', () => {
    for (const pad of [
      'products/123', 'orders/9001/notes', 'orders?per_page=100&page=2&status=processing,completed',
      'products?sku=KB-33%2F6', 'recipes/abc123/versions?complete=true', 'sensor.tank_1_temperatuur',
      '_history/sensor.retour?start=2026-12-01T10%3A00%3A00%2B01%3A00', 'settings/advanced',
      'products?search=a/../b',                     // in de querystring verandert het de route niet
    ]) {
      expect(proxyPadVeilig(pad)).toBe(true)
      expect(veiligProxyPad(pad)).toBe(pad)
    }
  })

  it('weigert een pad dat uit zijn route stapt', () => {
    for (const pad of [
      'products/../../../data/gebruikers_rollen', '../data/gebruikers_rollen', 'products/..', './x', 'a/./b',
      'products/%2e%2e/%2e%2e/data/x', 'products/%2E%2E%2Fdata', 'products/..%2f..%2fdata', '/api/data/x',
      'products\\..\\x', 'products/1\r\nX-Kop: 1', 'products/%', '', '?x=1', null, undefined, 5,
    ]) {
      expect(proxyPadVeilig(pad)).toBe(false)
      expect(() => veiligProxyPad(pad)).toThrow(OnveiligPadFout)
    }
  })

  it('een geplant WooCommerce-id komt niet meer bij de data-API uit', () => {
    const wcId = '../../../data/gebruikers_rollen'
    expect(route(`api/woocommerce/put/products/${wcId}`)).toBe('/api/hassio_ingress/TOKEN/api/data/gebruikers_rollen')
    expect(() => veiligProxyPad(`products/${wcId}`)).toThrow(OnveiligPadFout)
  })

  it('een los pad-deel wordt ge-encodeerd of geweigerd', () => {
    expect(veiligPadDeel(123)).toBe('123')
    expect(veiligPadDeel('sensor.tank 1')).toBe('sensor.tank%201')
    for (const deel of ['..', '.', 'a/b', 'a\\b', '', null, undefined]) {
      expect(() => veiligPadDeel(deel)).toThrow(OnveiligPadFout)
    }
  })
})
