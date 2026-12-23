# pytest-suite voor server.py (ERP-plan 3.2; SQLite-opslag sinds 4.1).
#
# Twee lagen:
#  1. unit-tests op de pure helpers (key-/upload-validatie, schemavalidatie,
#     append-only-guard, secrets-maskering, atomic write);
#  2. integratietests tegen een échte ThreadingHTTPServer op een efemere
#     poort met een tijdelijke DATA_DIR — de 409/422-paden, /api/commit,
#     /api/nextnr (atomair onder parallelle clients), rate-limiting, upload
#     en de SQLite-laag (WAL, JSON-migratie, backup-export).
#
# Draaien: python3 -m pytest

import base64
import datetime
import email.message
import gzip
import hashlib
import http.client
import http.server
import imaplib
import io
import json
import os
import re
import shutil
import socket
import socketserver
import ssl
import threading
import time
import urllib.error
import urllib.request
import zipfile
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import server as srv


# ── Testserver-fixture ───────────────────────────────────────────────────────

@pytest.fixture(scope='session')
def app(tmp_path_factory):
    """Start de echte handler op een efemere poort met een verse DATA_DIR."""
    root = tmp_path_factory.mktemp('data')
    srv.DATA_DIR = root
    srv.UPLOAD_DIR = root / 'inkoop_facturen'
    srv.BACKUP_DIR = root / 'backups'
    srv.AUDIT_DIR = root / 'server_audit'
    for d in (srv.UPLOAD_DIR, srv.BACKUP_DIR, srv.AUDIT_DIR):
        d.mkdir(parents=True, exist_ok=True)
    # Ruim boven wat de suite nodig heeft; de rate-limit-test zet hem
    # tijdelijk zelf laag.
    srv._RATE_MAX = 100_000
    httpd = srv.BrouwerijServer(('127.0.0.1', 0), srv.BrouwerijHandler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield f'http://127.0.0.1:{httpd.server_address[1]}'
    httpd.shutdown()


@pytest.fixture(scope='session')
def app_direct(app):
    """Tweede listener zoals de directe-toegangspoort (HA-login + sessie);
    deelt de DATA_DIR met de gewone testserver."""
    httpd = srv.BrouwerijServer(('127.0.0.1', 0), srv.BrouwerijHandler)
    httpd.brewadmin_direct = True
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    yield f'http://127.0.0.1:{httpd.server_address[1]}'
    httpd.shutdown()


def req(base, method, path, body=None, headers=None):
    """Kleine HTTP-helper: geeft (status, json-body, headers) terug."""
    data = None
    if body is not None:
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
    r = urllib.request.Request(base + path, data=data, method=method,
                               headers={'Content-Type': 'application/json', **(headers or {})})
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read() or b'null'), dict(resp.headers)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            parsed = json.loads(raw or b'null')
        except Exception:
            parsed = raw
        return e.code, parsed, dict(e.headers)


# ── 1. Pure helpers ──────────────────────────────────────────────────────────

class TestValidatie:
    def test_valid_key_weert_path_traversal(self):
        assert srv._valid_key('batches')
        assert srv._valid_key('journaal_2026')
        assert not srv._valid_key('')
        assert not srv._valid_key('../etc/passwd')
        assert not srv._valid_key('a-b')
        assert not srv._valid_key('a b')
        assert not srv._valid_key('a/b')

    def test_payload_geldig_dwingt_containertype_af(self):
        assert srv._payload_geldig('batches', [])
        assert not srv._payload_geldig('batches', {})
        assert srv._payload_geldig('btw_instellingen', {})
        assert not srv._payload_geldig('btw_instellingen', [])
        assert srv._payload_geldig('app_name', 'x')
        assert not srv._payload_geldig('app_name', 1)
        assert srv._payload_geldig('app_logo', None)
        assert srv._payload_geldig('journaal', [])
        # HACCP-registraties zijn arrays, de kritische grenzen een object
        assert srv._payload_geldig('haccp_vrijgaven', [])
        assert not srv._payload_geldig('haccp_vrijgaven', {})
        assert srv._payload_geldig('afvul_sessies', [])
        assert srv._payload_geldig('haccp_sluitcontroles', [])
        assert srv._payload_geldig('haccp_etiketcontroles', [])
        assert srv._payload_geldig('haccp_afwijkingen', [])
        assert srv._payload_geldig('haccp_instellingen', {})
        assert not srv._payload_geldig('haccp_instellingen', [])
        # Onbekende keys blijven vrij (voorwaartse compatibiliteit)
        assert srv._payload_geldig('onbekende_toekomstige_key', 123)

    def test_valid_upload_filename(self):
        assert srv._valid_upload_filename('factuur-2026_01.pdf')
        assert not srv._valid_upload_filename('.htaccess')
        assert not srv._valid_upload_filename('shell.exe')
        assert not srv._valid_upload_filename('geen_extensie')
        assert not srv._valid_upload_filename('a/../../x.pdf')
        assert not srv._valid_upload_filename('x' * 250 + '.pdf')


class TestAtomicWrite:
    def test_schrijft_en_vervangt_atomair(self, tmp_path):
        doel = tmp_path / 'x.json'
        srv._atomic_write_bytes(doel, b'{"a":1}')
        assert doel.read_bytes() == b'{"a":1}'
        srv._atomic_write_bytes(doel, b'{"a":2}')
        assert doel.read_bytes() == b'{"a":2}'
        # Geen tempbestanden achtergebleven
        assert [p.name for p in tmp_path.iterdir()] == ['x.json']


class TestAppendOnly:
    def test_append_only_guard(self, app):
        srv._write_json('journaal', [{'id': 1, 'netto_cent': 100}])
        try:
            # aanvullen mag
            assert srv._append_only_ok('journaal', [{'id': 1, 'netto_cent': 100}, {'id': 2}])
            # muteren en weglaten niet
            assert not srv._append_only_ok('journaal', [{'id': 1, 'netto_cent': 999}])
            assert not srv._append_only_ok('journaal', [{'id': 2}])
            assert not srv._append_only_ok('journaal', [])
            # niet-append-only keys blijven vrij
            assert srv._append_only_ok('batches', [])
        finally:
            # Testdata opruimen — direct in de database, buiten de API om
            # (de API weigert het leegmaken terecht met 422).
            conn = srv._db()
            with conn:
                conn.execute("DELETE FROM records WHERE key='journaal'")
                conn.execute("DELETE FROM versies WHERE key='journaal'")

    def test_ontbrekende_key_blokkeert_niet(self, app):
        assert srv._append_only_ok('journaal', [{'id': 1}])

    def test_ccp_registraties_zijn_append_only(self, app):
        """De drie kritische beheerspunten uit het HACCP-handboek zijn bewijs
        richting de NVWA: een opgeslagen registratie mag nooit overschreven
        worden (bijlage A.1). Een correctie is een nieuw record."""
        keys = ('haccp_vrijgaven', 'haccp_sluitcontroles',
                'haccp_etiketcontroles', 'haccp_afwijkingen',
                # Hoofdstuk 11: een traceeroefening die tegenviel mag niet
                # achteraf worden bijgesteld.
                'haccp_trace_oefeningen',
                # De houdtest en de vrijgave voor verkoop (1.13.52).
                'haccp_verkoopvrijgaven')
        for key in keys:
            assert key in srv._APPEND_ONLY, key
            srv._write_json(key, [{'id': 1, 'paraaf': {'gebruiker': 'jasper'}}])
            try:
                # Een nieuwe registratie toevoegen mag altijd.
                assert srv._append_only_ok(
                    key, [{'id': 1, 'paraaf': {'gebruiker': 'jasper'}}, {'id': 2}])
                # De paraaf vervalsen, de registratie wijzigen of hem laten
                # verdwijnen mag geen van drieën.
                assert not srv._append_only_ok(
                    key, [{'id': 1, 'paraaf': {'gebruiker': 'iemand_anders'}}])
                assert not srv._append_only_ok(key, [{'id': 2}])
                assert not srv._append_only_ok(key, [])
            finally:
                conn = srv._db()
                with conn:
                    conn.execute('DELETE FROM records WHERE key=?', (key,))
                    conn.execute('DELETE FROM versies WHERE key=?', (key,))

    def test_afvulsessies_zijn_niet_append_only(self, app):
        """Een sessie wordt na het starten afgesloten (eindtijd + status), dus
        die moet wel muteerbaar blijven."""
        assert 'afvul_sessies' not in srv._APPEND_ONLY
        srv._write_json('afvul_sessies', [{'id': 1, 'status': 'open'}])
        try:
            assert srv._append_only_ok('afvul_sessies',
                                       [{'id': 1, 'status': 'afgesloten'}])
        finally:
            conn = srv._db()
            with conn:
                conn.execute("DELETE FROM records WHERE key='afvul_sessies'")
                conn.execute("DELETE FROM versies WHERE key='afvul_sessies'")

    def test_incidenten_lijst_muteerbaar_en_voor_productie(self, app):
        """"Er is iets mis" (1.13.55): een incident loopt door tot het is
        afgesloten (NVWA gemeld, afnemers gewaarschuwd, oorzaak), dus niet
        append-only — de serveraudit legt elke wijziging vast. Wie brouwt moet
        het kunnen vastleggen: geen beheer- of financiële key."""
        assert srv._KEY_TYPES['haccp_incidenten'] == 'array'
        assert 'haccp_incidenten' not in srv._APPEND_ONLY
        assert 'haccp_incidenten' not in srv._BEHEER_KEYS
        assert 'haccp_incidenten' not in srv._FINANCIELE_KEYS
        assert srv._rol_mag_key('productie', 'haccp_incidenten')
        assert not srv._rol_mag_key('alleen_lezen', 'haccp_incidenten')

    def test_reinigingsmiddelen_lijst_voor_wie_brouwt(self, app):
        """De middelen met hun Ctgb-toelating (1.13.56): een gewone lijst die
        wie reinigt kan bijwerken (een nieuw middel, een verlengde
        toelating) — geen beheer- of financiële key."""
        assert srv._KEY_TYPES['reinigingsmiddelen'] == 'array'
        assert 'reinigingsmiddelen' not in srv._APPEND_ONLY
        assert srv._rol_mag_key('productie', 'reinigingsmiddelen')
        assert not srv._rol_mag_key('alleen_lezen', 'reinigingsmiddelen')
        # Het kalibratieregister (1.13.69): een lijst, door wie meet bij te werken.
        # Besteld en onderweg: wie brouwt bestelt, dus een gedeelde key.
        assert srv._KEY_TYPES['inkoop_bestellingen'] == 'array'
        assert srv._rol_mag_key('productie', 'inkoop_bestellingen')
        assert not srv._rol_mag_key('alleen_lezen', 'inkoop_bestellingen')
        # De kas: financieel, dus niet voor productie.
        assert srv._KEY_TYPES['kas_boekingen'] == 'array'
        assert 'kas_boekingen' in srv._FINANCIELE_KEYS
        assert srv._rol_mag_key('boekhouding', 'kas_boekingen')
        assert not srv._rol_mag_key('productie', 'kas_boekingen')
        assert srv._KEY_TYPES['haccp_meetmiddelen'] == 'array'
        assert 'haccp_meetmiddelen' not in srv._APPEND_ONLY
        assert srv._rol_mag_key('productie', 'haccp_meetmiddelen')
        assert not srv._rol_mag_key('alleen_lezen', 'haccp_meetmiddelen')


class TestSecretsMaskering:
    def test_mask_vervangt_gevoelige_velden_door_sentinel(self):
        masked = srv._mask_secrets('smtp_creds', {'host': 'mail.x', 'password': 'geheim'})
        assert masked['password'] == srv._SECRET_SENTINEL
        assert masked['host'] == 'mail.x'
        # Niet-secure keys blijven onaangeroerd
        assert srv._mask_secrets('batches', {'password': 'x'}) == {'password': 'x'}
        # De volledige sentinel-round-trip via disk wordt in TestSecureKeysHttp gedekt.


# ── 2. HTTP-integratie ───────────────────────────────────────────────────────

class TestDataApi:
    def test_data_round_trip(self, app):
        status, _, _ = req(app, 'POST', '/api/data/hop_addities', body=[{'id': 1}])
        assert status == 200
        status, body, _ = req(app, 'GET', '/api/data/hop_addities')
        assert status == 200 and body == [{'id': 1}]

    def test_ongeldige_key_bereikt_data_api_niet(self, app):
        # extract_key weigert alles buiten [A-Za-z0-9_]; de route valt dan
        # door naar 404 — er wordt dus nooit een pad met '-', '/' of '..'
        # als bestandsnaam gebruikt.
        status, _, _ = req(app, 'POST', '/api/data/a-b', body=[])
        assert status == 404

    def test_ongeldige_json_geeft_400(self, app):
        status, _, _ = req(app, 'POST', '/api/data/batches', body=b'{kapot')
        assert status == 400

    def test_schemavalidatie_geeft_422(self, app):
        status, body, _ = req(app, 'POST', '/api/data/batches', body={'geen': 'array'})
        assert status == 422
        assert body['key'] == 'batches'

    def test_onbekende_key_geeft_404_bij_get(self, app):
        status, _, _ = req(app, 'GET', '/api/data/bestaat_niet_xyz')
        assert status == 404

    def test_optimistic_locking_409(self, app):
        status, body, _ = req(app, 'POST', '/api/data/tanks', body=[{'id': 1}])
        assert status == 200
        v1 = body['version']
        # Tweede schrijver met de juiste versie → ok, nieuwe versie
        status, body, _ = req(app, 'POST', '/api/data/tanks', body=[{'id': 1}, {'id': 2}],
                              headers={'X-Data-Version': v1})
        assert status == 200
        # Eerste schrijver met de verouderde versie → 409, niets overschreven
        status, body, _ = req(app, 'POST', '/api/data/tanks', body=[],
                              headers={'X-Data-Version': v1})
        assert status == 409
        assert req(app, 'GET', '/api/data/tanks')[1] == [{'id': 1}, {'id': 2}]

    def test_get_geeft_versie_header(self, app):
        req(app, 'POST', '/api/data/klanten', body=[{'id': 1}])
        status, _, headers = req(app, 'GET', '/api/data/klanten')
        assert status == 200
        assert headers.get('X-Data-Version')

    def test_te_grote_request_geeft_413(self, app):
        # Content-Length boven de limiet → server weigert vóór het lezen
        host, poort = app.replace('http://', '').split(':')
        conn = http.client.HTTPConnection(host, int(poort), timeout=10)
        conn.putrequest('POST', '/api/data/batches')
        conn.putheader('Content-Type', 'application/json')
        conn.putheader('Content-Length', str(srv.MAX_CONTENT_LENGTH + 1))
        conn.endheaders()
        resp = conn.getresponse()
        assert resp.status == 413
        conn.close()


class TestContentLength:
    """Content-Length wordt strikt gelezen. Een negatieve waarde liet
    rfile.read(-1) tot het einde van de stream lezen: geen limiet meer, ook
    vóór het inloggen op de directe poort."""

    @staticmethod
    def _statusregel(base, verzoek: bytes) -> bytes:
        host, poort = base.replace('http://', '').split(':')
        # Schrijfkant blijft open: een server die tot EOF leest antwoordt
        # nooit en de recv loopt in de timeout.
        s = socket.create_connection((host, int(poort)), timeout=5)
        try:
            s.sendall(verzoek)
            data = b''
            while b'\r\n' not in data:
                deel = s.recv(4096)
                if not deel:
                    break
                data += deel
            return data.split(b'\r\n')[0]
        finally:
            s.close()

    def test_negatieve_lengte_op_login_geeft_meteen_400(self, app_direct):
        regel = self._statusregel(app_direct, (
            b'POST /api/login HTTP/1.1\r\nHost: x\r\n'
            b'Content-Type: application/json\r\nContent-Length: -1\r\n\r\n'
            b'{"username":'))
        assert b' 400 ' in regel

    def test_ongeldige_lengte_geeft_400(self, app):
        for waarde in (b'-2', b'abc', b'+5', b'1e3'):
            regel = self._statusregel(app, (
                b'POST /api/data/water_addities HTTP/1.1\r\nHost: x\r\n'
                b'Content-Type: application/json\r\nContent-Length: ' + waarde +
                b'\r\n\r\n[]'))
            assert b' 400 ' in regel, waarde

    def test_backup_trigger_antwoordt_eenmaal_bij_te_grote_body(self, app):
        # _handle_backup_trigger negeerde de None van _read_body en stuurde
        # na de 413 nog een tweede antwoord.
        host, poort = app.replace('http://', '').split(':')
        s = socket.create_connection((host, int(poort)), timeout=10)
        try:
            s.sendall(b'POST /api/backups/trigger HTTP/1.1\r\nHost: x\r\n'
                      b'Content-Length: 1000\r\n\r\n')
            s.shutdown(socket.SHUT_WR)
            data = b''
            while True:
                deel = s.recv(65536)
                if not deel:
                    break
                data += deel
        finally:
            s.close()
        assert data.startswith(b'HTTP/1.0 413') or data.startswith(b'HTTP/1.1 413')
        assert data.count(b'HTTP/1.') == 1


class TestBulk:
    """GET /api/bulk — alle keys + versies in één antwoord (snelle app-start)."""

    def test_bulk_bevat_data_en_kloppende_versies(self, app):
        req(app, 'POST', '/api/data/locaties', body=[{'id': 1, 'naam': 'Koelcel'}])
        status, body, _ = req(app, 'GET', '/api/bulk')
        assert status == 200
        assert body['data']['locaties'] == [{'id': 1, 'naam': 'Koelcel'}]
        # Versie in bulk == X-Data-Version van de losse GET
        _, _, headers = req(app, 'GET', '/api/data/locaties')
        assert body['versions']['locaties'] == headers['X-Data-Version']

    def test_bulk_maskeert_secrets(self, app):
        req(app, 'POST', '/api/data/claude_creds', body={'apiKey': 'sk-ant-geheim'})
        _, body, _ = req(app, 'GET', '/api/bulk')
        assert body['data']['claude_creds']['apiKey'] == srv._SECRET_SENTINEL


class TestAppIcoon:
    """GET /api/app_icoon — het logo als echt bestand (iOS home-screen-icoon)."""

    PNG = 'data:image/png;base64,' + base64.b64encode(b'\x89PNG-nep').decode()

    def test_svg_logo_kan_geen_script_draaien(self, app):
        """Een SVG-logo met <script> werd als image/svg+xml geserveerd zonder
        CSP: rechtstreeks geopend draaide het script op de origin van de app."""
        svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        logo = 'data:image/svg+xml;base64,' + base64.b64encode(svg).decode()
        assert req(app, 'POST', '/api/data/app_logo', body=logo)[0] == 200
        try:
            with urllib.request.urlopen(app + '/api/app_icoon') as r:
                csp = r.headers.get('Content-Security-Policy', '')
                assert 'sandbox' in csp and "default-src 'none'" in csp
                assert 'script-src' not in csp
                assert r.headers['X-Content-Type-Options'] == 'nosniff'
        finally:
            req(app, 'POST', '/api/data/app_logo', body=b'null')

    def test_zonder_logo_404(self, app):
        req(app, 'POST', '/api/data/app_logo', body=b'null')
        assert req(app, 'GET', '/api/app_icoon')[0] == 404

    def test_serveert_bytes_met_etag_en_304(self, app):
        assert req(app, 'POST', '/api/data/app_logo', body=self.PNG)[0] == 200
        try:
            with urllib.request.urlopen(app + '/api/app_icoon') as r:
                assert r.status == 200
                assert r.headers['Content-Type'] == 'image/png'
                assert 'max-age' in r.headers.get('Cache-Control', '')
                etag = r.headers['ETag']
                assert r.read() == b'\x89PNG-nep'
            verzoek = urllib.request.Request(app + '/api/app_icoon',
                                             headers={'If-None-Match': etag})
            try:
                urllib.request.urlopen(verzoek)
                assert False, '304 verwacht'
            except urllib.error.HTTPError as e:
                assert e.code == 304
        finally:
            req(app, 'POST', '/api/data/app_logo', body=b'null')

    def test_gegenereerd_icoon_heeft_voorrang(self, app):
        # Het client-gegenereerde vierkante PNG-icoon (app_logo_icoon) wint
        # van het ruwe logo — iOS weigert bv. SVG als home-screen-icoon.
        svg = 'data:image/svg+xml;base64,' + base64.b64encode(b'<svg/>').decode()
        png = 'data:image/png;base64,' + base64.b64encode(b'\x89PNG-icoon').decode()
        req(app, 'POST', '/api/data/app_logo', body=svg)
        req(app, 'POST', '/api/data/app_logo_icoon', body={'van': 'x', 'icoon': png})
        try:
            with urllib.request.urlopen(app + '/api/app_icoon') as r:
                assert r.headers['Content-Type'] == 'image/png'
                assert r.read() == b'\x89PNG-icoon'
        finally:
            req(app, 'POST', '/api/data/app_logo', body=b'null')
            req(app, 'POST', '/api/data/app_logo_icoon', body={})

    def test_versie_pad_bereikt_zelfde_endpoint(self, app):
        # De client cache-bust met /api/app_icoon/v<versie> — prefix-route
        assert req(app, 'POST', '/api/data/app_logo', body=self.PNG)[0] == 200
        try:
            with urllib.request.urlopen(app + '/api/app_icoon/v12345g') as r:
                assert r.status == 200
                assert r.read() == b'\x89PNG-nep'
        finally:
            req(app, 'POST', '/api/data/app_logo', body=b'null')

    def test_groot_raw_logo_wordt_toch_geserveerd(self, app):
        # Ruwe-logo-fallback accepteert grote uploads (>1,5 MB) — de
        # loginpagina-limiet geldt alleen voor inline embedden.
        groot = 'data:image/png;base64,' + base64.b64encode(b'\x89PNG' + b'x' * 2_000_000).decode()
        assert req(app, 'POST', '/api/data/app_logo', body=groot)[0] == 200
        try:
            with urllib.request.urlopen(app + '/api/app_icoon') as r:
                assert r.status == 200
                assert len(r.read()) == 2_000_004
        finally:
            req(app, 'POST', '/api/data/app_logo', body=b'null')

    def test_head_op_icoon_endpoint(self, app):
        assert req(app, 'POST', '/api/data/app_logo', body=self.PNG)[0] == 200
        try:
            host, poort = app.replace('http://', '').split(':')
            conn = http.client.HTTPConnection(host, int(poort), timeout=10)
            conn.request('HEAD', '/api/app_icoon')
            resp = conn.getresponse()
            assert resp.status == 200
            assert resp.getheader('Content-Type') == 'image/png'
            assert resp.read() == b''  # HEAD: headers zonder body
            conn.close()
            # HEAD op andere paden blijft geweigerd
            conn = http.client.HTTPConnection(host, int(poort), timeout=10)
            conn.request('HEAD', '/api/health')
            assert conn.getresponse().status == 405
            conn.close()
        finally:
            req(app, 'POST', '/api/data/app_logo', body=b'null')

    def test_pre_auth_op_directe_poort(self, app, app_direct):
        assert req(app, 'POST', '/api/data/app_logo', body=self.PNG)[0] == 200
        try:
            # Zonder sessie bereikbaar (staat toch op de loginpagina; iOS
            # heeft het nodig voor het home-screen-icoon)
            with urllib.request.urlopen(app_direct + '/api/app_icoon') as r:
                assert r.status == 200
        finally:
            req(app, 'POST', '/api/data/app_logo', body=b'null')


class TestAppendOnlyHttp:
    def test_journaal_is_append_only_via_http(self, app):
        r1 = {'id': 1, 'boekstuk': 1, 'dagboek': 'verkoop', 'netto_cent': 4800}
        status, _, _ = req(app, 'POST', '/api/data/journaal', body=[r1])
        assert status == 200
        # muteren → 422
        status, body, _ = req(app, 'POST', '/api/data/journaal',
                              body=[{**r1, 'netto_cent': 1}])
        assert status == 422 and body['error'] == 'append-only'
        # weglaten → 422
        status, _, _ = req(app, 'POST', '/api/data/journaal', body=[])
        assert status == 422
        # aanvullen → 200
        status, _, _ = req(app, 'POST', '/api/data/journaal', body=[r1, {'id': 2, 'boekstuk': 2}])
        assert status == 200


class TestCommit:
    def test_commit_schrijft_meerdere_keys_atomair(self, app):
        status, body, _ = req(app, 'POST', '/api/commit', body={
            'data': {'lots': [{'id': 1}], 'ingredienten': [{'id': 2}]},
        })
        assert status == 200
        assert set(body['versions']) == {'lots', 'ingredienten'}
        assert req(app, 'GET', '/api/data/lots')[1] == [{'id': 1}]

    def test_commit_conflict_schrijft_niets(self, app):
        req(app, 'POST', '/api/data/verpakkingen', body=[{'id': 1}])
        status, body, _ = req(app, 'POST', '/api/commit', body={
            'data': {'verpakkingen': [], 'onderdelen': [{'id': 9}]},
            'versions': {'verpakkingen': 'verouderde-hash'},
        })
        assert status == 409
        assert 'verpakkingen' in body['conflicts']
        assert req(app, 'GET', '/api/data/verpakkingen')[1] == [{'id': 1}]
        assert req(app, 'GET', '/api/data/onderdelen')[0] == 404

    def test_commit_appendonly_schending_schrijft_niets(self, app):
        # Zorg (volgorde-onafhankelijk) dat het journaal een regel heeft;
        # leegmaken via commit moet dan integraal geweigerd worden.
        srv._write_json('journaal', [{'id': 900}])
        status, body, _ = req(app, 'POST', '/api/commit', body={
            'data': {'journaal': [], 'artikelen': [{'id': 3}]},
        })
        assert status == 422 and body['key'] == 'journaal'
        assert req(app, 'GET', '/api/data/artikelen')[0] == 404

    def test_commit_zonder_data_geeft_400(self, app):
        status, _, _ = req(app, 'POST', '/api/commit', body={'data': {}})
        assert status == 400

    def test_commit_teveel_keys_geeft_400(self, app):
        data = {f'k{i}': [] for i in range(srv.COMMIT_MAX_KEYS + 1)}
        status, _, _ = req(app, 'POST', '/api/commit', body={'data': data})
        assert status == 400

    def test_app_knipt_commits_op_dezelfde_grenzen(self):
        # De app deelt een bundel (backup terugzetten, fabrieksreset) op in
        # commits van hooguit COMMIT_MAX_KEYS keys en COMMIT_MAX_BYTES bytes
        # (src/utils/commit.ts). Loopt dat uiteen met de server, dan weigert
        # die elke groep met een 400 zonder key.
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'commit.ts').read_text(encoding='utf-8')
        keys = re.search(r'export const COMMIT_MAX_KEYS\s*=\s*([\d_]+)', bron)
        byts = re.search(r'export const COMMIT_MAX_BYTES\s*=\s*([\d_]+)', bron)
        assert keys and byts, 'COMMIT_MAX_KEYS/COMMIT_MAX_BYTES niet gevonden in commit.ts'
        assert int(keys.group(1).replace('_', '')) == srv.COMMIT_MAX_KEYS
        assert int(byts.group(1).replace('_', '')) < srv.MAX_CONTENT_LENGTH

    def test_claude_proxy_stuurt_de_terugval_beta_van_de_app(self):
        # De scans sturen `fallbacks: "default"` mee (src/utils/claudeScan.ts);
        # zonder de bijbehorende beta-header weigert de API dat met een 400.
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'claudeScan.ts').read_text(encoding='utf-8')
        beta = re.search(r"export const TERUGVAL_BETA\s*=\s*'([^']+)'", bron)
        assert beta, 'TERUGVAL_BETA niet gevonden in claudeScan.ts'
        headers = srv._claude_headers('sk-ant-x')
        assert headers['anthropic-beta'] == beta.group(1) == srv.CLAUDE_BETA
        assert headers['x-api-key'] == 'sk-ant-x'
        assert headers['anthropic-version'] == '2023-06-01'
        # PDF-invoer is algemeen beschikbaar: de oude preview-beta hoort er niet meer bij.
        assert 'pdfs' not in headers['anthropic-beta']
        assert srv.CLAUDE_TIMEOUT >= 120

    def test_backup_import_kent_de_append_only_keys(self):
        # Een backup terugzetten voegt op append-only keys alleen ontbrekende
        # regels toe (APPEND_ONLY_KEYS in src/utils/excel.ts). Een key die de
        # server append-only maakt maar de app niet kent, zou de import met
        # een 422 laten weigeren.
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'excel.ts').read_text(encoding='utf-8')
        blok = bron.split('export const APPEND_ONLY_KEYS')[1].split(']')[0]
        assert set(re.findall(r"'(\w+)'", blok)) == set(srv._APPEND_ONLY)


class TestNextNr:
    def test_reeksen_zijn_gescheiden_en_oplopend(self, app):
        s1, b1, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'factuur', 'jaar': 2026})
        s2, b2, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'factuur', 'jaar': 2026})
        s3, b3, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'creditnota', 'jaar': 2026})
        assert (s1, s2, s3) == (200, 200, 200)
        assert b2['nr'] == b1['nr'] + 1
        assert b1['nummer'].startswith('F2026-')
        assert b3['nummer'].startswith('CN2026-') or b3['nummer'] != b1['nummer']

    def test_parallel_geen_dubbele_nummers(self, app):
        nummers, fouten = [], []
        def haal():
            try:
                s, b, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'factuur', 'jaar': 2026})
                assert s == 200
                nummers.append(b['nummer'])
            except Exception as e:  # pragma: no cover
                fouten.append(e)
        threads = [threading.Thread(target=haal) for _ in range(20)]
        for t in threads: t.start()
        for t in threads: t.join()
        assert not fouten
        assert len(nummers) == 20
        assert len(set(nummers)) == 20

    def test_ongeldige_reeks_geeft_400(self, app):
        status, _, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'x', 'jaar': 2026})
        assert status == 400
        status, _, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'factuur', 'jaar': 1900})
        assert status == 400

    def test_bestelling_reeks_is_kort_en_doorlopend(self, app):
        # Handmatige bestellingen krijgen een kort M-nummer dat NIET per jaar
        # reset: nr 2 (2026) telt door naar nr 3 in 2027, prefix blijft "M-".
        s1, b1, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'bestelling', 'jaar': 2026})
        s2, b2, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'bestelling', 'jaar': 2026})
        s3, b3, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'bestelling', 'jaar': 2027})
        assert (s1, s2, s3) == (200, 200, 200)
        assert b1['nummer'].startswith('M-') and '2026' not in b1['nummer']
        assert b2['nr'] == b1['nr'] + 1
        assert b3['nr'] == b2['nr'] + 1  # geen jaarreset

    def test_bestelling_vangnet_bestaand_nummer(self, app):
        # Staat er al een hoger bestel_nummer in de data (bijv. na restore),
        # dan geeft de reeks het volgende dáárboven uit — geen hergebruik.
        req(app, 'POST', '/api/data/bestellingen',
            body=[{'id': 1, 'bestel_nummer': 'M-0042'}])
        s, b, _ = req(app, 'POST', '/api/nextnr', body={'reeks': 'bestelling', 'jaar': 2026})
        assert s == 200
        assert b['nr'] == 43
        assert b['nummer'] == 'M-0043'


class TestRateLimit:
    def test_429_boven_de_limiet_met_retry_after(self, app):
        oud = srv._RATE_MAX
        srv._rate_buckets.clear()
        srv._RATE_MAX = 5
        try:
            statussen = [req(app, 'GET', '/api/data/hop_addities')[0] for _ in range(7)]
            assert statussen[:5] == [200] * 5
            assert 429 in statussen[5:]
            status, _, headers = req(app, 'GET', '/api/data/hop_addities')
            assert status == 429
            assert int(headers.get('Retry-After', '0')) >= 1
        finally:
            srv._RATE_MAX = oud
            srv._rate_buckets.clear()


class TestUpload:
    def test_geldige_upload_wordt_opgeslagen(self, app):
        inhoud = base64.b64encode(b'%PDF-1.4 test').decode()
        status, body, _ = req(app, 'POST', '/api/upload/factuur_test.pdf', body={'data': inhoud})
        assert status == 200 and body['ok'] is True
        assert (srv.UPLOAD_DIR / 'factuur_test.pdf').read_bytes() == b'%PDF-1.4 test'

    def test_verboden_extensie_en_traversal_geven_400(self, app):
        status, _, _ = req(app, 'POST', '/api/upload/shell.exe', body={'data': ''})
        assert status == 400
        status, _, _ = req(app, 'POST', '/api/upload/../buiten.pdf', body={'data': ''})
        assert status == 400

    def test_kapotte_base64_geeft_400(self, app):
        status, _, _ = req(app, 'POST', '/api/upload/x.pdf', body={'data': '@@geen-base64@@'})
        assert status == 400

    def test_delete_upload(self, app):
        (srv.UPLOAD_DIR / 'weg.pdf').write_bytes(b'x')
        status, _, _ = req(app, 'POST', '/api/delete_upload/weg.pdf', body={})
        assert status == 200
        assert not (srv.UPLOAD_DIR / 'weg.pdf').exists()


class TestSecureKeysHttp:
    def test_secrets_gemaskeerd_via_get_en_sentinel_merge_bij_post(self, app):
        status, _, _ = req(app, 'POST', '/api/data/smtp_creds',
                           body={'host': 'mail.x', 'password': 'supergeheim'})
        assert status == 200
        # GET maskeert het wachtwoord
        status, body, _ = req(app, 'GET', '/api/data/smtp_creds')
        assert status == 200
        assert body['password'] == srv._SECRET_SENTINEL
        assert body['host'] == 'mail.x'
        # POST met sentinel + zelfde bestemming → geheim blijft opgeslagen
        status, _, _ = req(app, 'POST', '/api/data/smtp_creds',
                           body={'host': 'Mail.X', 'password': srv._SECRET_SENTINEL,
                                 'fromName': 'Brouwerij'})
        assert status == 200
        opgeslagen = srv._read_json('smtp_creds')
        assert opgeslagen == {'host': 'Mail.X', 'password': 'supergeheim',
                              'fromName': 'Brouwerij'}
        # POST met sentinel + gewijzigde host → 400: het opgeslagen wachtwoord
        # gaat nooit mee naar een nieuw adres (ERP-plan 5.1), niets gewijzigd
        status, body, _ = req(app, 'POST', '/api/data/smtp_creds',
                              body={'host': 'nieuw.x', 'password': srv._SECRET_SENTINEL})
        assert status == 400 and body['error'] == 'secret_opnieuw_invoeren'
        assert srv._read_json('smtp_creds') == opgeslagen
        # Met een opnieuw ingevuld wachtwoord mag het adres wél wijzigen
        status, _, _ = req(app, 'POST', '/api/data/smtp_creds',
                           body={'host': 'nieuw.x', 'password': 'nieuwgeheim'})
        assert status == 200
        assert srv._read_json('smtp_creds') == {'host': 'nieuw.x', 'password': 'nieuwgeheim'}

    def test_sentinel_gaat_niet_naar_een_ander_adres(self, app):
        """/api/mail/test, /api/woocommerce/test en /api/commit vulden de
        sentinel in, ook bij een host/storeUrl uit het verzoek: het opgeslagen
        geheim ging zo naar een willekeurig adres."""
        assert req(app, 'POST', '/api/data/smtp_creds', body={
            'host': 'mail.legit', 'port': 587, 'username': 'u',
            'password': 'supergeheim', 'security': 'starttls'})[0] == 200
        luisteraar = socket.socket()
        luisteraar.bind(('127.0.0.1', 0))
        luisteraar.listen(1)
        luisteraar.settimeout(0.5)
        try:
            poort = luisteraar.getsockname()[1]
            status, body, _ = req(app, 'POST', '/api/mail/test', body={
                'host': '127.0.0.1', 'port': poort, 'username': 'u',
                'password': srv._SECRET_SENTINEL, 'security': 'none'})
            assert status == 400 and body['error'] == 'secret_opnieuw_invoeren'
            with pytest.raises(socket.timeout):
                luisteraar.accept()  # er is niet eens verbonden
        finally:
            luisteraar.close()
        # Beveiliging omlaag naar 'none' op dezelfde host telt ook
        status, body, _ = req(app, 'POST', '/api/mail/test', body={
            'host': 'mail.legit', 'port': 587, 'username': 'u',
            'password': srv._SECRET_SENTINEL, 'security': 'none'})
        assert status == 400 and body['error'] == 'secret_opnieuw_invoeren'

        wc = {'storeUrl': 'https://shop.example', 'consumerKey': 'ck_echt',
              'consumerSecret': 'cs_echt'}
        assert req(app, 'POST', '/api/data/woocommerce_creds', body=wc)[0] == 200
        try:
            self._wc_deel(app, wc)
        finally:
            req(app, 'POST', '/api/data/woocommerce_creds', body={})
            req(app, 'POST', '/api/data/smtp_creds', body={})

    @staticmethod
    def _wc_deel(app, wc):
        status, body, _ = req(app, 'POST', '/api/woocommerce/test', body={
            'storeUrl': 'https://kwaadaardig.example',
            'consumerKey': srv._SECRET_SENTINEL, 'consumerSecret': srv._SECRET_SENTINEL})
        assert status == 400 and body['error'] == 'secret_opnieuw_invoeren'
        # Commit: hele commit geweigerd, niets geschreven — ook de andere key niet
        req(app, 'POST', '/api/data/gn_codes', body=[{'id': 1, 'code': '2203'}])
        status, body, _ = req(app, 'POST', '/api/commit', body={'data': {
            'gn_codes': [],
            'woocommerce_creds': {'storeUrl': 'https://kwaadaardig.example',
                                  'consumerKey': srv._SECRET_SENTINEL,
                                  'consumerSecret': srv._SECRET_SENTINEL}}})
        assert status == 400 and body['key'] == 'woocommerce_creds'
        assert srv._read_json('woocommerce_creds') == wc
        assert srv._read_json('gn_codes') == [{'id': 1, 'code': '2203'}]
        # Zelfde winkel (andere schrijfwijze) met sentinel: gewoon opslaan
        status, _, _ = req(app, 'POST', '/api/commit', body={'data': {
            'woocommerce_creds': {'storeUrl': 'https://Shop.example/',
                                  'consumerKey': srv._SECRET_SENTINEL,
                                  'consumerSecret': srv._SECRET_SENTINEL,
                                  'importInterval': 30}}})
        assert status == 200
        assert srv._read_json('woocommerce_creds')['consumerSecret'] == 'cs_echt'

    def test_audit_log_wordt_server_side_geschreven(self, app):
        req(app, 'POST', '/api/data/recepten', body=[{'id': 1}])
        logs = list(srv.AUDIT_DIR.glob('audit_*.jsonl'))
        assert logs, 'server-audit ontbreekt'
        regels = [json.loads(r) for r in logs[0].read_text().splitlines() if r.strip()]
        assert any(r.get('key') == 'recepten' for r in regels)


class TestMollie:
    """Mollie-betaalproxy: bedrag-formattering, secrets-maskering en de
    validatie-/creds-gates die vóór de upstream-call worden geraakt (geen
    netwerk nodig — de echte betaal-call wordt niet getest)."""

    def test_amount_formattering(self):
        assert srv._mollie_amount(1050) == '10.50'
        assert srv._mollie_amount(5) == '0.05'
        assert srv._mollie_amount(100_000) == '1000.00'
        # Ongeldig: nul/negatief, booleans, niet-numeriek, absurd groot.
        assert srv._mollie_amount(0) is None
        assert srv._mollie_amount(-100) is None
        assert srv._mollie_amount(True) is None
        assert srv._mollie_amount('abc') is None
        assert srv._mollie_amount(200_000_000) is None

    def test_gebruikt_payment_links_endpoint(self):
        # De betaallink loopt via de Payment Links API (verloopt standaard niet),
        # niet via de kortlevende Payments API die na verlopen naar de website
        # (homepagina) doorstuurt.
        assert srv.MOLLIE_PAYMENT_LINKS_URL == 'https://api.mollie.com/v2/payment-links'

    def test_link_url_uit_response(self):
        # De deelbare URL komt uit _links.paymentLink.href (Payment Links API),
        # niet uit _links.checkout.href (Payments API).
        resp = {'id': 'pl_abc',
                '_links': {'paymentLink': {'href': 'https://useplink.com/payment/abc'}}}
        assert srv._mollie_link_url(resp) == 'https://useplink.com/payment/abc'
        # Ontbrekend/leeg/verkeerd veld of niet-http → None (caller geeft 502).
        assert srv._mollie_link_url({}) is None
        assert srv._mollie_link_url({'_links': {'checkout': {'href': 'https://x'}}}) is None
        assert srv._mollie_link_url({'_links': {'paymentLink': {'href': 'ftp://x'}}}) is None
        assert srv._mollie_link_url('nope') is None

    def test_mask_verbergt_apikey(self):
        masked = srv._mask_secrets(
            'mollie_creds',
            {'apiKey': 'live_geheim', 'enabled': True, 'redirectUrl': 'https://x.nl'})
        assert masked['apiKey'] == srv._SECRET_SENTINEL
        assert masked['enabled'] is True
        assert masked['redirectUrl'] == 'https://x.nl'

    def test_load_creds_weigert_ongeldige_key(self, app):
        req(app, 'POST', '/api/data/mollie_creds',
            body={'apiKey': 'zomaarwat', 'enabled': True, 'redirectUrl': ''})
        assert srv._load_mollie_creds() is None

    def test_payment_zonder_creds_401(self, app):
        req(app, 'POST', '/api/data/mollie_creds',
            body={'apiKey': '', 'enabled': False, 'redirectUrl': ''})
        st, _, _ = req(app, 'POST', '/api/mollie/payment',
                       body={'amountCent': 1000, 'description': 'x', 'redirectUrl': 'https://x.nl'})
        assert st == 401

    def test_payment_niet_ingeschakeld_403(self, app):
        req(app, 'POST', '/api/data/mollie_creds',
            body={'apiKey': 'test_abc', 'enabled': False, 'redirectUrl': 'https://x.nl'})
        st, _, _ = req(app, 'POST', '/api/mollie/payment',
                       body={'amountCent': 1000, 'description': 'x', 'redirectUrl': 'https://x.nl'})
        assert st == 403

    def test_payment_ongeldig_bedrag_400(self, app):
        req(app, 'POST', '/api/data/mollie_creds',
            body={'apiKey': 'test_abc', 'enabled': True, 'redirectUrl': 'https://x.nl'})
        st, _, _ = req(app, 'POST', '/api/mollie/payment',
                       body={'amountCent': 0, 'description': 'x', 'redirectUrl': 'https://x.nl'})
        assert st == 400

    def test_payment_ongeldige_redirect_400(self, app):
        req(app, 'POST', '/api/data/mollie_creds',
            body={'apiKey': 'test_abc', 'enabled': True, 'redirectUrl': 'https://x.nl'})
        st, _, _ = req(app, 'POST', '/api/mollie/payment',
                       body={'amountCent': 1000, 'description': 'x', 'redirectUrl': 'ftp://x'})
        assert st == 400

    def test_test_endpoint_weigert_verkeerd_keyformaat(self, app):
        # Geen netwerk: een key zonder test_/live_-prefix wordt lokaal geweigerd.
        st, body, _ = req(app, 'POST', '/api/mollie/test', body={'apiKey': 'nope'})
        assert st == 200 and body.get('ok') is False and body.get('detail') == 'format'


class TestSqliteOpslag:
    """SQLite-opslaglaag (ERP-plan 4.1): WAL, migratie, versies, backup."""

    def test_wal_mode_actief(self, app):
        assert srv._db().execute('PRAGMA journal_mode').fetchone()[0] == 'wal'

    def test_scalar_keys_round_trip(self, app):
        status, _, _ = req(app, 'POST', '/api/data/app_name', body='Proefbrouwerij')
        assert status == 200
        assert req(app, 'GET', '/api/data/app_name')[1] == 'Proefbrouwerij'
        status, _, _ = req(app, 'POST', '/api/data/app_logo', body=b'null')
        assert status == 200
        assert req(app, 'GET', '/api/data/app_logo')[1] is None

    def test_versie_header_is_hash_van_geserveerde_bytes(self, app):
        # Zelfde contract als vóór SQLite: X-Data-Version == sha256[:16] van
        # exact de bytes die GET serveert (niet-secure keys).
        req(app, 'POST', '/api/data/koel_logs', body=[{'id': 1, 'temp': 4.2}])
        with urllib.request.urlopen(app + '/api/data/koel_logs') as r:
            raw = r.read()
            versie = r.headers['X-Data-Version']
        assert versie == hashlib.sha256(raw).hexdigest()[:16]

    def test_lege_array_blijft_bestaan(self, app):
        # Een key met een lege array is een bestaande key (200, geen 404).
        req(app, 'POST', '/api/data/dry_hops', body=[])
        status, body, headers = req(app, 'GET', '/api/data/dry_hops')
        assert status == 200 and body == []
        assert headers.get('X-Data-Version') not in (None, '0')

    def test_migratie_importeert_en_verplaatst_json(self, app, tmp_path_factory):
        oud_data_dir = srv.DATA_DIR
        vers = tmp_path_factory.mktemp('migratie')
        (vers / 'batches.json').write_text(json.dumps([{'id': 7, 'naam': 'Tripel'}]))
        (vers / 'app_name.json').write_text('"Migratietest"')
        (vers / 'smtp_creds.json').write_text(json.dumps({'host': 'mail.x', 'password': 'geheim'}))
        (vers / 'kapot.json').write_text('{dit is geen json')
        srv.DATA_DIR = vers
        try:
            # Eerste request initialiseert de database en draait de migratie.
            status, body, _ = req(app, 'GET', '/api/data/batches')
            assert status == 200 and body == [{'id': 7, 'naam': 'Tripel'}]
            assert req(app, 'GET', '/api/data/app_name')[1] == 'Migratietest'
            # Gemigreerde credentials worden via GET gemaskeerd geserveerd
            status, creds, _ = req(app, 'GET', '/api/data/smtp_creds')
            assert status == 200 and creds['password'] == srv._SECRET_SENTINEL
            # Bronbestanden zijn verplaatst naar de veiligheidsmap
            assert not (vers / 'batches.json').exists()
            migratie_dir = vers / srv.JSON_MIGRATIE_DIRNAAM
            assert (migratie_dir / 'batches.json').exists()
            assert (migratie_dir / 'smtp_creds.json').exists()
            # Onleesbaar bestand blijft staan (niet stil weggegooid)
            assert (vers / 'kapot.json').exists()
            assert (vers / srv.DB_NAAM).exists()
        finally:
            srv.DATA_DIR = oud_data_dir

    def test_backup_exporteert_json_en_database(self, app):
        req(app, 'POST', '/api/data/gn_codes', body=[{'id': 1, 'code': '2203'}])
        status, body, _ = req(app, 'POST', '/api/backups/trigger', body={})
        assert status == 200
        dest = srv.BACKUP_DIR / body['date']
        assert json.loads((dest / 'gn_codes.json').read_text()) == [{'id': 1, 'code': '2203'}]
        assert (dest / srv.DB_NAAM).exists()

    def test_backup_download_zonder_ongemaskeerde_geheimen(self, app):
        """De download-ZIP (naar de browser) bevatte de credentials
        onversleuteld plus een db-kopie. De backup op schijf blijft volledig
        (restore leest daaruit), maar alleen voor de addon-gebruiker leesbaar."""
        import zipfile as _zipfile
        req(app, 'POST', '/api/data/gn_codes', body=[{'id': 1, 'code': '2203'}])
        assert req(app, 'POST', '/api/data/mollie_creds',
                   body={'apiKey': 'live_SUPERGEHEIM', 'enabled': True})[0] == 200
        try:
            status, body, _ = req(app, 'POST', '/api/backups/trigger', body={})
            assert status == 200
            datum = body['date']
            with urllib.request.urlopen(app + f'/api/backups/{datum}') as r:
                data = r.read()
            with _zipfile.ZipFile(io.BytesIO(data)) as zf:
                namen = zf.namelist()
                assert srv.DB_NAAM not in namen
                assert 'gn_codes.json' in namen
                mollie = json.loads(zf.read('mollie_creds.json'))
                assert mollie == {'apiKey': srv._SECRET_SENTINEL, 'enabled': True}
                assert all(b'live_SUPERGEHEIM' not in zf.read(n) for n in namen)
            dest = srv.BACKUP_DIR / datum
            # Op schijf versleuteld (ERP 5.8), maar wel volledig herstelbaar.
            envelop = json.loads((dest / 'mollie_creds.json').read_text())
            assert srv._is_versleuteld(envelop)
            assert b'live_SUPERGEHEIM' not in (dest / 'mollie_creds.json').read_bytes()
            assert srv._ontsleutel_waarde(envelop)['apiKey'] == 'live_SUPERGEHEIM'
            assert (dest / srv.DB_NAAM).exists()
            assert (dest / 'mollie_creds.json').stat().st_mode & 0o777 == 0o600
            assert dest.stat().st_mode & 0o777 == 0o700
        finally:
            req(app, 'POST', '/api/data/mollie_creds', body={})

    def test_retentie_bewaart_altijd_de_nieuwste_backups(self, app):
        """Het hele retentiebeleid hangt aan date.today(). Springt de klok van
        de host vooruit, dan valt élke backup buiten de termijn en wist één
        ronde alles — juist het vangnet dat dan overeind moet blijven."""
        import datetime as _dt
        for dag in range(1, 11):
            (srv.BACKUP_DIR / f'2026-03-{dag:02d}').mkdir(parents=True, exist_ok=True)
        (srv.AUDIT_DIR / 'audit_2026-03.jsonl').write_text('{}\n')
        voor = sorted(d.name for d in srv.BACKUP_DIR.iterdir() if d.is_dir())
        echt = _dt.date
        class KlokVooruit(_dt.date):
            @classmethod
            def today(cls):
                return echt(2046, 1, 1)  # twintig jaar vooruit
        srv.datetime.date = KlokVooruit
        try:
            srv._cleanup_backups()
            srv._cleanup_audit()
        finally:
            srv.datetime.date = echt
        na = sorted(d.name for d in srv.BACKUP_DIR.iterdir() if d.is_dir())
        # precies de nieuwste N blijven staan, de rest is opgeruimd
        assert na == voor[-srv._MIN_BACKUPS_BEWAREN:]
        assert len(na) == srv._MIN_BACKUPS_BEWAREN < len(voor)
        # en het auditspoor blijft ook bestaan
        assert (srv.AUDIT_DIR / 'audit_2026-03.jsonl').exists()

    def test_restore_zet_een_sleutel_terug_uit_backup(self, app):
        origineel = [{'id': 1770000000000001, 'naam': 'Testtripel', 'status': 'actief'},
                     {'id': 1770000000000002, 'naam': 'Testwit', 'status': 'actief'}]
        req(app, 'POST', '/api/data/producten', body=origineel)
        req(app, 'POST', '/api/data/water_addities', body=[{'id': 7}])
        status, body, _ = req(app, 'POST', '/api/backups/trigger', body={})
        assert status == 200
        datum = body['date']
        # Daarna gaat het mis: de lijst wordt overschreven (het scenario van de
        # productmigratie in 1.12.58) en een andere sleutel verandert legitiem.
        req(app, 'POST', '/api/data/producten', body=[{'id': 1, 'naam': 'Testblond'}])
        req(app, 'POST', '/api/data/water_addities', body=[{'id': 7}, {'id': 8}])
        status, body, hdrs = req(app, 'POST', '/api/backups/restore',
                                 body={'date': datum, 'key': 'producten'})
        assert status == 200 and body['ok'] and body['count'] == 2
        status, terug, hdrs = req(app, 'GET', '/api/data/producten')
        assert terug == origineel
        # De versie-header hoort bij de teruggezette inhoud
        assert hdrs.get('X-Data-Version') == body['version']
        # Alleen díe sleutel: de rest blijft de huidige stand
        assert req(app, 'GET', '/api/data/water_addities')[1] == [{'id': 7}, {'id': 8}]
        # Audit-regel
        regels = []
        for f in sorted(srv.AUDIT_DIR.glob('audit_*.jsonl')):
            regels += [json.loads(l) for l in f.read_text().splitlines() if l.strip()]
        assert any(r.get('actie') == 'backup_restore' and r.get('key') == 'producten'
                   and r.get('backup') == datum for r in regels)

    def test_restore_weigert_wat_niet_terug_mag(self, app):
        status, body, _ = req(app, 'POST', '/api/backups/trigger', body={})
        datum = body['date']
        # Onbekende datum / niet-bestaande backup
        assert req(app, 'POST', '/api/backups/restore',
                   body={'date': '1999-01-01', 'key': 'producten'})[0] == 404
        assert req(app, 'POST', '/api/backups/restore',
                   body={'date': 'gisteren', 'key': 'producten'})[0] == 400
        # Ongeldige / onbekende sleutel
        assert req(app, 'POST', '/api/backups/restore',
                   body={'date': datum, 'key': '../etc/passwd'})[0] == 400
        assert req(app, 'POST', '/api/backups/restore',
                   body={'date': datum, 'key': 'bestaat_niet'})[0] == 400
        # Append-only registraties, credentials en server-beheerde keys nooit
        # (een nummerreeks mag niet teruglopen)
        for key in ('journaal', 'haccp_vrijgaven', 'woocommerce_creds',
                    'nummer_reeksen', 'tank_setpoints', 'wc_import_status'):
            status, body, _ = req(app, 'POST', '/api/backups/restore',
                                  body={'date': datum, 'key': key})
            assert status == 422 and body['key'] == key
        # Sleutel die in die backup niet voorkomt
        assert req(app, 'POST', '/api/backups/restore',
                   body={'date': datum, 'key': 'dry_hops'})[0] in (404, 200)


class TestDeltaDubbeleIds:
    """Twee records met dezelfde id in één upsert leverden twee rijen op (de
    primaire sleutel is (key, seq), niet record_id). De key stond daarna met
    een dubbel record in de opslag en verloor permanent delta-ondersteuning;
    bij een append-only key was die dubbel niet meer weg te krijgen."""

    def _versie(self, app, key):
        return req(app, 'GET', f'/api/data/{key}')[2].get('X-Data-Version')

    def test_dubbele_id_in_upsert_wordt_geweigerd(self, app):
        req(app, 'POST', '/api/data/water_profielen', body=[{'id': 1, 'naam': 'start'}])
        ver = self._versie(app, 'water_profielen')
        status, body, _ = req(app, 'POST', '/api/delta/water_profielen',
                              body={'upsert': [{'id': 9, 'naam': 'een'}, {'id': 9, 'naam': 'twee'}],
                                    'delete': []},
                              headers={'X-Data-Version': ver})
        assert status == 400 and 'dubbele id' in body['error']
        # niets geschreven, en delta blijft gewoon werken
        assert req(app, 'GET', '/api/data/water_profielen')[1] == [{'id': 1, 'naam': 'start'}]
        status, _, _ = req(app, 'POST', '/api/delta/water_profielen',
                           body={'upsert': [{'id': 2, 'naam': 'normaal'}], 'delete': []},
                           headers={'X-Data-Version': ver})
        assert status == 200

    def test_zelfde_id_in_upsert_en_delete_wordt_geweigerd(self, app):
        req(app, 'POST', '/api/data/water_doelprofielen', body=[{'id': 1}])
        ver = self._versie(app, 'water_doelprofielen')
        status, body, _ = req(app, 'POST', '/api/delta/water_doelprofielen',
                              body={'upsert': [{'id': 1, 'naam': 'x'}], 'delete': [1]},
                              headers={'X-Data-Version': ver})
        assert status == 400
        assert req(app, 'GET', '/api/data/water_doelprofielen')[1] == [{'id': 1}]


class TestAppendOnlyDubbeleIds:
    """De append-only-guard vergeleek per id via een dict: bij een dubbele id
    bleef alleen de laatste over. `[vervalsing_X, origineel_X]` kwam zo door de
    controle, beide records werden opgeslagen (vervalsing vooraan, dus die
    vond de app) en daarna kon geen enkele payload meer voldoen — journaal of
    CCP-key voorgoed op slot. Nu een vergelijking per id als multiset, in élke
    schrijfweg (/api/data en /api/commit gaan allebei via _append_only_ok)."""

    @staticmethod
    def _reset(*keys):
        conn = srv._db()
        with conn:
            for key in keys:
                conn.execute('DELETE FROM records WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))

    def test_dubbele_id_via_data_wordt_geweigerd(self, app):
        key = 'haccp_sluitcontroles'
        orig = {'id': 1, 'oordeel': 'goedgekeurd'}
        vals = {'id': 1, 'oordeel': 'afgekeurd'}
        self._reset(key)
        try:
            assert req(app, 'POST', f'/api/data/{key}', body=[orig])[0] == 200
            status, body, _ = req(app, 'POST', f'/api/data/{key}', body=[vals, orig])
            assert status == 422 and body['error'] == 'append-only'
            assert req(app, 'GET', f'/api/data/{key}')[1] == [orig]
            # Gewoon aanvullen blijft kunnen: de key zit niet op slot.
            status, _, _ = req(app, 'POST', f'/api/data/{key}', body=[orig, {'id': 2}])
            assert status == 200
        finally:
            self._reset(key)

    def test_dubbele_id_via_commit_wordt_geweigerd(self, app):
        self._reset('journaal', 'onderdelen')
        try:
            status, body, _ = req(app, 'POST', '/api/commit', body={'data': {
                'journaal': [{'id': 5, 'debet_cent': 999}, {'id': 5, 'debet_cent': 100}],
                'onderdelen': [{'id': 1}],
            }})
            assert status == 422 and body['key'] == 'journaal'
            # Alles-of-niets: ook de andere key is niet geschreven.
            assert req(app, 'GET', '/api/data/journaal')[0] == 404
            assert req(app, 'GET', '/api/data/onderdelen')[0] == 404
        finally:
            self._reset('journaal', 'onderdelen')

    def test_id_als_kommagetal_is_dezelfde_id(self, app):
        """`1`, `1.0` en `1e0` zijn in Python drie teksten maar in de browser
        één getal. Een record met id 1.0 kwam zo als "nieuw" naast het
        origineel; de app zag twee keer id 1 en de key zat daarna op slot."""
        key = 'journaal'
        orig = {'id': 1, 'bedrag_cent': 10000}
        self._reset(key)
        try:
            assert req(app, 'POST', f'/api/data/{key}', body=[orig])[0] == 200
            rauw = b'[{"id":1,"bedrag_cent":10000},{"id":1.0,"bedrag_cent":1}]'
            status, body, _ = req(app, 'POST', f'/api/data/{key}', body=rauw)
            assert status == 422 and body['error'] == 'append-only'
            status, _, h = req(app, 'GET', f'/api/data/{key}')
            versie = h['X-Data-Version']
            for vorm in (b'1.0', b'1e0'):
                status, body, _ = req(app, 'POST', f'/api/delta/{key}',
                                      body=b'{"upsert":[{"id":' + vorm + b',"bedrag_cent":1}],"delete":[]}',
                                      headers={'X-Data-Version': versie})
                assert status == 400 and body['error'] == 'append-only'
            assert req(app, 'GET', f'/api/data/{key}')[1] == [orig]
            # Gewoon aanvullen blijft kunnen.
            assert req(app, 'POST', f'/api/data/{key}', body=[orig, {'id': 2}])[0] == 200
        finally:
            self._reset(key)

    def test_record_id_tekst(self):
        assert srv._record_id_tekst(1) == srv._record_id_tekst(1.0) == '1'
        assert srv._record_id_tekst(1.5) == '1.5'
        assert srv._record_id_tekst('1.0') == '1.0'      # tekst blijft tekst
        assert srv._record_id_tekst(None) is None
        assert srv._record_id_tekst(True) == 'True'

    def test_eerste_write_valt_ook_onder_de_controle(self, app):
        self._reset('haccp_vrijgaven')
        assert not srv._append_only_ok('haccp_vrijgaven', [{'id': 1, 'a': 1}, {'id': 1, 'a': 2}])
        assert srv._append_only_ok('haccp_vrijgaven', [{'id': 1}, {'id': 2}])

    def test_nieuwe_regel_zonder_id_en_losse_waarden_worden_geweigerd(self, app):
        key = 'haccp_afwijkingen'
        self._reset(key)
        srv._write_json(key, [{'id': 1}])
        try:
            assert not srv._append_only_ok(key, [{'id': 1}, {'omschrijving': 'zonder id'}])
            assert not srv._append_only_ok(key, [{'id': 1}, 'geen object'])
            # Id 1 en '1' zijn voor de opslag dezelfde record-id.
            assert not srv._append_only_ok(key, [{'id': 1}, {'id': '1'}])
            assert not srv._append_only_ok(key, [{'id': 1}, {'id': 2}, {'id': '2'}])
        finally:
            self._reset(key)

    def test_bestaande_dubbel_zet_de_key_niet_op_slot(self, app):
        """Een key die van vóór de controle al een dubbel bevat, blijft
        beschrijfbaar zolang beide varianten ongewijzigd meekomen."""
        key = 'haccp_etiketcontroles'
        a = {'id': 1, 'oordeel': 'goedgekeurd'}
        b = {'id': 1, 'oordeel': 'afgekeurd'}
        self._reset(key)
        srv._write_json(key, [b, a])
        try:
            # Wat de client terugstuurt (de GET-stand) plus een nieuw record.
            status, _, _ = req(app, 'POST', f'/api/data/{key}', body=[b, a, {'id': 2}])
            assert status == 200
            # Eén variant weglaten of er een derde naast zetten mag niet.
            assert not srv._append_only_ok(key, [a, {'id': 2}])
            assert not srv._append_only_ok(key, [b, a, {'id': 1, 'oordeel': 'x'}, {'id': 2}])
        finally:
            self._reset(key)


class TestLotcodeUniek:
    """Eén lotcode hoort bij één afvulsessie (HACCP-handboek §11.1). Twee
    apparaten met een verouderde stand kozen allebei L2431-B1, en de
    conflict-samenvoeging van de client nam beide records over: een recall op
    de fust-sessie raakte dan ook alle flessen. De server weigert zo'n
    schrijfactie in elke schrijfweg."""

    s1 = {'id': 1, 'batch_id': 7, 'sessie_nr': 1, 'lotcode': 'L2431-B1', 'status': 'open'}
    s2 = {'id': 2, 'batch_id': 7, 'sessie_nr': 1, 'lotcode': 'L2431-B1', 'status': 'open'}

    @staticmethod
    def _reset():
        conn = srv._db()
        with conn:
            for key in ('afvul_sessies', 'batch_notities'):
                conn.execute('DELETE FROM records WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))

    def _versie(self, app):
        return req(app, 'GET', '/api/data/afvul_sessies')[2].get('X-Data-Version')

    def test_helper_telt_alleen_nieuw_ontstane_dubbelen(self):
        assert srv._lotcode_dubbel([], [{'lotcode': 'L1-B1'}, {'lotcode': ' l1-b1'}]) == ['L1-B1']
        # Een dubbel die er al stond, blijft niet steken.
        oud = [{'lotcode': 'L1-B1'}, {'lotcode': 'L1-B1'}]
        assert srv._lotcode_dubbel(oud, oud + [{'lotcode': 'L1-B2'}]) == []
        # Lege codes en rommel tellen niet.
        assert srv._lotcode_dubbel([], [{'lotcode': ''}, {}, {'lotcode': None}, 'x']) == []
        assert srv._lotcode_guard_fout('batches', [self.s1, self.s2], []) is None

    def test_tweede_sessie_met_zelfde_lotcode_via_data(self, app):
        self._reset()
        try:
            assert req(app, 'POST', '/api/data/afvul_sessies', body=[self.s1])[0] == 200
            status, body, _ = req(app, 'POST', '/api/data/afvul_sessies', body=[self.s1, self.s2])
            assert status == 422
            assert body['reden'] == 'lotcode_dubbel' and body['lotcodes'] == ['L2431-B1']
            assert req(app, 'GET', '/api/data/afvul_sessies')[1] == [self.s1]
            # Met het volgende sessienummer gaat het wel.
            s2b = {**self.s2, 'sessie_nr': 2, 'lotcode': 'L2431-B2'}
            assert req(app, 'POST', '/api/data/afvul_sessies', body=[self.s1, s2b])[0] == 200
        finally:
            self._reset()

    def test_tweede_sessie_met_zelfde_lotcode_via_delta(self, app):
        self._reset()
        try:
            assert req(app, 'POST', '/api/data/afvul_sessies', body=[self.s1])[0] == 200
            status, body, _ = req(app, 'POST', '/api/delta/afvul_sessies',
                                  body={'upsert': [self.s2], 'delete': []},
                                  headers={'X-Data-Version': self._versie(app)})
            assert status == 422 and body['reden'] == 'lotcode_dubbel'
            assert req(app, 'GET', '/api/data/afvul_sessies')[1] == [self.s1]
        finally:
            self._reset()

    def test_commit_met_dubbele_lotcode_schrijft_niets(self, app):
        self._reset()
        try:
            assert req(app, 'POST', '/api/data/afvul_sessies', body=[self.s1])[0] == 200
            status, body, _ = req(app, 'POST', '/api/commit', body={
                'data': {'afvul_sessies': [self.s1, self.s2],
                         'batch_notities': [{'id': 1, 'tekst': 'mag niet landen'}]},
            })
            assert status == 422 and body['key'] == 'afvul_sessies'
            assert req(app, 'GET', '/api/data/afvul_sessies')[1] == [self.s1]
            assert req(app, 'GET', '/api/data/batch_notities')[0] == 404
        finally:
            self._reset()

    def test_bestaande_dubbel_blokkeert_afsluiten_niet(self, app):
        """Een dubbele code van vóór deze controle mag een andere sessie niet
        vastzetten: afsluiten (status + eindtijd) moet altijd kunnen."""
        self._reset()
        try:
            s3 = {'id': 3, 'batch_id': 8, 'sessie_nr': 1, 'lotcode': 'L2432-B1', 'status': 'open'}
            srv._write_json('afvul_sessies', [self.s1, self.s2, s3])
            dicht = {**s3, 'status': 'afgesloten', 'eind': '2026-09-25T12:00:00Z'}
            assert req(app, 'POST', '/api/data/afvul_sessies',
                       body=[self.s1, self.s2, dicht])[0] == 200
            ook_dicht = {**self.s1, 'status': 'afgesloten'}
            status, _, _ = req(app, 'POST', '/api/delta/afvul_sessies',
                               body={'upsert': [ook_dicht], 'delete': []},
                               headers={'X-Data-Version': self._versie(app)})
            assert status == 200
            # Een dérde sessie met die code is wél nieuw en wordt geweigerd.
            s4 = {**self.s2, 'id': 4}
            status, _, _ = req(app, 'POST', '/api/delta/afvul_sessies',
                               body={'upsert': [s4], 'delete': []},
                               headers={'X-Data-Version': self._versie(app)})
            assert status == 422
        finally:
            self._reset()


class TestBijlagen:
    """Bijlagen bij een geboekte factuur vallen onder de bewaarplicht."""

    def test_upload_overschrijft_geen_bestaande_bijlage(self, app):
        import base64
        eerste = base64.b64encode(b'factuur A').decode()
        tweede = base64.b64encode(b'factuur B').decode()
        assert req(app, 'POST', '/api/upload/bon.pdf', body={'data': eerste})[0] == 200
        status, body, _ = req(app, 'POST', '/api/upload/bon.pdf', body={'data': tweede})
        assert status == 200
        assert body['bestand'] == 'bon-1.pdf'          # uitgeweken naar een vrije naam
        assert (srv.UPLOAD_DIR / 'bon.pdf').read_bytes() == b'factuur A'
        assert (srv.UPLOAD_DIR / 'bon-1.pdf').read_bytes() == b'factuur B'

    def test_bijlage_van_een_geboekte_factuur_gaat_niet_weg(self, app):
        import base64
        req(app, 'POST', '/api/upload/bewijs.pdf', body={'data': base64.b64encode(b'x').decode()})
        req(app, 'POST', '/api/data/inkoop_facturen',
            body=[{'id': 1, 'leverancier': 'Mouterij', 'bijlage': {'naam': 'bon.pdf', 'bestand': 'bewijs.pdf'}}])
        status, body, _ = req(app, 'POST', '/api/delete_upload/bewijs.pdf', body={})
        assert status == 409 and body['key'] == 'inkoop_facturen'
        assert (srv.UPLOAD_DIR / 'bewijs.pdf').exists()
        # losgekoppeld van de factuur mag hij wél weg
        req(app, 'POST', '/api/data/inkoop_facturen', body=[{'id': 1, 'leverancier': 'Mouterij'}])
        assert req(app, 'POST', '/api/delete_upload/bewijs.pdf', body={})[0] == 200
        assert not (srv.UPLOAD_DIR / 'bewijs.pdf').exists()

    def test_etiketfoto_van_een_lot_gaat_niet_weg(self, app):
        # Een foto van het etiket bij een lot is bewijs voor de
        # traceerbaarheid: zolang het lot ernaar wijst, blijft hij staan.
        import base64
        req(app, 'POST', '/api/upload/etiket_zak.jpg', body={'data': base64.b64encode(b'jpg').decode()})
        req(app, 'POST', '/api/data/lots', body=[{'id': 7, 'ingredient_id': 1, 'lotnummer': 'L26-0412',
                                                    'etiket_fotos': [{'naam': 'zak.jpg', 'bestand': 'etiket_zak.jpg'}]}])
        status, body, _ = req(app, 'POST', '/api/delete_upload/etiket_zak.jpg', body={})
        assert status == 409 and body['key'] == 'lots'
        assert (srv.UPLOAD_DIR / 'etiket_zak.jpg').exists()
        req(app, 'POST', '/api/data/lots', body=[{'id': 7, 'ingredient_id': 1, 'lotnummer': 'L26-0412'}])
        assert req(app, 'POST', '/api/delete_upload/etiket_zak.jpg', body={})[0] == 200

    def test_uitbetalingsverslag_bij_een_banktransactie_gaat_niet_weg(self, app):
        # Het uitbetalingsverslag van Mollie e.d. hoort bij de transactie
        # (`verslag`): zolang die ernaar wijst, blijft de PDF staan — ook als
        # de uitbetaling (nog) niet is uitgesplitst.
        import base64
        req(app, 'POST', '/api/upload/psp_1.pdf', body={'data': base64.b64encode(b'%PDF-1.4').decode()})
        tx = {'id': 5, 'afschrift_id': 4, 'iban': 'NL12INGB0001234567', 'datum': '2026-09-10', 'type': 'C',
              'bedrag': 18.33, 'tegenpartij': 'Stichting Mollie Payments'}
        req(app, 'POST', '/api/data/bank_transacties', body=[{**tx, 'verslag': {
            'naam': 'settlement.pdf', 'bestand': 'psp_1.pdf', 'referentie': '19463891.2609.02', 'som_cent': 1833,
            'kosten': [{'nummer': 'MOL-NL-R2026.0001470611', 'cent': 117}]}}])
        status, body, _ = req(app, 'POST', '/api/delete_upload/psp_1.pdf', body={})
        assert status == 409 and body['key'] == 'bank_transacties'
        assert (srv.UPLOAD_DIR / 'psp_1.pdf').exists()
        req(app, 'POST', '/api/data/bank_transacties', body=[tx])
        assert req(app, 'POST', '/api/delete_upload/psp_1.pdf', body={})[0] == 200

    def test_etiketfoto_bij_ccp3_gaat_niet_weg(self, app):
        # De foto van het etiket bij een etiketcontrole is bewijs (CCP 3).
        srv._write_json('haccp_etiketcontroles', [{'id': 1, 'sessie_id': 1, 'batch_id': 1,
            'bijlagen': [{'naam': 'etiket.jpg', 'bestand': 'etiket_1.jpg', 'rol': 'etiket'}]}])
        try:
            assert srv._bijlage_in_gebruik('etiket_1.jpg') == 'haccp_etiketcontroles'
            assert srv._bijlage_in_gebruik('etiket_2.jpg') is None
        finally:
            conn = srv._db()
            with conn:
                conn.execute("DELETE FROM records WHERE key='haccp_etiketcontroles'")
                conn.execute("DELETE FROM versies WHERE key='haccp_etiketcontroles'")

    def test_bijlage_in_gebruik_negeert_een_kapotte_fotolijst(self, app):
        # Een lot met een rare waarde in etiket_fotos mag de controle niet laten vallen.
        req(app, 'POST', '/api/data/lots', body=[{'id': 8, 'etiket_fotos': 'geen-lijst'},
                                                 {'id': 9, 'etiket_fotos': [None, 3, {'bestand': 'ander.jpg'}]}])
        assert srv._bijlage_in_gebruik('nergens.jpg') is None
        assert srv._bijlage_in_gebruik('ander.jpg') == 'lots'
        req(app, 'POST', '/api/data/lots', body=[])


class TestHealth:
    def test_health_zonder_threads(self, app):
        status, body, _ = req(app, 'GET', '/api/health')
        assert status == 200
        # Onder pytest zijn de achtergrondthreads niet gestart
        assert body['threads'] is None
        assert body['data_dir'] is True
        assert body['ok'] is True
        assert isinstance(body['uptime_s'], int)

    def test_health_rapporteert_laatste_backup(self, app):
        # Geen hardcoded recente datums: de server maakt bij het starten zelf
        # een backupmap met de datum van vandaag, die lexicografisch wint van
        # elke testdatum in het verleden. Een ver-toekomstige datum sorteert
        # gegarandeerd als nieuwste — zo is de test datum-onafhankelijk.
        (srv.BACKUP_DIR / '2026-07-15').mkdir(exist_ok=True)
        (srv.BACKUP_DIR / '2099-12-31').mkdir(exist_ok=True)
        status, body, _ = req(app, 'GET', '/api/health')
        assert status == 200
        assert body['laatste_backup'] == '2099-12-31'

    def test_health_rapporteert_dode_thread(self, app):
        import threading as _t
        dood = _t.Thread(target=lambda: None)
        dood.start(); dood.join()
        srv._threads['backup'] = dood
        try:
            _, body, _ = req(app, 'GET', '/api/health')
            assert body['threads'] == {'backup': False}
            assert body['ok'] is False
        finally:
            srv._threads.clear()


class TestDelta:
    """Delta-sync per record (ERP-plan 4.3): POST /api/delta/<key>."""

    def _seed(self, app, key, records):
        status, body, _ = req(app, 'POST', f'/api/data/{key}', body=records)
        assert status == 200
        return body['version']

    def test_upsert_delete_en_volgorde(self, app):
        ver = self._seed(app, 'haccp_capa', [
            {'id': 1, 'n': 'a'}, {'id': 2, 'n': 'b'}, {'id': 3, 'n': 'c'}])
        status, body, _ = req(app, 'POST', '/api/delta/haccp_capa',
                              body={'upsert': [{'id': 2, 'n': 'B'}, {'id': 4, 'n': 'd'}],
                                    'delete': [1]},
                              headers={'X-Data-Version': ver})
        assert status == 200 and body['records'] == 3
        status, data, headers = req(app, 'GET', '/api/data/haccp_capa')
        # Update behoudt positie, nieuw record komt achteraan
        assert data == [{'id': 2, 'n': 'B'}, {'id': 3, 'n': 'c'}, {'id': 4, 'n': 'd'}]
        # Nieuwe versie is consistent met wat GET serveert
        assert headers['X-Data-Version'] == body['version']

    def test_verouderde_versie_geeft_409(self, app):
        ver = self._seed(app, 'koel_logs', [{'id': 1}])
        req(app, 'POST', '/api/delta/koel_logs',
            body={'upsert': [{'id': 2}], 'delete': []}, headers={'X-Data-Version': ver})
        status, _, _ = req(app, 'POST', '/api/delta/koel_logs',
                           body={'upsert': [], 'delete': [1]}, headers={'X-Data-Version': ver})
        assert status == 409
        assert req(app, 'GET', '/api/data/koel_logs')[1] == [{'id': 1}, {'id': 2}]

    def test_fallback_signalen_400_en_404(self, app):
        # Zonder X-Data-Version → 400 (client valt terug op volledige POST)
        self._seed(app, 'dry_hops', [{'id': 1}])
        ver = req(app, 'GET', '/api/data/dry_hops')[2]['X-Data-Version']
        assert req(app, 'POST', '/api/delta/dry_hops',
                   body={'upsert': [], 'delete': []})[0] == 400
        # Onbekende key of geen array → 404
        assert req(app, 'POST', '/api/delta/bestaat_niet_delta',
                   body={'upsert': [], 'delete': []},
                   headers={'X-Data-Version': '0'})[0] == 404
        # Record zonder id → 400
        assert req(app, 'POST', '/api/delta/dry_hops',
                   body={'upsert': [{'zonder': 'id'}], 'delete': []},
                   headers={'X-Data-Version': ver})[0] == 400

    def test_append_only_via_delta(self, app):
        srv._write_json('journaal', [{'id': 10, 'netto_cent': 1}])
        ver = req(app, 'GET', '/api/data/journaal')[2]['X-Data-Version']
        # Aanvullen met een nieuw record mag
        status, body, _ = req(app, 'POST', '/api/delta/journaal',
                              body={'upsert': [{'id': 11, 'netto_cent': 2}], 'delete': []},
                              headers={'X-Data-Version': ver})
        assert status == 200
        # Bestaand record wijzigen of verwijderen → 400 (volledige POST geeft het canonieke 422)
        ver = body['version']
        assert req(app, 'POST', '/api/delta/journaal',
                   body={'upsert': [{'id': 10, 'netto_cent': 999}], 'delete': []},
                   headers={'X-Data-Version': ver})[0] == 400
        assert req(app, 'POST', '/api/delta/journaal',
                   body={'upsert': [], 'delete': [10]},
                   headers={'X-Data-Version': ver})[0] == 400

    def test_delta_respecteert_rollen(self, app):
        ver = self._seed(app, 'verkoop_facturen', [])
        status, _, _ = req(app, 'POST', '/api/data/gebruikers_rollen',
                           body={'gebruikers': {'piet': 'productie'}},
                           headers={'X-Remote-User-Name': 'admin'})
        assert status == 200
        try:
            status, body, _ = req(app, 'POST', '/api/delta/verkoop_facturen',
                                  body={'upsert': [{'id': 1}], 'delete': []},
                                  headers={'X-Data-Version': ver,
                                           'X-Remote-User-Name': 'piet'})
            assert status == 403 and body['reden'] == 'rol'
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={},
                       headers={'X-Remote-User-Name': 'admin'})[0] == 200


class TestRollen:
    """Gebruikers & rollen (ERP-plan 4.2): server-side afdwinging per rol."""

    ADMIN = {'X-Remote-User-Name': 'admin'}
    CONFIG = {'gebruikers': {'admin': 'beheer', 'kees': 'alleen_lezen',
                             'piet': 'productie', 'fien': 'boekhouding'}}

    def _zet_config(self, app, config=None):
        status, _, _ = req(app, 'POST', '/api/data/gebruikers_rollen',
                           body=self.CONFIG if config is None else config,
                           headers=self.ADMIN)
        return status

    def _reset(self, app):
        assert req(app, 'POST', '/api/data/gebruikers_rollen', body={},
                   headers=self.ADMIN)[0] == 200

    def test_rol_helpers(self):
        assert srv._rol_mag_key('beheer', 'smtp_creds')
        assert srv._rol_mag_key('boekhouding', 'verkoop_facturen')
        assert not srv._rol_mag_key('boekhouding', 'smtp_creds')
        assert not srv._rol_mag_key('productie', 'verkoop_facturen')
        assert srv._rol_mag_key('productie', 'batches')
        assert srv._rol_mag_key('boekhouding', 'batches')  # gedeelde key
        assert not srv._rol_mag_key('alleen_lezen', 'batches')
        # Configvalidatie: typfout in rol mag nooit stil doorglippen
        assert srv._rollen_config_geldig({'gebruikers': {'x': 'beheer'}})
        assert not srv._rollen_config_geldig({'gebruikers': {'x': 'admin'}})
        assert not srv._rollen_config_geldig({'standaard_rol': 'root'})
        assert not srv._rollen_config_geldig([])
        # Lockout: schrijver moet zelf beheer houden
        assert srv._rollen_lockout('admin', {'standaard_rol': 'alleen_lezen'})
        assert not srv._rollen_lockout('admin', {'gebruikers': {'admin': 'beheer'},
                                                 'standaard_rol': 'alleen_lezen'})
        assert not srv._rollen_lockout('', {'standaard_rol': 'alleen_lezen'})
        # Namen hoofdletterongevoelig, zoals HA ze vergelijkt
        assert not srv._rollen_lockout('Admin', {'gebruikers': {'admin': 'beheer'},
                                                 'standaard_rol': 'alleen_lezen'})
        assert srv._rollen_lockout('ADMIN', {'gebruikers': {'admin': 'productie'}})
        # Twee schrijfwijzen van één naam zijn dubbelzinnig → ongeldig
        assert not srv._rollen_config_geldig({'gebruikers': {'jan': 'productie',
                                                             'Jan': 'beheer'}})
        assert srv._rol_uit_tabel({'Jan': 'productie'}, 'jan') == 'productie'
        assert srv._rol_uit_tabel({'Jan': 'productie', 'JAN': 'beheer'}, 'jan') == 'alleen_lezen'
        assert srv._rol_uit_tabel({'Jan': 'productie', 'JAN': 'beheer'}, 'JAN') == 'beheer'
        assert srv._rol_uit_tabel({'jan': 'productie'}, 'piet') is None

    def test_app_kent_dezelfde_rolsleutels(self):
        # De app slaat automatische schrijfacties (Brewfather-sync, klant-
        # koppeling, login-auditregel) over voor een rol die ze niet mag —
        # met een spiegel van deze lijsten in src/utils/rollen.ts. Lopen ze
        # uit elkaar, dan krijgt een gebruiker weer 'geen rechten'-meldingen.
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'rollen.ts').read_text(encoding='utf-8')

        def lijst(naam):
            blok = bron.split(f'export const {naam}')[1].split('= [', 1)[1].split(']')[0]
            return set(re.findall(r"'(\w+)'", blok))
        assert lijst('BEHEER_KEYS') == set(srv._BEHEER_KEYS)
        assert lijst('FINANCIELE_KEYS') == set(srv._FINANCIELE_KEYS)

    def test_zonder_config_is_iedereen_beheer(self, app):
        status, body, _ = req(app, 'GET', '/api/whoami',
                              headers={'X-Remote-User-Name': 'wildvreemde'})
        assert status == 200
        assert body == {'gebruiker': 'wildvreemde', 'rol': 'beheer', 'sessie': False}

    def test_whoami_en_afdwinging_per_rol(self, app):
        assert self._zet_config(app) == 200
        try:
            # whoami rapporteert de toegewezen rol
            _, body, _ = req(app, 'GET', '/api/whoami',
                             headers={'X-Remote-User-Name': 'kees'})
            assert body == {'gebruiker': 'kees', 'rol': 'alleen_lezen', 'sessie': False}
            # Andere schrijfwijze = zelfde HA-account = zelfde rol (geen
            # terugval op de standaardrol beheer)
            _, body, _ = req(app, 'GET', '/api/whoami',
                             headers={'X-Remote-User-Name': 'KEES'})
            assert body['rol'] == 'alleen_lezen'
            # alleen_lezen: GET ok, elke POST 403
            assert req(app, 'GET', '/api/data/batches',
                       headers={'X-Remote-User-Name': 'kees'})[0] in (200, 404)
            status, body, _ = req(app, 'POST', '/api/data/water_addities', body=[],
                                  headers={'X-Remote-User-Name': 'kees'})
            assert status == 403 and body['reden'] == 'rol'
            # productie: gedeelde key ok, financiële key en nextnr 403
            piet = {'X-Remote-User-Name': 'piet'}
            assert req(app, 'POST', '/api/data/water_addities', body=[],
                       headers=piet)[0] == 200
            # De brouwer vult de CCP-registraties zelf in, maar de kritische
            # grenzen erachter zijn beleid en dus beheer-only.
            assert req(app, 'POST', '/api/data/afvul_sessies', body=[],
                       headers=piet)[0] == 200
            status, body, _ = req(app, 'POST', '/api/data/haccp_instellingen',
                                  body={'ff_marge_sg': 0.05}, headers=piet)
            assert status == 403 and body['reden'] == 'rol'
            assert req(app, 'POST', '/api/data/verkoop_facturen', body=[],
                       headers=piet)[0] == 403
            assert req(app, 'POST', '/api/nextnr',
                       body={'reeks': 'factuur', 'jaar': 2026}, headers=piet)[0] == 403
            # ... maar een bestelnummer (handmatige bestelling) en de bijlagen
            # bij een afboeking/vernietiging (Douane §7.2.3) mag productie wél
            assert req(app, 'POST', '/api/nextnr',
                       body={'reeks': 'bestelling', 'jaar': 2026}, headers=piet)[0] == 200
            pdf = {'data': base64.b64encode(b'%PDF-1.4 verklaring').decode()}
            status, body, _ = req(app, 'POST', '/api/upload/verlies_rol_1.pdf',
                                  body=pdf, headers=piet)
            assert status == 200
            assert req(app, 'POST', '/api/delete_upload/' + body['bestand'],
                       body={}, headers=piet)[0] == 200
            status, body, _ = req(app, 'POST', '/api/upload/afboek_rol_1.pdf',
                                  body=pdf, headers=piet)
            assert status == 200
            # Factuurbijlagen blijven bij boekhouding
            status, body, _ = req(app, 'POST', '/api/upload/123_factuur.pdf',
                                  body=pdf, headers=piet)
            assert status == 403 and body['reden'] == 'rol'
            (srv.UPLOAD_DIR / 'ontvangst_rol.pdf').write_bytes(b'x')
            assert req(app, 'POST', '/api/delete_upload/ontvangst_rol.pdf',
                       body={}, headers=piet)[0] == 403
            assert (srv.UPLOAD_DIR / 'ontvangst_rol.pdf').exists()
            # boekhouding: financiële key ok, beheer-key en mail-test 403
            fien = {'X-Remote-User-Name': 'fien'}
            assert req(app, 'POST', '/api/data/verkoop_facturen', body=[],
                       headers=fien)[0] == 200
            assert req(app, 'POST', '/api/data/smtp_creds', body={'host': 'x'},
                       headers=fien)[0] == 403
            assert req(app, 'POST', '/api/mail/test', body={'host': 'x', 'port': 25},
                       headers=fien)[0] == 403
            # backup-download is beheer-only
            assert req(app, 'GET', '/api/backups', headers=fien)[0] == 403
            assert req(app, 'GET', '/api/backups', headers=self.ADMIN)[0] == 200
            # ... en één sleutel terugzetten uit een backup ook
            status, body, _ = req(app, 'POST', '/api/backups/restore',
                                  body={'date': '2026-01-01', 'key': 'producten'}, headers=fien)
            assert status == 403 and body['reden'] == 'rol'
        finally:
            self._reset(app)

    def test_commit_weigert_verboden_key_integraal(self, app):
        assert self._zet_config(app) == 200
        try:
            piet = {'X-Remote-User-Name': 'piet'}
            status, body, _ = req(app, 'POST', '/api/commit', body={
                'data': {'water_addities': [{'id': 1}], 'verkoop_facturen': []},
            }, headers=piet)
            assert status == 403 and body['key'] == 'verkoop_facturen'
            # Niets geschreven — ook de toegestane key niet
            assert req(app, 'GET', '/api/data/water_addities')[1] == []
        finally:
            self._reset(app)

    def test_rollenbeheer_zelf_alleen_beheer_en_lockout_guard(self, app):
        assert self._zet_config(app) == 200
        try:
            # Niet-beheer mag de rollen niet wijzigen
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={},
                       headers={'X-Remote-User-Name': 'fien'})[0] == 403
            # Ongeldige rolwaarde → 422
            assert self._zet_config(app, {'gebruikers': {'admin': 'root'}}) == 422
            # Beheerder kan zichzelf niet uit beheer zetten → 422
            status, body, _ = req(app, 'POST', '/api/data/gebruikers_rollen',
                                  body={'gebruikers': {'admin': 'productie'}},
                                  headers=self.ADMIN)
            assert status == 422 and body['error'] == 'rollen-lockout'
            # Standaardrol geldt voor niet-vermelde gebruikers
            assert self._zet_config(app, {'gebruikers': {'admin': 'beheer'},
                                          'standaard_rol': 'alleen_lezen'}) == 200
            assert req(app, 'POST', '/api/data/water_addities', body=[],
                       headers={'X-Remote-User-Name': 'onbekend'})[0] == 403
        finally:
            self._reset(app)

    def test_restore_rollen_respecteert_lockout(self, app):
        """/api/backups/restore schreef gebruikers_rollen terug zonder de
        rollenvalidatie en de lockout-guard van /api/data: een beheerder kon
        zichzelf zo uit beheer zetten, zonder weg terug in de app."""
        jan = {'X-Remote-User-Name': 'jan'}
        assert self._zet_config(app, {'gebruikers': {'admin': 'beheer', 'jan': 'beheer'}}) == 200
        # Stand in de backup: admin is (door jan) productie gemaakt
        assert req(app, 'POST', '/api/data/gebruikers_rollen',
                   body={'gebruikers': {'admin': 'productie', 'jan': 'beheer'}},
                   headers=jan)[0] == 200
        status, body, _ = req(app, 'POST', '/api/backups/trigger', body={}, headers=jan)
        assert status == 200
        datum = body['date']
        try:
            huidig = {'gebruikers': {'admin': 'beheer', 'jan': 'beheer'}}
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body=huidig,
                       headers=jan)[0] == 200
            status, body, _ = req(app, 'POST', '/api/backups/restore',
                                  body={'date': datum, 'key': 'gebruikers_rollen'},
                                  headers=self.ADMIN)
            assert status == 422 and body['error'] == 'rollen-lockout'
            assert req(app, 'GET', '/api/data/gebruikers_rollen')[1] == huidig
            assert req(app, 'GET', '/api/whoami', headers=self.ADMIN)[1]['rol'] == 'beheer'
            # Wie in die backup zelf beheer houdt, kan hem gewoon terugzetten
            status, body, _ = req(app, 'POST', '/api/backups/restore',
                                  body={'date': datum, 'key': 'gebruikers_rollen'},
                                  headers=jan)
            assert status == 200 and body['ok']
            assert req(app, 'GET', '/api/whoami', headers=self.ADMIN)[1]['rol'] == 'productie'
        finally:
            # Zonder ingress-gebruiker (buiten HA) is er geen lockout-risico
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={})[0] == 200


class TestBankAfschriften:
    """Bewaarde bankafschriften: `bank_transacties` (de regels) en
    `bank_afschriften` (de ingelezen bestanden). Financiële data: lijsten,
    alleen boekhouding en beheer schrijven."""

    ADMIN = {'X-Remote-User-Name': 'admin'}
    CONFIG = {'gebruikers': {'admin': 'beheer', 'piet': 'productie', 'fien': 'boekhouding'}}
    TX = [{'id': 1759, 'afschrift_id': 1758, 'iban': 'NL12INGB0001234567', 'datum': '2026-09-28',
           'type': 'D', 'bedrag': 229.69, 'referentie': 'BTWQ2', 'tegenpartij': 'Belastingdienst',
           'omschrijving': 'Omzetbelasting', 'gekoppeldBtwPeriode': '2026-Q2', 'autoGematcht': True}]
    AFSCHRIFT = [{'id': 1758, 'iban': 'NL12INGB0001234567', 'referentie': 'DEKADE', 'afschriftNr': '00042',
                  'beginsaldo': 3200, 'eindsaldo': 2970.31, 'van': '2026-09-28', 'tot': '2026-09-28',
                  'geimporteerd_op': '2026-10-07T09:00:00Z', 'aantal': 1, 'nieuw': 1,
                  'overgeslagen': 0, 'transactie_ids': [1759], 'vorig_eindsaldo': None}]

    def test_containertype_is_een_lijst(self):
        for key in ('bank_transacties', 'bank_afschriften'):
            assert srv._payload_geldig(key, [])
            assert not srv._payload_geldig(key, {})
            assert not srv._payload_geldig(key, 'x')

    def test_financiele_keys(self):
        for key in ('bank_transacties', 'bank_afschriften'):
            assert key in srv._FINANCIELE_KEYS
            assert key not in srv._BEHEER_KEYS
            assert srv._rol_mag_key('boekhouding', key)
            assert not srv._rol_mag_key('productie', key)
            assert not srv._rol_mag_key('alleen_lezen', key)

    def test_geen_lijst_geeft_422(self, app):
        for key in ('bank_transacties', 'bank_afschriften'):
            status, body, _ = req(app, 'POST', f'/api/data/{key}', body={'transacties': []})
            assert status == 422 and body['key'] == key

    def test_round_trip_en_delta(self, app):
        status, body, _ = req(app, 'POST', '/api/data/bank_afschriften', body=self.AFSCHRIFT)
        assert status == 200
        status, body, _ = req(app, 'POST', '/api/data/bank_transacties', body=self.TX)
        assert status == 200
        assert req(app, 'GET', '/api/data/bank_transacties')[1] == self.TX
        assert req(app, 'GET', '/api/data/bank_afschriften')[1] == self.AFSCHRIFT
        # Een volgend afschrift gaat als delta (alleen de nieuwe regels erbij)
        nieuw = {**self.TX[0], 'id': 1760, 'referentie': 'HOEK79', 'type': 'C', 'bedrag': 496.1}
        status, body, _ = req(app, 'POST', '/api/delta/bank_transacties',
                              body={'upsert': [nieuw], 'delete': []},
                              headers={'X-Data-Version': body['version']})
        assert status == 200 and body['records'] == 2
        # Afschrift verwijderen = zijn transacties weg, ook via delta
        status, body, _ = req(app, 'POST', '/api/delta/bank_transacties',
                              body={'upsert': [], 'delete': [1759, 1760]},
                              headers={'X-Data-Version': body['version']})
        assert status == 200 and body['records'] == 0
        assert req(app, 'POST', '/api/data/bank_afschriften', body=[])[0] == 200

    def test_productie_mag_niet_schrijven_boekhouding_wel(self, app):
        assert req(app, 'POST', '/api/data/gebruikers_rollen', body=self.CONFIG,
                   headers=self.ADMIN)[0] == 200
        try:
            piet = {'X-Remote-User-Name': 'piet'}
            fien = {'X-Remote-User-Name': 'fien'}
            for key, waarde in (('bank_transacties', self.TX), ('bank_afschriften', self.AFSCHRIFT)):
                status, body, _ = req(app, 'POST', f'/api/data/{key}', body=waarde, headers=piet)
                assert status == 403 and body['reden'] == 'rol'
                assert req(app, 'POST', f'/api/data/{key}', body=waarde, headers=fien)[0] == 200
                # lezen mag iedereen (de bankpagina toont ze; schrijven is het punt)
                assert req(app, 'GET', f'/api/data/{key}', headers=piet)[0] == 200
            # Ook in één commit met een gedeelde key: integraal geweigerd
            status, body, _ = req(app, 'POST', '/api/commit', body={
                'data': {'koel_logs': [], 'bank_transacties': []},
            }, headers=piet)
            assert status == 403 and body['key'] == 'bank_transacties'
            assert req(app, 'GET', '/api/data/bank_transacties')[1] == self.TX
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={},
                       headers=self.ADMIN)[0] == 200
            for key in ('bank_transacties', 'bank_afschriften'):
                assert req(app, 'POST', f'/api/data/{key}', body=[])[0] == 200


class TestDirectLogin:
    """Directe-toegangspoort: HA-login met sessiecookie i.p.v. ingress."""

    def _login(self, app_direct, gebruiker='jasper', wachtwoord='geheim'):
        """Log in met gemockte HA-auth; geeft (status, cookie-header) terug."""
        status, _, headers = req(app_direct, 'POST', '/api/login',
                                 body={'username': gebruiker, 'password': wachtwoord})
        set_cookie = headers.get('Set-Cookie', '')
        return status, set_cookie.split(';')[0] if set_cookie else ''

    def _met_mock_auth(self, uitkomst_fout='ongeldig'):
        """Contextmanager-achtige setup: SUPERVISOR_TOKEN + gemockte auth."""
        import os as _os
        echt = srv._ha_auth_check
        srv._ha_auth_check = (lambda u, w:
                              'ok' if (u, w) == ('jasper', 'geheim') else uitkomst_fout)
        _os.environ['SUPERVISOR_TOKEN'] = 'testtoken'
        def herstel():
            srv._ha_auth_check = echt
            _os.environ.pop('SUPERVISOR_TOKEN', None)
            srv._login_pogingen.clear()
        return herstel

    def test_zonder_sessie_loginpagina_en_401(self, app_direct):
        with urllib.request.urlopen(app_direct + '/') as r:
            assert r.status == 200
            assert 'text/html' in r.headers.get('Content-Type', '')
            assert 'Inloggen' in r.read().decode('utf-8')
        assert req(app_direct, 'GET', '/api/data/batches')[0] == 401
        assert req(app_direct, 'POST', '/api/data/batches', body=[])[0] == 401

    def test_login_zonder_supervisor_geeft_503(self, app_direct):
        srv._login_pogingen.clear()
        status, _, _ = req(app_direct, 'POST', '/api/login',
                           body={'username': 'x', 'password': 'y'})
        assert status == 503

    def test_login_sessie_rollen_en_logout(self, app_direct, app):
        herstel = self._met_mock_auth()
        try:
            # Fout wachtwoord → 401, goed → 200 met cookie
            assert self._login(app_direct, wachtwoord='fout')[0] == 401
            status, cookie = self._login(app_direct)
            assert status == 200 and cookie.startswith(srv.SESSIE_COOKIE + '=')
            # Met sessie werkt de API; whoami meldt de sessiegebruiker
            assert req(app_direct, 'GET', '/api/data/hop_addities',
                       headers={'Cookie': cookie})[0] in (200, 404)
            status, wie, _ = req(app_direct, 'GET', '/api/whoami',
                                 headers={'Cookie': cookie})
            assert wie == {'gebruiker': 'jasper', 'rol': 'beheer', 'sessie': True}
            # Header-spoofing wordt op deze poort genegeerd
            _, wie2, _ = req(app_direct, 'GET', '/api/whoami',
                             headers={'Cookie': cookie, 'X-Remote-User-Name': 'hacker'})
            assert wie2['gebruiker'] == 'jasper'
            # Rollen gelden ook voor sessiegebruikers
            assert req(app, 'POST', '/api/data/gebruikers_rollen',
                       body={'gebruikers': {'jasper': 'productie'}})[0] == 200
            try:
                status, body, _ = req(app_direct, 'POST', '/api/data/verkoop_facturen',
                                      body=[], headers={'Cookie': cookie})
                assert status == 403 and body['reden'] == 'rol'
            finally:
                assert req(app, 'POST', '/api/data/gebruikers_rollen', body={})[0] == 200
            # Uitloggen beëindigt de sessie
            assert req(app_direct, 'POST', '/api/logout',
                       headers={'Cookie': cookie})[0] == 200
            assert req(app_direct, 'GET', '/api/whoami',
                       headers={'Cookie': cookie})[0] == 401
        finally:
            herstel()

    def test_auth_backend_fout_geeft_502_geen_401(self, app_direct):
        # auth_api niet actief (Supervisor 403) → 502 met detail, duidelijk
        # te onderscheiden van verkeerde credentials; telt niet mee voor de
        # brute-force-limiet.
        herstel = self._met_mock_auth(uitkomst_fout='geweigerd')
        try:
            status, body, _ = req(app_direct, 'POST', '/api/login',
                                  body={'username': 'jasper', 'password': 'fout'})
            assert status == 502 and body['detail'] == 'geweigerd'
            assert not srv._login_pogingen.get('127.0.0.1')
        finally:
            herstel()

    def test_login_rate_limit(self, app_direct):
        herstel = self._met_mock_auth()
        try:
            for _ in range(srv._LOGIN_RATE_MAX):
                assert self._login(app_direct, wachtwoord='fout')[0] == 401
            status, _, headers = req(app_direct, 'POST', '/api/login',
                                     body={'username': 'jasper', 'password': 'fout'})
            assert status == 429
            assert int(headers.get('Retry-After', '0')) >= 1
        finally:
            herstel()

    def test_gelijktijdige_pogingen_tellen_meteen_mee(self, app_direct):
        """De limiet telde alleen afgeronde mislukkingen: een burst
        gelijktijdige pogingen kwam helemaal langs de controle voordat de
        (trage) wachtwoordcontrole er één had afgewezen."""
        from concurrent.futures import ThreadPoolExecutor
        herstel = self._met_mock_auth()
        aanroepen = []
        teller_lock = threading.Lock()

        def trage_auth(u, w):
            with teller_lock:
                aanroepen.append(u)
            time.sleep(0.2)
            return 'ongeldig'
        srv._ha_auth_check = trage_auth
        srv._login_pogingen.clear()
        try:
            def poging(_):
                return req(app_direct, 'POST', '/api/login',
                           body={'username': 'jasper', 'password': 'fout'})[0]
            with ThreadPoolExecutor(max_workers=30) as pool:
                statussen = list(pool.map(poging, range(30)))
            assert len(aanroepen) <= srv._LOGIN_RATE_MAX
            assert statussen.count(401) == len(aanroepen)
            assert statussen.count(429) == 30 - len(aanroepen)
        finally:
            herstel()

    def test_login_hoofdletterongevoelig_houdt_eigen_rol(self, app_direct, app):
        """HA vergelijkt gebruikersnamen met strip + casefold: 'Jasper' logt
        in op het account 'jasper'. Die sessie hoort bij 'jasper' en krijgt
        diens rol — niet de standaardrol (beheer) van een onbekende naam."""
        herstel = self._met_mock_auth()
        srv._ha_auth_check = (lambda u, w: 'ok'
                              if (u.strip().casefold(), w) == ('jasper', 'geheim')
                              else 'ongeldig')
        assert req(app, 'POST', '/api/data/gebruikers_rollen',
                   body={'gebruikers': {'jasper': 'productie'}})[0] == 200
        try:
            for schrijfwijze in ('Jasper', 'JASPER'):
                status, cookie = self._login(app_direct, gebruiker=schrijfwijze)
                assert status == 200
                _, wie, _ = req(app_direct, 'GET', '/api/whoami',
                                headers={'Cookie': cookie})
                assert wie == {'gebruiker': 'jasper', 'rol': 'productie', 'sessie': True}
                assert req(app_direct, 'POST', '/api/data/verkoop_facturen', body=[],
                           headers={'Cookie': cookie})[0] == 403
                assert req(app_direct, 'POST', '/api/data/gebruikers_rollen', body={},
                           headers={'Cookie': cookie})[0] == 403
                req(app_direct, 'POST', '/api/logout', headers={'Cookie': cookie})
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={})[0] == 200
            herstel()

    def test_loginpagina_styling_en_escaping(self, app_direct, app):
        # Styling uit login_instellingen wordt toegepast; teksten worden
        # ge-escaped en ongeldige kleuren vallen terug op de default —
        # dit is een pre-auth-pagina, dus injectie mag nooit kunnen.
        logo = 'data:image/png;base64,' + base64.b64encode(b'fake-png').decode()
        assert req(app, 'POST', '/api/data/app_logo', body=logo)[0] == 200
        assert req(app, 'POST', '/api/data/login_instellingen', body={
            'titel': 'Brouwerij <script>alert(1)</script>',
            'ondertitel': 'Welkom!', 'knop_tekst': 'Ga verder',
            'accent': '#336699', 'achtergrond': 'javascript:evil',
            'achtergrond_afbeelding': 'https://kwaadaardig/x.png',
        })[0] == 200
        try:
            with urllib.request.urlopen(app_direct + '/') as r:
                pagina = r.read().decode('utf-8')
            assert 'Brouwerij &lt;script&gt;alert(1)&lt;/script&gt;' in pagina
            assert '<script>alert(1)' not in pagina
            assert 'Welkom!' in pagina and 'Ga verder' in pagina
            assert '#336699' in pagina
            # Ongeldige achtergrondkleur → default; externe URL nooit in de CSS
            assert srv._LOGIN_ACHTERGROND_STANDAARD in pagina and 'javascript:evil' not in pagina
            assert 'kwaadaardig' not in pagina
            # Geldig app-logo (data-url) wordt getoond
            assert f'<img src="{logo}"' in pagina
            # logo_tonen: false verbergt het logo
            req(app, 'POST', '/api/data/login_instellingen', body={'logo_tonen': False})
            with urllib.request.urlopen(app_direct + '/') as r:
                assert '<img src=' not in r.read().decode('utf-8')
        finally:
            req(app, 'POST', '/api/data/login_instellingen', body={})
            req(app, 'POST', '/api/data/app_logo', body=b'null')

    def test_ingress_poort_kent_geen_login_endpoint(self, app):
        # Op de gewone poort bestaat de loginflow niet (valt door naar 404
        # via de normale routing) en blijft alles header-gebaseerd werken.
        status, _, _ = req(app, 'POST', '/api/login',
                           body={'username': 'x', 'password': 'y'})
        assert status == 404


class TestHaGebruikers:
    """HA-gebruikerslijst via de core-websocket (stdlib RFC6455-client)."""

    GEBRUIKERS = [
        {'id': '1', 'name': 'Jasper Bom', 'username': 'jasper', 'is_owner': True,
         'is_active': True, 'system_generated': False},
        {'id': '2', 'name': 'Kees', 'username': None, 'is_owner': False,
         'is_active': True, 'system_generated': False},
        {'id': '3', 'name': 'Supervisor', 'username': None, 'is_owner': False,
         'is_active': True, 'system_generated': True},
        {'id': '4', 'name': 'Oud', 'username': 'oud', 'is_owner': False,
         'is_active': False, 'system_generated': False},
    ]

    @staticmethod
    def _ws_stuur(conn, obj):
        payload = json.dumps(obj).encode()
        # server→client: ongemaskeerd; extended length voor payloads ≥126
        if len(payload) < 126:
            kop = bytes([0x81, len(payload)])
        else:
            kop = bytes([0x81, 126]) + len(payload).to_bytes(2, 'big')
        conn.sendall(kop + payload)

    @staticmethod
    def _ws_lees(conn):
        def lees(n):
            data = b''
            while len(data) < n:
                chunk = conn.recv(n - len(data))
                if not chunk:
                    raise OSError('dicht')
                data += chunk
            return data
        b1, b2 = lees(2)
        lengte = b2 & 0x7F
        if lengte == 126:
            lengte = int.from_bytes(lees(2), 'big')
        masker = lees(4) if b2 & 0x80 else b''
        payload = lees(lengte)
        if masker:
            payload = bytes(x ^ masker[i % 4] for i, x in enumerate(payload))
        return json.loads(payload)

    @pytest.fixture()
    def fake_core_ws(self):
        """Nep-Supervisor-core-websocket: handshake, auth-flow en één
        config/auth/list-antwoord."""
        import hashlib as _hashlib
        import socket as _socket
        GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
        server = _socket.socket()
        server.bind(('127.0.0.1', 0))
        server.listen(1)
        poort = server.getsockname()[1]
        gezien = {}

        def draai():
            conn, _ = server.accept()
            with conn:
                buf = b''
                while b'\r\n\r\n' not in buf:
                    buf += conn.recv(4096)
                sleutel = next(r.split(b': ', 1)[1] for r in buf.split(b'\r\n')
                               if r.lower().startswith(b'sec-websocket-key'))
                accept = base64.b64encode(
                    _hashlib.sha1(sleutel + GUID.encode()).digest()).decode()
                conn.sendall((f'HTTP/1.1 101 Switching Protocols\r\n'
                              f'Upgrade: websocket\r\nConnection: Upgrade\r\n'
                              f'Sec-WebSocket-Accept: {accept}\r\n\r\n').encode())
                self._ws_stuur(conn, {'type': 'auth_required'})
                gezien['auth'] = self._ws_lees(conn)
                self._ws_stuur(conn, {'type': 'auth_ok'})
                cmd = self._ws_lees(conn)
                gezien['cmd'] = cmd
                self._ws_stuur(conn, {'id': cmd['id'], 'type': 'result',
                                      'success': True, 'result': self.GEBRUIKERS})

        thread = threading.Thread(target=draai, daemon=True)
        thread.start()
        oud = (srv._CORE_WS_HOST, srv._CORE_WS_POORT)
        srv._CORE_WS_HOST, srv._CORE_WS_POORT = '127.0.0.1', poort
        import os as _os
        _os.environ['SUPERVISOR_TOKEN'] = 'testtoken'
        yield gezien
        srv._CORE_WS_HOST, srv._CORE_WS_POORT = oud
        _os.environ.pop('SUPERVISOR_TOKEN', None)
        server.close()

    def test_ws_frame_masker_round_trip(self):
        payload = json.dumps({'x': 'ünïcode ✓'}).encode()
        frame = srv._ws_frame(payload)
        assert frame[0] == 0x81 and (frame[1] & 0x80)
        lengte = frame[1] & 0x7F
        masker, data = frame[2:6], frame[6:6 + lengte]
        assert bytes(b ^ masker[i % 4] for i, b in enumerate(data)) == payload

    def test_gebruikerslijst_via_fake_core(self, fake_core_ws):
        lijst = srv._ha_gebruikerslijst()
        # Systeem-gebruiker en inactieve gebruiker gefilterd
        assert lijst == [
            {'naam': 'Jasper Bom', 'gebruikersnaam': 'jasper', 'eigenaar': True},
            {'naam': 'Kees', 'gebruikersnaam': '', 'eigenaar': False},
        ]
        assert fake_core_ws['auth']['access_token'] == 'testtoken'
        assert fake_core_ws['cmd']['type'] == 'config/auth/list'

    def test_endpoint_zonder_ha_geeft_503(self, app):
        status, _, _ = req(app, 'GET', '/api/ha_gebruikers')
        assert status == 503

    def test_endpoint_is_beheer_only(self, app):
        assert req(app, 'POST', '/api/data/gebruikers_rollen',
                   body={'gebruikers': {'piet': 'productie'}},
                   headers={'X-Remote-User-Name': 'admin'})[0] == 200
        try:
            status, body, _ = req(app, 'GET', '/api/ha_gebruikers',
                                  headers={'X-Remote-User-Name': 'piet'})
            assert status == 403 and body['reden'] == 'rol'
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={},
                       headers={'X-Remote-User-Name': 'admin'})[0] == 200

    def test_ingress_user_display_name_fallback(self, app):
        _, body, _ = req(app, 'GET', '/api/whoami',
                         headers={'X-Remote-User-Display-Name': 'Jasper Bom'})
        assert body['gebruiker'] == 'Jasper Bom'
        # Gebruikersnaam blijft voorrang houden
        _, body, _ = req(app, 'GET', '/api/whoami',
                         headers={'X-Remote-User-Name': 'jasper',
                                  'X-Remote-User-Display-Name': 'Jasper Bom'})
        assert body['gebruiker'] == 'jasper'


class TestDirectSsl:
    """HTTPS op de directe poort: addon-opties, certvalidatie, handshake."""

    def _maak_cert(self, tmp_path):
        import subprocess
        subprocess.run([
            'openssl', 'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
            '-keyout', str(tmp_path / 'privkey.pem'),
            '-out', str(tmp_path / 'fullchain.pem'),
            '-days', '1', '-subj', '/CN=brewadmin.test',
        ], check=True, capture_output=True)

    def test_addon_opties_en_migratie_uitzondering(self, app):
        # options.json is van de Supervisor: wél leesbaar via _addon_opties,
        # nooit meegenomen/verplaatst door de JSON-migratie.
        (srv.DATA_DIR / 'options.json').write_text(
            json.dumps({'ssl': True, 'certfile': 'a.pem', 'keyfile': 'b.pem'}))
        try:
            assert srv._addon_opties() == {'ssl': True, 'certfile': 'a.pem', 'keyfile': 'b.pem'}
            conn = srv._db()
            srv._migreer_json_bestanden(conn)
            assert (srv.DATA_DIR / 'options.json').exists()
            assert conn.execute("SELECT 1 FROM versies WHERE key='options'").fetchone() is None
        finally:
            (srv.DATA_DIR / 'options.json').unlink()
        assert srv._addon_opties() == {}

    def test_ssl_context_valideert(self, tmp_path):
        import shutil as _shutil
        if not _shutil.which('openssl'):
            pytest.skip('openssl niet beschikbaar')
        self._maak_cert(tmp_path)
        oud = srv.SSL_DIR
        srv.SSL_DIR = tmp_path
        try:
            assert srv._ssl_context('fullchain.pem', 'privkey.pem') is not None
            # Ontbrekend bestand of padcomponenten → None (fail-closed)
            assert srv._ssl_context('bestaat_niet.pem', 'privkey.pem') is None
            assert srv._ssl_context('../fullchain.pem', 'privkey.pem') is None
            assert srv._ssl_context('', 'privkey.pem') is None
        finally:
            srv.SSL_DIR = oud

    def test_https_handshake_en_loginpagina(self, app, tmp_path):
        import shutil as _shutil
        import ssl as _ssl
        if not _shutil.which('openssl'):
            pytest.skip('openssl niet beschikbaar')
        self._maak_cert(tmp_path)
        oud = srv.SSL_DIR
        srv.SSL_DIR = tmp_path
        try:
            ctx = srv._ssl_context('fullchain.pem', 'privkey.pem')
            assert ctx is not None
            httpd = srv.BrouwerijServer(('127.0.0.1', 0), srv.BrouwerijHandler)
            httpd.brewadmin_direct = True
            httpd.brewadmin_ssl = True
            httpd.tls_context = ctx  # zoals __main__ het doet
            poort = httpd.server_address[1]
            thread = threading.Thread(target=httpd.serve_forever, daemon=True)
            thread.start()
            try:
                client_ctx = _ssl.create_default_context()
                client_ctx.check_hostname = False
                client_ctx.verify_mode = _ssl.CERT_NONE
                with urllib.request.urlopen(f'https://127.0.0.1:{poort}/',
                                            context=client_ctx) as r:
                    assert r.status == 200
                    assert 'Inloggen' in r.read().decode('utf-8')
            finally:
                httpd.shutdown()
        finally:
            srv.SSL_DIR = oud

    def test_stille_verbinding_legt_de_poort_niet_stil(self, app, tmp_path):
        """Een TCP-verbinding die de TLS-handshake nooit afmaakt (stille
        client, telefoon die van netwerk wisselt) hield de accept-lus vast:
        tot die verbinding sloot kon niemand inloggen. De handshake hoort per
        verbinding in de worker te lopen, met een timeout."""
        import shutil as _shutil
        import ssl as _ssl
        if not _shutil.which('openssl'):
            pytest.skip('openssl niet beschikbaar')
        self._maak_cert(tmp_path)
        oud = srv.SSL_DIR
        srv.SSL_DIR = tmp_path
        try:
            ctx = srv._ssl_context('fullchain.pem', 'privkey.pem')
            httpd = srv.BrouwerijServer(('127.0.0.1', 0), srv.BrouwerijHandler)
            httpd.brewadmin_direct = True
            httpd.brewadmin_ssl = True
            httpd.tls_context = ctx
            httpd.tls_handshake_timeout = 1.0
            poort = httpd.server_address[1]
            thread = threading.Thread(target=httpd.serve_forever, daemon=True)
            thread.start()
            stil = socket.create_connection(('127.0.0.1', poort))
            try:
                client_ctx = _ssl.create_default_context()
                client_ctx.check_hostname = False
                client_ctx.verify_mode = _ssl.CERT_NONE
                # Terwijl de stille verbinding openstaat werkt de poort gewoon
                with urllib.request.urlopen(f'https://127.0.0.1:{poort}/',
                                            context=client_ctx, timeout=5) as r:
                    assert r.status == 200
                    assert 'Inloggen' in r.read().decode('utf-8')
                # ... en de server sluit de stille verbinding na de timeout
                stil.settimeout(5)
                try:
                    assert stil.recv(1) == b''
                except ConnectionResetError:
                    pass
            finally:
                stil.close()
                httpd.shutdown()
        finally:
            srv.SSL_DIR = oud


class TestLogging:
    def test_log_schrijft_json_regels(self):
        import io as _io
        import logging as _logging
        buf = _io.StringIO()
        handler = _logging.StreamHandler(buf)
        handler.setFormatter(srv._JsonFormatter())
        srv._logger.addHandler(handler)
        try:
            srv._log('test', 'hallo', extra_veld=42)
            srv._log('test', 'kapot', level=_logging.ERROR)
        finally:
            srv._logger.removeHandler(handler)
        regels = [json.loads(r) for r in buf.getvalue().strip().splitlines()]
        assert regels[0]['msg'] == 'hallo'
        assert regels[0]['bron'] == 'test'
        assert regels[0]['extra_veld'] == 42
        assert regels[0]['level'] == 'info'
        assert 'ts' in regels[0]
        assert regels[1]['level'] == 'error'


class TestSluitcontroleHerinnering:
    """Server-tick die tijdens een open afvulsessie om de halfuurcontrole van
    CCP 2 vraagt, met dedup zolang er geen nieuwe controle is."""

    @staticmethod
    def _iso_min_geleden(minuten):
        dt = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=minuten)
        return dt.isoformat()

    @staticmethod
    def _clean():
        conn = srv._db()
        with conn:
            for key in ('afvul_sessies', 'haccp_sluitcontroles'):
                conn.execute('DELETE FROM records WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))
            conn.execute("DELETE FROM kv WHERE key='notificatie_instellingen'")
            conn.execute("DELETE FROM kv WHERE key='haccp_instellingen'")

    def _seed(self, sessies, controles=(), enabled=True):
        srv._write_json('notificatie_instellingen',
                        {'enabled': enabled, 'notify_service': 'mobile_app_test'})
        srv._write_json('afvul_sessies', sessies)
        srv._write_json('haccp_sluitcontroles', list(controles))

    def test_meldt_na_interval_en_dedupt(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append((s, t, m)) or True))
        laatste = self._iso_min_geleden(40)
        self._seed(
            [{'id': 1, 'batch_id': 1, 'lotcode': 'L2431-B1', 'status': 'open',
              'start': self._iso_min_geleden(90)}],
            [{'id': 5, 'sessie_id': 1, 'aanleiding': 'start', 'resultaat': 'goedgekeurd',
              'paraaf': {'gebruiker': 'jasper', 'tijdstip': laatste}}])
        try:
            srv._sluitcontrole_tick()
            assert len(calls) == 1
            assert 'L2431-B1' in calls[0][2]
            # Zonder nieuwe controle blijft het bij die ene melding.
            srv._sluitcontrole_tick()
            assert len(calls) == 1
            # Een verse controle geeft de herinnering weer vrij.
            srv._write_json('haccp_sluitcontroles', [
                {'id': 5, 'sessie_id': 1, 'aanleiding': 'start', 'resultaat': 'goedgekeurd',
                 'paraaf': {'gebruiker': 'jasper', 'tijdstip': laatste}},
                {'id': 6, 'sessie_id': 1, 'aanleiding': 'halfuur', 'resultaat': 'goedgekeurd',
                 'paraaf': {'gebruiker': 'jasper', 'tijdstip': self._iso_min_geleden(35)}}])
            srv._sluitcontrole_tick()
            assert len(calls) == 2
        finally:
            self._clean()

    def test_zwijgt_binnen_interval_en_bij_gesloten_sessie(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append((s, t, m)) or True))
        self._seed(
            [{'id': 1, 'batch_id': 1, 'lotcode': 'L1-B1', 'status': 'open',
              'start': self._iso_min_geleden(20)},
             {'id': 2, 'batch_id': 2, 'lotcode': 'L2-B1', 'status': 'afgesloten',
              'start': self._iso_min_geleden(500)}])
        try:
            srv._sluitcontrole_tick()
            assert calls == []
        finally:
            self._clean()

    def test_zwijgt_zonder_notify_service(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append((s, t, m)) or True))
        self._seed(
            [{'id': 1, 'batch_id': 1, 'lotcode': 'L1-B1', 'status': 'open',
              'start': self._iso_min_geleden(120)}], enabled=False)
        try:
            srv._sluitcontrole_tick()
            assert calls == []
        finally:
            self._clean()

    def test_zwijgt_bij_lege_flessen_en_zonder_ccp2(self, app, monkeypatch):
        # Sinds 1.13.51 draagt een sessie haar CCP 2: de inspectie van de lege
        # flessen en een fust kennen geen halfuurcontrole, dus ook geen melding.
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append((s, t, m)) or True))
        self._seed(
            [{'id': 1, 'batch_id': 1, 'lotcode': 'L1', 'status': 'open', 'ccp2': 'lege_flessen',
              'start': self._iso_min_geleden(120)},
             {'id': 2, 'batch_id': 2, 'lotcode': 'L2', 'status': 'open', 'ccp2': 'geen',
              'start': self._iso_min_geleden(120)},
             {'id': 3, 'batch_id': 3, 'lotcode': 'L3', 'status': 'open', 'ccp2': 'sluitcontrole',
              'start': self._iso_min_geleden(120)}])
        try:
            srv._sluitcontrole_tick()
            assert len(calls) == 1 and 'L3' in calls[0][2]
        finally:
            self._clean()

    def test_respecteert_ingesteld_interval(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append((s, t, m)) or True))
        self._seed([{'id': 1, 'batch_id': 1, 'lotcode': 'L1-B1', 'status': 'open',
                     'start': self._iso_min_geleden(20)}])
        srv._write_json('haccp_instellingen', {'sluitcontrole_interval_min': 15})
        try:
            srv._sluitcontrole_tick()
            assert len(calls) == 1
        finally:
            self._clean()


class TestWcOrders:
    """Servercontrole op nieuwe webshoporders (_wc_orders_tick): meldt een
    order die nog niet als bestelling bestaat één keer via HA en houdt de
    lijst in `wc_import_status` bij — de import zelf doet de app."""

    CREDS = {'storeUrl': 'https://winkel.example', 'consumerKey': 'ck', 'consumerSecret': 'cs',
             'enabled': True, 'importInterval': 15}

    @staticmethod
    def _order(oid, naam=('Ans', 'Bakker'), total='12.50', method='flat_rate'):
        return {'id': oid, 'number': str(oid), 'status': 'processing', 'total': total, 'currency': 'EUR',
                'date_created': '2026-09-10T10:00:00',
                'billing': {'first_name': naam[0], 'last_name': naam[1]},
                'shipping_lines': [{'method_id': method, 'method_title': 'x'}]}

    @staticmethod
    def _seed(bestellingen=(), creds=None, notif_enabled=True, status=None):
        srv._write_json('woocommerce_creds', dict(TestWcOrders.CREDS, **(creds or {})))
        srv._write_json('notificatie_instellingen',
                        {'enabled': notif_enabled, 'notify_service': 'mobile_app_test', 'on_screen': True})
        srv._write_json('bestellingen', list(bestellingen))
        if status is not None:
            srv._write_json('wc_import_status', status)

    @staticmethod
    def _clean():
        conn = srv._db()
        with conn:
            conn.execute("DELETE FROM records WHERE key='bestellingen'")
            for k in ('woocommerce_creds', 'notificatie_instellingen', 'wc_import_status'):
                conn.execute("DELETE FROM kv WHERE key=?", (k,))
            for k in ('bestellingen', 'woocommerce_creds', 'notificatie_instellingen', 'wc_import_status'):
                conn.execute("DELETE FROM versies WHERE key=?", (k,))
        srv._wc_orders_laatste_check = 0.0
        srv._wc_orders_laatste_fout = None

    def test_instellingen_en_pad(self):
        inst = srv._wc_import_instellingen({'enabled': True, 'importInterval': '30',
                                            'importStatussen': ['processing', 'x;drop', 'processing'],
                                            'importVanaf': '2026-01-01'})
        assert inst == {'enabled': True, 'interval_min': 30, 'statussen': ['processing'], 'vanaf': '2026-01-01'}
        assert srv._wc_orders_pad(inst) == (
            'orders?status=processing&per_page=50&after=2026-01-01T00:00:00&_fields=' + srv.WC_ORDERS_FIELDS)
        leeg = srv._wc_import_instellingen({})
        assert leeg['interval_min'] == srv.WC_ORDERS_INTERVAL_DEFAULT_MIN
        assert leeg['statussen'] == list(srv.WC_IMPORT_STATUSSEN_DEFAULT) and leeg['vanaf'] == ''
        assert srv._wc_import_instellingen({'importInterval': 0})['interval_min'] == 0
        assert srv._valid_wc_path(srv._wc_orders_pad(inst))

    def test_samenvatting_en_selectie(self):
        sv = srv._wc_order_samenvatting(self._order(7, method='pickup_location'))
        assert sv == {'id': 7, 'nummer': '7', 'naam': 'Ans Bakker', 'totaal': '12.50', 'valuta': 'EUR',
                      'datum': '2026-09-10', 'status': 'processing', 'levering': 'afhalen'}
        assert srv._wc_order_samenvatting({'id': 'x'}) is None
        nieuw, te_melden, gemeld = srv._wc_nieuwe_orders(
            [self._order(1), self._order(2), self._order(2), self._order(3)], bekende_ids=[1], gemeld_ids=[2, 99])
        assert [o['id'] for o in nieuw] == [2, 3]
        assert [o['id'] for o in te_melden] == [3]
        assert gemeld == [2]  # 99 is niet meer nieuw → weg
        assert '#7' in srv._wc_order_melding(sv) and 'afhalen' in srv._wc_order_melding(sv)

    def test_meldt_nieuwe_order_eenmalig(self, app, monkeypatch):
        calls, gevraagd = [], []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append((s, t, m)) or True))
        winkel = [self._order(100), self._order(101, naam=('Kees', 'Bezorg'), total='19.90')]

        def fake(creds, method, subpath, body=None, herkansing=True):
            gevraagd.append((method, subpath))
            return 200, json.dumps(winkel).encode()

        monkeypatch.setattr(srv, '_wc_request', fake)
        self._seed(bestellingen=[{'id': 1, 'wc_order_id': 100}])
        try:
            srv._wc_orders_tick(force=True)
            assert gevraagd[0][0] == 'GET' and gevraagd[0][1].startswith('orders?status=')
            assert len(calls) == 1 and '#101' in calls[0][2] and 'Kees Bezorg' in calls[0][2]
            st = srv._read_json('wc_import_status')
            assert [o['id'] for o in st['nieuw']] == [101] and st['gemeld_ids'] == [101]
            assert st['laatste_fout'] is None and st['laatste_check']
            # Tweede ronde: niets nieuws, geen melding, geen schrijfactie.
            versie_voor = srv._read_json('wc_import_status')['laatste_check']
            srv._wc_orders_tick(force=True)
            assert len(calls) == 1
            assert srv._read_json('wc_import_status')['laatste_check'] == versie_voor
            # Zonder force respecteert de tick het interval.
            srv._wc_orders_tick()
            assert len(gevraagd) == 2
            # De app importeert de order → hij verdwijnt uit de lijst.
            srv._write_json('bestellingen', [{'id': 1, 'wc_order_id': 100}, {'id': 2, 'wc_order_id': 101}])
            srv._wc_orders_tick(force=True)
            st = srv._read_json('wc_import_status')
            assert st['nieuw'] == [] and st['gemeld_ids'] == []
        finally:
            self._clean()

    def test_uit_of_interval_nul_doet_niets(self, app, monkeypatch):
        gevraagd = []
        monkeypatch.setattr(srv, '_wc_request', lambda *a, **k: (gevraagd.append(1) or (200, b'[]')))
        for creds in ({'enabled': False}, {'importInterval': 0}):
            self._seed(creds=creds)
            try:
                srv._wc_orders_tick(force=True)
                assert not gevraagd
            finally:
                self._clean()

    def test_fout_vastgelegd_zonder_melding_en_later_gewist(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(1) or True))
        antwoorden = [(502, b'{"error": "upstream request failed", "oorzaak": "dns"}'),
                      (200, json.dumps([self._order(5)]).encode())]
        monkeypatch.setattr(srv, '_wc_request', lambda *a, **k: antwoorden.pop(0))
        self._seed()
        try:
            srv._wc_orders_tick(force=True)
            assert not calls
            assert srv._read_json('wc_import_status')['laatste_fout'] == 'dns'
            assert srv._wc_orders_laatste_fout == 'dns'
            srv._wc_orders_tick(force=True)
            st = srv._read_json('wc_import_status')
            assert st['laatste_fout'] is None and [o['id'] for o in st['nieuw']] == [5]
            assert len(calls) == 1
        finally:
            self._clean()

    def test_mislukte_notify_wordt_herhaald(self, app, monkeypatch):
        uitkomst = [False, True]
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(1) or uitkomst.pop(0)))
        monkeypatch.setattr(srv, '_wc_request', lambda *a, **k: (200, json.dumps([self._order(8)]).encode()))
        self._seed()
        try:
            srv._wc_orders_tick(force=True)
            assert srv._read_json('wc_import_status')['gemeld_ids'] == []
            srv._wc_orders_tick(force=True)
            assert len(calls) == 2 and srv._read_json('wc_import_status')['gemeld_ids'] == [8]
        finally:
            self._clean()

    def test_zonder_notify_toch_gemeld_en_lease_blijft_staan(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(1) or True))
        monkeypatch.setattr(srv, '_wc_request', lambda *a, **k: (200, json.dumps([self._order(9)]).encode()))
        self._seed(notif_enabled=False, status={'bezig_tot': 123, 'door': 'tab-a', 'laatste_import': 'x'})
        try:
            srv._wc_orders_tick(force=True)
            st = srv._read_json('wc_import_status')
            assert not calls
            assert st['gemeld_ids'] == [9] and [o['id'] for o in st['nieuw']] == [9]
            # De import-lease van de app blijft onaangeroerd.
            assert st['bezig_tot'] == 123 and st['door'] == 'tab-a' and st['laatste_import'] == 'x'
        finally:
            self._clean()

    def test_health_toont_controle(self, app, monkeypatch):
        srv._wc_orders_laatste_check = 1_757_500_000.0
        srv._wc_orders_laatste_fout = 'dns'
        try:
            status, body, _ = req(app, 'GET', '/api/health')
            assert status == 200
            assert body['wc_orders']['laatste_fout'] == 'dns'
            assert body['wc_orders']['laatste_check'].startswith('2025-09-10')
        finally:
            srv._wc_orders_laatste_check = 0.0
            srv._wc_orders_laatste_fout = None


class TestVergistingStap:
    """Server-tick die een HA-push stuurt zodra een vergistingsstap zijn
    geplande dagen bereikt, met dedup via `vergisting_stap_gemeld_start`."""

    @staticmethod
    def _iso_dagen_geleden(dagen):
        dt = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=dagen)
        return dt.isoformat()

    @staticmethod
    def _seed(batches, enabled=True, service='mobile_app_test'):
        srv._write_json('notificatie_instellingen',
                        {'enabled': enabled, 'notify_service': service, 'on_screen': True})
        srv._write_json('batches', batches)

    @staticmethod
    def _clean():
        conn = srv._db()
        with conn:
            conn.execute("DELETE FROM records WHERE key='batches'")
            conn.execute("DELETE FROM versies WHERE key='batches'")
            conn.execute("DELETE FROM kv WHERE key='notificatie_instellingen'")

    def test_meldt_gereed_en_dedupt(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append((s, t, m)) or True))
        rijp = {'id': 1, 'naam': 'Tripel', 'status': 'Vergisten',
                'vergistingsprofiel': [{'type': 'Hoofdgisting', 'temp': 20, 'tijd': 7}],
                'vergisting_stap_idx': 0,
                'vergisting_stap_start': self._iso_dagen_geleden(8)}
        jong = {'id': 2, 'naam': 'Saison', 'status': 'Vergisten',
                'vergistingsprofiel': [{'type': 'Hoofdgisting', 'temp': 24, 'tijd': 7}],
                'vergisting_stap_idx': 0,
                'vergisting_stap_start': self._iso_dagen_geleden(2)}
        self._seed([rijp, jong])
        try:
            srv._vergisting_stap_tick()
            # Alleen de rijpe batch krijgt een melding.
            assert len(calls) == 1
            assert 'Tripel' in calls[0][2]
            # Dedup-markering is naar de batch geschreven.
            b1 = next(x for x in srv._read_json('batches') if x['id'] == 1)
            assert b1.get('vergisting_stap_gemeld_start') == rijp['vergisting_stap_start']
            # Tweede ronde: geen nieuwe melding (dedup).
            srv._vergisting_stap_tick()
            assert len(calls) == 1
            # Doorschakelen zet een nieuwe stap-start → opnieuw meldbaar.
            huidig = srv._read_json('batches')
            for x in huidig:
                if x['id'] == 1:
                    x['vergisting_stap_start'] = self._iso_dagen_geleden(10)
            srv._write_json('batches', huidig)
            srv._vergisting_stap_tick()
            assert len(calls) == 2
        finally:
            self._clean()

    def test_geen_melding_zonder_notify_service(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(1) or True))
        rijp = {'id': 5, 'naam': 'X', 'status': 'Vergisten',
                'vergistingsprofiel': [{'temp': 20, 'tijd': 3}],
                'vergisting_stap_start': self._iso_dagen_geleden(9)}
        self._seed([rijp], enabled=False)
        try:
            srv._vergisting_stap_tick()
            assert calls == []
        finally:
            self._clean()

    def test_cold_crash_en_andere_status_overgeslagen(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(1) or True))
        cc = {'id': 7, 'status': 'Vergisten', 'cold_crash_datum': self._iso_dagen_geleden(1),
              'vergistingsprofiel': [{'temp': 20, 'tijd': 3}],
              'vergisting_stap_start': self._iso_dagen_geleden(9)}
        cond = {'id': 8, 'status': 'Conditioneren',
                'vergistingsprofiel': [{'temp': 20, 'tijd': 3}],
                'vergisting_stap_start': self._iso_dagen_geleden(9)}
        self._seed([cc, cond])
        try:
            srv._vergisting_stap_tick()
            assert calls == []
        finally:
            self._clean()

    def test_valt_terug_op_tank_historie_zonder_stap_start(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(1) or True))
        datum = (datetime.date.today() - datetime.timedelta(days=9)).isoformat()
        b = {'id': 9, 'naam': 'Stout', 'status': 'Vergisten',
             'vergistingsprofiel': [{'temp': 18, 'tijd': 5}],
             'tank_historie': [{'status': 'Vergisten', 'from': datum}]}
        self._seed([b])
        try:
            srv._vergisting_stap_tick()
            assert len(calls) == 1
        finally:
            self._clean()


class TestOnthoudSessies:
    """'Onthoud mij' (langere cookie/sessie) en persistente sessies over een
    addon-herstart heen (directe-toegangspoort)."""

    def _mock_auth(self):
        import os as _os
        echt = srv._ha_auth_check
        srv._ha_auth_check = lambda u, w: 'ok' if (u, w) == ('jasper', 'geheim') else 'ongeldig'
        _os.environ['SUPERVISOR_TOKEN'] = 'testtoken'
        srv._login_pogingen.clear()

        def herstel():
            srv._ha_auth_check = echt
            _os.environ.pop('SUPERVISOR_TOKEN', None)
            srv._login_pogingen.clear()
        return herstel

    def _opruimen(self):
        with srv._sessie_lock:
            srv._sessies.clear()
        try:
            srv._sessie_bestand().unlink()
        except OSError:
            pass

    def test_onthoud_mij_verlengt_cookie_en_sessie(self, app_direct):
        herstel = self._mock_auth()
        try:
            # Zonder 'onthoud mij': 24 uur.
            _, _, h = req(app_direct, 'POST', '/api/login',
                          body={'username': 'jasper', 'password': 'geheim'})
            assert f'Max-Age={srv.SESSIE_DUUR}' in h.get('Set-Cookie', '')
            # Met 'onthoud mij': 30 dagen — cookie én sessie dragen de lange duur.
            srv._login_pogingen.clear()
            _, _, h2 = req(app_direct, 'POST', '/api/login',
                           body={'username': 'jasper', 'password': 'geheim', 'onthoud': True})
            cookie = h2.get('Set-Cookie', '')
            assert f'Max-Age={srv.SESSIE_DUUR_LANG}' in cookie
            assert 'HttpOnly' in cookie and 'SameSite=Strict' in cookie
            token = cookie.split(';')[0].split('=', 1)[1]
            assert srv._sessies[token]['duur'] == srv.SESSIE_DUUR_LANG
        finally:
            self._opruimen()
            herstel()

    def test_sessies_overleven_herstart(self, app_direct):
        herstel = self._mock_auth()
        try:
            _, _, h = req(app_direct, 'POST', '/api/login',
                          body={'username': 'jasper', 'password': 'geheim'})
            cookie = h.get('Set-Cookie', '').split(';')[0]
            token = cookie.split('=', 1)[1]
            # Het bestand bestaat en staat op 0600 (bevat het sessietoken).
            import os as _os
            import stat as _stat
            pad = srv._sessie_bestand()
            assert pad.exists()
            assert _stat.S_IMODE(_os.stat(pad).st_mode) == 0o600
            # Simuleer een herstart: in-memory dict leeg → cookie werkt niet meer.
            with srv._sessie_lock:
                srv._sessies.clear()
            assert req(app_direct, 'GET', '/api/whoami', headers={'Cookie': cookie})[0] == 401
            # Na laden uit het bestand is de sessie terug en werkt de cookie weer.
            srv._sessies_laad()
            assert token in srv._sessies
            status, wie, _ = req(app_direct, 'GET', '/api/whoami', headers={'Cookie': cookie})
            assert status == 200 and wie['gebruiker'] == 'jasper'
        finally:
            self._opruimen()
            herstel()

    def test_sessiebestand_overleeft_de_json_migratie(self, app_direct):
        """De JSON→SQLite-migratie scant /data/*.json en verplaatste ook
        brewadmin_sessies.json — dat bestand wordt bij elke login opnieuw
        geschreven, dus élke herstart logde iedereen uit."""
        herstel = self._mock_auth()
        try:
            _, _, h = req(app_direct, 'POST', '/api/login',
                          body={'username': 'jasper', 'password': 'geheim',
                                'onthoud': True})
            cookie = h.get('Set-Cookie', '').split(';')[0]
            token = cookie.split('=', 1)[1]
            # Herstart met de migratie ervoor (zoals _db() bij het opstarten doet).
            srv._migreer_json_bestanden(srv._db())
            assert srv._sessie_bestand().exists()
            assert srv._db().execute(
                "SELECT 1 FROM versies WHERE key='brewadmin_sessies'").fetchone() is None
            with srv._sessie_lock:
                srv._sessies.clear()
            srv._sessies_laad()
            assert token in srv._sessies
            status, wie, _ = req(app_direct, 'GET', '/api/whoami', headers={'Cookie': cookie})
            assert status == 200 and wie['gebruiker'] == 'jasper'
        finally:
            self._opruimen()
            herstel()

    def test_reparatie_haalt_sessies_uit_de_database(self, app_direct):
        """Installaties die door de oude migratiebug geraakt zijn: de sessies
        staan als data-key in de database. Bij het opstarten verdwijnen de
        tokens uit de database en uit de migratiekopieën — maar ze worden NIET
        als sessies teruggezet: wat in de database staat kan via de data-API
        geschreven zijn (een zelfgekozen token voor een beheerder)."""
        kopie = srv.DATA_DIR / srv.JSON_MIGRATIE_DIRNAAM / 'brewadmin_sessies.json'
        inhoud = {'tok-gemigreerd': {'gebruiker': 'jasper',
                                     'verloopt': 9_999_999_999.0,
                                     'duur': srv.SESSIE_DUUR_LANG}}
        srv._write_json('brewadmin_sessies', inhoud)
        kopie.parent.mkdir(parents=True, exist_ok=True)
        kopie.write_text(json.dumps(inhoud), encoding='utf-8')
        try:
            srv._sessies_laad()
            assert 'tok-gemigreerd' not in srv._sessies
            assert not srv._sessie_bestand().exists()
            assert srv._db().execute(
                "SELECT 1 FROM versies WHERE key='brewadmin_sessies'").fetchone() is None
            assert req(app_direct, 'GET', '/api/whoami',
                       headers={'Cookie': f'{srv.SESSIE_COOKIE}=tok-gemigreerd'})[0] == 401
            assert not kopie.exists()
        finally:
            self._opruimen()

    def test_sessienaam_is_geen_data_key(self, app):
        """Een rol met schrijfrecht kon `brewadmin_sessies` als data-key
        schrijven; de opstartreparatie maakte er daarna echte sessies van
        (productie → beheer op de directe poort). De naam is nu op elke weg
        geen geldige key."""
        assert Path(srv.SESSIE_BESTAND_NAAM).stem in srv._GERESERVEERDE_KEYS
        plant = {'tok-geplant': {'gebruiker': 'jasper', 'verloopt': 9_999_999_999.0}}
        for naam in ('brewadmin_sessies', 'options'):
            assert not srv._valid_key(naam)
            assert req(app, 'POST', f'/api/data/{naam}', body=plant)[0] in (400, 404)
            # GET valt door naar de SPA (geen data-route): nooit de inhoud zelf.
            try:
                with urllib.request.urlopen(app + f'/api/data/{naam}') as r:
                    gelezen = r.read()
            except urllib.error.HTTPError as e:
                gelezen = e.read()
            assert b'tok-geplant' not in gelezen
            assert req(app, 'POST', '/api/commit', body={'data': {naam: plant}})[0] in (400, 404, 422)
            assert req(app, 'POST', f'/api/delta/{naam}', body={'upsert': [], 'delete': []},
                       headers={'X-Data-Version': 'x'})[0] in (400, 404)
            assert srv._db().execute(
                'SELECT 1 FROM versies WHERE key=?', (naam,)).fetchone() is None

    def test_cookie_wordt_bij_gebruik_ververst(self, app_direct):
        """De sessie schuift server-side mee, maar de cookie verliep op inlogtijd
        + duur. Bij gebruik krijgt de browser hooguit eens per dag een verse
        Max-Age, zodat actief gebruik niet alsnog uitlogt."""
        import time as _time
        herstel = self._mock_auth()
        try:
            _, _, h = req(app_direct, 'POST', '/api/login',
                          body={'username': 'jasper', 'password': 'geheim',
                                'onthoud': True})
            cookie = h.get('Set-Cookie', '').split(';')[0]
            token = cookie.split('=', 1)[1]
            # Vers ingelogd: geen tweede cookie in het antwoord.
            _, _, h2 = req(app_direct, 'GET', '/api/whoami', headers={'Cookie': cookie})
            assert 'Set-Cookie' not in h2
            # Een dag later wél — met de lange duur van deze sessie.
            with srv._sessie_lock:
                srv._sessies[token]['cookie'] = _time.time() - srv.SESSIE_COOKIE_VERVERS - 1
            _, _, h3 = req(app_direct, 'GET', '/api/whoami', headers={'Cookie': cookie})
            vers = h3.get('Set-Cookie', '')
            assert token in vers and f'Max-Age={srv.SESSIE_DUUR_LANG}' in vers
            assert 'HttpOnly' in vers and 'SameSite=Strict' in vers
            # Direct daarna niet nog eens.
            _, _, h4 = req(app_direct, 'GET', '/api/whoami', headers={'Cookie': cookie})
            assert 'Set-Cookie' not in h4
            # Uitloggen laat de cookie verlopen (geen verse cookie eroverheen).
            with srv._sessie_lock:
                srv._sessies[token]['cookie'] = _time.time() - srv.SESSIE_COOKIE_VERVERS - 1
            _, _, h5 = req(app_direct, 'POST', '/api/logout', headers={'Cookie': cookie})
            assert 'Max-Age=0' in h5.get('Set-Cookie', '')
            assert req(app_direct, 'GET', '/api/whoami', headers={'Cookie': cookie})[0] == 401
        finally:
            self._opruimen()
            herstel()

    def test_verlopen_sessie_wordt_niet_hersteld(self, app_direct):
        pad = srv._sessie_bestand()
        pad.write_text(json.dumps({
            'tok-verlopen': {'gebruiker': 'x', 'verloopt': 1.0, 'duur': srv.SESSIE_DUUR},
            'tok-geldig': {'gebruiker': 'y', 'verloopt': 9_999_999_999.0, 'duur': srv.SESSIE_DUUR},
        }), encoding='utf-8')
        try:
            srv._sessies_laad()
            assert 'tok-verlopen' not in srv._sessies
            assert srv._sessies.get('tok-geldig', {}).get('gebruiker') == 'y'
        finally:
            self._opruimen()


class TestWooCommerceProxy:
    """De voorraadpush toonde bij elke storing hetzelfde 'WC 502' — geen
    onderscheid tussen een trage winkel, een verkeerde URL of een stuk
    certificaat. De proxy classificeert de netwerkfout nu en probeert een
    tijdelijke storing één keer opnieuw."""

    CREDS = {'url': 'https://winkel.example', 'key': 'ck_x', 'secret': 'cs_y'}

    def _urlopen(self, monkeypatch, uitkomsten):
        """Vervang urlopen door een teller die per aanroep één uitkomst uit
        `uitkomsten` afwerkt (exception → raisen, anders teruggeven)."""
        pogingen = []

        class _Resp:
            def __init__(self, data):
                self.status, self._data = 200, data
            def __enter__(self):
                return self
            def __exit__(self, *a):
                return False
            def read(self):
                return self._data

        def fake(req, timeout=None):
            pogingen.append(timeout)
            uitkomst = uitkomsten[min(len(pogingen) - 1, len(uitkomsten) - 1)]
            if isinstance(uitkomst, BaseException):
                raise uitkomst
            return _Resp(uitkomst)

        monkeypatch.setattr(srv.urllib.request, 'urlopen', fake)
        monkeypatch.setattr(srv.time, 'sleep', lambda s: None)
        return pogingen

    def test_oorzaak_classificatie(self):
        assert srv._wc_oorzaak(TimeoutError()) == 'timeout'
        assert srv._wc_oorzaak(socket.timeout()) == 'timeout'
        assert srv._wc_oorzaak(socket.gaierror(-2, 'Name not known')) == 'dns'
        assert srv._wc_oorzaak(ssl.SSLCertVerificationError()) == 'certificaat'
        assert srv._wc_oorzaak(ssl.SSLError('handshake')) == 'tls'
        assert srv._wc_oorzaak(ConnectionRefusedError()) == 'verbinding'
        assert srv._wc_oorzaak(ValueError('?')) == 'netwerk'

    def test_oorzaak_pakt_urlerror_uit(self):
        # urllib verpakt de echte fout in URLError.reason.
        assert srv._wc_oorzaak(urllib.error.URLError(socket.gaierror(-2, 'x'))) == 'dns'
        assert srv._wc_oorzaak(urllib.error.URLError(TimeoutError())) == 'timeout'

    def test_timeout_geeft_504_met_oorzaak(self, monkeypatch):
        pogingen = self._urlopen(monkeypatch, [TimeoutError()])
        status, data = srv._wc_request(self.CREDS, 'GET', 'products?per_page=1')
        body = json.loads(data)
        assert status == 504
        assert body['oorzaak'] == 'timeout'
        assert body['timeout'] == srv.WC_TIMEOUT
        # Tijdelijke storing → herkansing, met de ruimere timeout.
        assert pogingen == [srv.WC_TIMEOUT] * srv.WC_POGINGEN

    def test_herkansing_na_tijdelijke_storing(self, monkeypatch):
        pogingen = self._urlopen(monkeypatch, [ConnectionResetError(), b'{"id": 7}'])
        status, data = srv._wc_request(self.CREDS, 'PUT', 'products/7', b'{}')
        assert (status, json.loads(data)) == (200, {'id': 7})
        assert len(pogingen) == 2

    def test_dns_fout_wordt_niet_herhaald(self, monkeypatch):
        # Een verkeerde URL wordt bij een tweede poging niet ineens goed.
        pogingen = self._urlopen(monkeypatch, [urllib.error.URLError(socket.gaierror(-2, 'x'))])
        status, data = srv._wc_request(self.CREDS, 'GET', 'products')
        assert status == 502 and json.loads(data)['oorzaak'] == 'dns'
        assert len(pogingen) == 1

    def test_http_antwoord_gaat_ongewijzigd_door(self, monkeypatch):
        fout = urllib.error.HTTPError(
            'https://winkel.example', 401, 'Unauthorized', {},
            io.BytesIO(b'{"message": "Sorry, you cannot list resources."}'))
        pogingen = self._urlopen(monkeypatch, [fout])
        status, data = srv._wc_request(self.CREDS, 'GET', 'products')
        # Antwoord van de winkel zelf: doorgeven en niet opnieuw proberen.
        assert status == 401
        assert json.loads(data)['message'].startswith('Sorry')
        assert len(pogingen) == 1

    def test_aanmaken_wordt_nooit_herhaald(self, monkeypatch):
        # Een POST maakt een product áán. Een herkansing na een timeout zou
        # zomaar een tweede product in de winkel kunnen zetten.
        pogingen = self._urlopen(monkeypatch, [TimeoutError()])
        status, data = srv._wc_request(self.CREDS, 'POST', 'products', b'{}', herkansing=False)
        assert status == 504 and json.loads(data)['oorzaak'] == 'timeout'
        assert len(pogingen) == 1

    def test_aanmaakproxy_valideert_pad_en_json(self, app, monkeypatch):
        gestuurd = []

        def fake(creds, method, subpath, body=None, herkansing=True):
            gestuurd.append((method, subpath, body, herkansing))
            return 200, b'{"id": 91}'

        monkeypatch.setattr(srv, '_load_wc_creds', lambda: self.CREDS)
        monkeypatch.setattr(srv, '_wc_request', fake)

        # Ongeldig pad wordt geweigerd voordat de winkel benaderd wordt.
        status, _, _ = req(app, 'POST', '/api/woocommerce/create/products;rm', b'{}')
        assert status == 400 and not gestuurd

        # Geen geldige JSON: ook weigeren.
        status, _, _ = req(app, 'POST', '/api/woocommerce/create/products', b'geen json')
        assert status == 400 and not gestuurd

        status, body, _ = req(app, 'POST', '/api/woocommerce/create/products', b'{"name": "Tripel"}')
        assert status == 200 and body['id'] == 91
        # POST gaat zonder herkansing de deur uit (niet-idempotent).
        assert gestuurd == [('POST', 'products', b'{"name": "Tripel"}', False)]

    def test_orderstatus_en_notitie_via_proxy(self, app, monkeypatch):
        """Terugschrijven van de orderstatus (utils/wcTerugschrijven.ts): de
        status gaat als PUT (met herkansing), de ordernotitie als POST (zonder)."""
        gestuurd = []

        def fake(creds, method, subpath, body=None, herkansing=True):
            gestuurd.append((method, subpath, body, herkansing))
            return 200, b'{"id": 7}'

        monkeypatch.setattr(srv, '_load_wc_creds', lambda: self.CREDS)
        monkeypatch.setattr(srv, '_wc_request', fake)

        assert srv._valid_wc_path('orders/7') and srv._valid_wc_path('orders/7/notes')
        status, body, _ = req(app, 'POST', '/api/woocommerce/put/orders/7', b'{"status": "completed"}')
        assert status == 200 and body['id'] == 7
        status, _, _ = req(app, 'POST', '/api/woocommerce/create/orders/7/notes',
                           b'{"note": "Verzonden", "customer_note": false}')
        assert status == 200
        assert gestuurd == [
            ('PUT', 'orders/7', b'{"status": "completed"}', True),
            ('POST', 'orders/7/notes', b'{"note": "Verzonden", "customer_note": false}', False),
        ]

    def test_aanmaakproxy_zonder_credentials(self, app, monkeypatch):
        monkeypatch.setattr(srv, '_load_wc_creds', lambda: None)
        status, _, _ = req(app, 'POST', '/api/woocommerce/create/products', b'{}')
        assert status == 401

    def test_verbindingstest_geeft_oorzaak_door(self, app, monkeypatch):
        """De verbindingstest in Instellingen toonde bij een netwerkfout alleen
        'HTTP 502'; de oorzaakscode van _wc_request gaat nu mee, zodat de app
        een vertaalde oorzaak kan tonen (utils/wcFout.ts)."""
        monkeypatch.setattr(srv, '_is_private_url', lambda url: False)
        monkeypatch.setattr(srv, '_wc_request', lambda *a, **k: (
            504, json.dumps({'error': 'upstream request failed', 'oorzaak': 'timeout', 'timeout': 20}).encode()))
        creds = {'storeUrl': 'https://winkel.example', 'consumerKey': 'ck_x', 'consumerSecret': 'cs_y'}
        status, body, _ = req(app, 'POST', '/api/woocommerce/test', creds)
        assert status == 200
        assert body['ok'] is False and body['status'] == 504
        assert body['oorzaak'] == 'timeout' and body['timeout'] == srv.WC_TIMEOUT

    def test_verbindingstest_neemt_geen_onbekende_oorzaak_over(self, app, monkeypatch):
        # Een antwoord van de winkel zelf (401) heeft geen oorzaakscode; een
        # vreemde waarde in de body gaat nooit mee naar de app.
        monkeypatch.setattr(srv, '_is_private_url', lambda url: False)
        monkeypatch.setattr(srv, '_wc_request', lambda *a, **k: (
            401, json.dumps({'message': 'Sorry', 'oorzaak': '<script>'}).encode()))
        creds = {'storeUrl': 'https://winkel.example', 'consumerKey': 'ck_x', 'consumerSecret': 'cs_y'}
        status, body, _ = req(app, 'POST', '/api/woocommerce/test', creds)
        assert status == 200
        assert body == {'ok': False, 'status': 401, 'detail': 'Sorry'}


class TestTankBewaking:
    """Temperatuurbewaking van de gisttanks: het oordeel zelf (spiegel van
    src/utils/tankbewaking.ts) en de alarmadministratie van de server-tick.

    De scherpe randen zitten in wat er níét mag gebeuren: een koeling die het
    setpoint net niet haalt, een stapwissel en een uitschieter van twintig
    minuten mogen geen melding geven — een pomp die uitvalt wél."""

    NU = 1_800_000_000.0  # vaste 'nu' zodat de tests niet van de klok afhangen
    CFG = srv._bewaking_cfg({})

    @classmethod
    def _reeks(cls, temps, stap_min=10, eind=None):
        """Meetpunten terug in de tijd; temps[0] is het oudste punt."""
        eind = cls.NU if eind is None else eind
        stap = stap_min * 60
        start = eind - (len(temps) - 1) * stap
        return [(start + i * stap, t) for i, t in enumerate(temps)]

    @classmethod
    def _vlak(cls, temp, uren, eind=None):
        return cls._reeks([temp] * (uren * 6 + 1), 10, cls.NU if eind is None else eind)

    def _oordeel(self, doel, doel_sinds, punten, ramp=None, cfg=None):
        return srv._beoordeel_tank(doel, doel_sinds, ramp, punten, self.NU, cfg or self.CFG)

    # ── Het oordeel ─────────────────────────────────────────────────────────

    def test_offset_binnen_de_band_is_ok(self):
        # De koeling haalt het setpoint nooit exact: 18,7 op een doel van 18.
        r = self._oordeel(18, self.NU - 3 * 86400, self._vlak(18.7, 12))
        assert r['status'] == 'ok'

    def test_korte_uitschieter_meldt_niet(self):
        punten = self._vlak(18, 6, self.NU - 20 * 60) + self._reeks([20, 21, 22])
        r = self._oordeel(18, self.NU - 5 * 86400, punten)
        assert r['status'] == 'afwijking'

    def test_stapwissel_krijgt_instelruimte(self):
        # Vier uur geleden doorgeschakeld van 18 naar 22; de tank klimt netjes.
        klim = [18 + i * (1.5 / 24) for i in range(25)]
        r = self._oordeel(22, self.NU - 4 * 3600, self._reeks(klim), ramp=12)
        assert r['status'] == 'instellen'

    def test_wegloper_slaat_alarm(self):
        # Pomp uitgevallen: zes uur lang een halve graad per uur omhoog.
        klim = [18 + i * (0.5 / 6) for i in range(37)]
        r = self._oordeel(18, self.NU - 5 * 86400, self._reeks(klim))
        assert r['status'] == 'alarm' and r['reden'] == 'wegloop'
        assert r['trend'] > 0.4

    def test_inhalende_koeling_is_geen_wegloper(self):
        daal = [23 - i * (0.5 / 6) for i in range(37)]
        r = self._oordeel(18, self.NU - 5 * 86400, self._reeks(daal))
        assert r['reden'] != 'wegloop' and r['trend'] < 0

    def test_uitgedoofde_beweging_is_geen_wegloper(self):
        # Twee uur geleden opgelopen naar 20 en sindsdien stil: wel een
        # afwijking om iets aan te doen, geen wegloper.
        punten = self._vlak(18, 6, self.NU - 2 * 3600) + self._vlak(20, 2)
        r = self._oordeel(18, self.NU - 5 * 86400, punten)
        assert r['status'] == 'waarschuwing' and r['reden'] == 'band'

    def test_grote_aanhoudende_afwijking_is_alarm(self):
        punten = self._vlak(18, 6, self.NU - 2 * 3600) + self._vlak(22, 2)
        r = self._oordeel(18, self.NU - 5 * 86400, punten)
        assert r['status'] == 'alarm' and r['reden'] == 'band'

    def test_stille_sensor_meldt(self):
        r = self._oordeel(18, self.NU - 5 * 86400, self._vlak(18, 6, self.NU - 2 * 3600))
        assert r['status'] == 'sensor_stil'

    def test_zonder_metingen_of_doel(self):
        assert self._oordeel(18, None, [])['status'] == 'geen_data'
        assert self._oordeel(None, None, self._vlak(18, 2))['status'] == 'geen_doel'

    def test_python_en_typescript_gebruiken_dezelfde_defaults(self):
        # De defaults staan op twee plaatsen; lopen ze uiteen, dan oordelen de
        # app en de server verschillend over dezelfde tank.
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'tankbewaking.ts').read_text(encoding='utf-8')
        blok = bron.split('BEWAKING_DEFAULTS')[1].split('}')[0]
        ts_waarden = dict(re.findall(r'(\w+):\s*([\d.]+)', blok))
        assert ts_waarden, 'BEWAKING_DEFAULTS niet gevonden in tankbewaking.ts'
        for sleutel, waarde in srv._BEWAKING_DEFAULTS.items():
            assert float(ts_waarden[sleutel]) == waarde, f'{sleutel} loopt uiteen'

    def test_instellingen_vallen_terug_op_defaults(self):
        cfg = srv._bewaking_cfg({'bewaking': {'tolerantie': 0, 'duur_min': '90',
                                              'trend_uren': 'nvt', 'alarm_marge': 0}})
        assert cfg['tolerantie'] == 1.5   # 0 zou een alarmstorm geven
        assert cfg['duur_min'] == 90.0
        assert cfg['trend_uren'] == 3.0
        assert cfg['alarm_marge'] == 0.0  # wél een geldige keuze

    def test_doel_uit_stap_en_cold_crash(self):
        profiel = [{'temp': 18, 'tijd': 5}, {'temp': 22, 'tijd': 2}]
        doel, sinds, ramp = srv._tank_doel(
            {'vergistingsprofiel': profiel, 'vergisting_stap_idx': 1,
             'vergisting_stap_start': '2026-03-10T06:00:00Z'})
        assert doel == 22 and sinds == srv._iso_naar_epoch('2026-03-10T06:00:00Z')
        # Een lopende cold-crash wint, met de daaltijd als ramp (22 → 2 @ 1 °C/u).
        doel, _sinds, ramp = srv._tank_doel(
            {'vergistingsprofiel': profiel, 'cold_crash_datum': '2026-03-10T00:00:00Z',
             'cold_crash_target': 2, 'cold_crash_ramp': 1})
        assert doel == 2 and ramp == 20
        assert srv._tank_doel({})[0] is None

    def test_werkelijk_setpoint_wint_van_het_schema(self):
        profiel = [{'temp': 18, 'tijd': 5, 'ramp': 6}]
        batch = {'vergistingsprofiel': profiel,
                 'vergisting_stap_start': '2026-03-10T06:00:00Z'}
        stap_sinds = srv._iso_naar_epoch('2026-03-10T06:00:00Z')
        # De koeling staat handmatig op 16: dáár moet de tank staan, en het
        # instelvenster loopt vanaf die wissel — niet vanaf de stapstart.
        doel, sinds, ramp = srv._tank_doel(batch, (16.0, stap_sinds + 7200))
        assert doel == 16.0 and sinds == stap_sinds + 7200 and ramp is None
        # Stuurt de koeling op precies wat het schema vraagt, dan blijven de
        # ramp en het stapmoment gelden.
        doel, sinds, ramp = srv._tank_doel(batch, (18.0, stap_sinds - 7200))
        assert doel == 18.0 and sinds == stap_sinds and ramp == 6
        # Nog onbekende wisseldatum (eerste waarneming): geen instelvenster.
        assert srv._tank_doel(batch, (16.0, None)) == (16.0, None, None)
        # Zonder setpoint blijft het schema gelden.
        assert srv._tank_doel(batch)[0] == 18
        assert srv._tank_doel(batch, (None, None))[0] == 18

    def test_setpoint_voor_tank_negeert_oude_en_onbruikbare_waarden(self):
        nu = 1_800_000_000.0
        iso = lambda ts: datetime.datetime.fromtimestamp(
            ts, datetime.timezone.utc).isoformat()
        rijen = [{'tank': 'T1', 'setpoint': 16, 'sinds': iso(nu - 7200), 'gezien': iso(nu)},
                 {'tank': 'T2', 'setpoint': 20, 'sinds': None,
                  'gezien': iso(nu - srv._SETPOINT_MAX_LEEFTIJD_S - 60)},
                 {'tank': 'T3', 'setpoint': None, 'sinds': None, 'gezien': iso(nu)}]
        assert srv._setpoint_voor_tank(rijen, 'T1', nu) == (16.0, srv._iso_naar_epoch(iso(nu - 7200)))
        assert srv._setpoint_voor_tank(rijen, 'T2', nu) is None   # te lang niet ververst
        assert srv._setpoint_voor_tank(rijen, 'T3', nu) is None   # geen bruikbare waarde
        assert srv._setpoint_voor_tank(rijen, 'T9', nu) is None
        assert srv._setpoint_voor_tank([], 'T1', nu) is None

    def test_python_en_typescript_gebruiken_dezelfde_setpoint_leeftijd(self):
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'tankbewaking.ts').read_text(encoding='utf-8')
        uren = re.search(r'SETPOINT_MAX_LEEFTIJD_MS = ([\d.]+) \* UUR_MS', bron)
        assert uren, 'SETPOINT_MAX_LEEFTIJD_MS niet gevonden in tankbewaking.ts'
        assert float(uren.group(1)) * 3600 == srv._SETPOINT_MAX_LEEFTIJD_S

    # ── De tick en de alarmadministratie ────────────────────────────────────

    @staticmethod
    def _clean():
        conn = srv._db()
        with conn:
            for key in ('batches', 'gist_metingen', 'tank_alarmen',
                        'tank_setpoints'):
                conn.execute('DELETE FROM records WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))
            for key in ('ha_instellingen', 'notificatie_instellingen'):
                conn.execute('DELETE FROM kv WHERE key=?', (key,))

    @staticmethod
    def _metingen(batch_id, temps, stap_min=10):
        """Metingen zoals _auto_metingen_tick ze wegschrijft: lokale datum+tijd,
        het laatste punt vlak vóór nu."""
        nu = datetime.datetime.now()
        rijen = []
        for i, temp in enumerate(reversed(temps)):
            moment = nu - datetime.timedelta(minutes=i * stap_min + 1)
            rijen.append({'id': i + 1, 'batch_id': batch_id, 'temp': temp, 'auto': True,
                          'datum': moment.strftime('%Y-%m-%d'),
                          'tijd': moment.strftime('%H:%M')})
        return list(reversed(rijen))

    def _seed(self, temps, doel=18, bewaking=True):
        srv._write_json('ha_instellingen', {
            'enabled': True, 'sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.t1'}],
            'bewaking': {'enabled': bewaking}})
        srv._write_json('notificatie_instellingen',
                        {'enabled': True, 'notify_service': 'mobile_app_test'})
        srv._write_json('batches', [{
            'id': 1, 'naam': 'Tripel', 'tank': 'T1', 'status': 'Vergisten',
            'vergistingsprofiel': [{'temp': doel, 'tijd': 6}],
            'vergisting_stap_start': (datetime.datetime.now(datetime.timezone.utc)
                                      - datetime.timedelta(days=3)).isoformat()}])
        srv._write_json('gist_metingen', self._metingen(1, temps))

    def test_opent_alarm_en_meldt_eenmalig(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(m) or True))
        # Zes uur 24 °C op een doel van 18: ver ernaast en aanhoudend.
        self._seed([24.0] * 37)
        try:
            srv._tank_bewaking_tick()
            alarmen = srv._read_json('tank_alarmen', [])
            assert len(alarmen) == 1
            assert alarmen[0]['soort'] == 'alarm' and alarmen[0]['batch_id'] == 1
            assert alarmen[0]['hersteld_op'] is None
            assert len(calls) == 1 and 'Tripel' in calls[0]
            # Tweede ronde: dezelfde storing meldt niet opnieuw.
            srv._tank_bewaking_tick()
            assert len(srv._read_json('tank_alarmen', [])) == 1
            assert len(calls) == 1
        finally:
            self._clean()

    def test_sluit_alarm_bij_herstel(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(m) or True))
        self._seed([24.0] * 37)
        try:
            srv._tank_bewaking_tick()
            # Tank is terug op temperatuur.
            srv._write_json('gist_metingen', self._metingen(1, [18.2] * 37))
            srv._tank_bewaking_tick()
            alarmen = srv._read_json('tank_alarmen', [])
            assert len(alarmen) == 1 and alarmen[0]['hersteld_op']
            assert 'terug op niveau' in calls[-1]
            # En daarna blijft het stil.
            srv._tank_bewaking_tick()
            assert len(calls) == 2
        finally:
            self._clean()

    def test_zwijgt_bij_een_gezonde_tank(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(m) or True))
        self._seed([18.6] * 37)
        try:
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_alarmen', []) == []
            assert calls == []
        finally:
            self._clean()

    def test_uitgeschakelde_bewaking_doet_niets(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(m) or True))
        self._seed([24.0] * 37, bewaking=False)
        try:
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_alarmen', []) == []
            assert calls == []
        finally:
            self._clean()

    def test_alarm_wordt_geschreven_zonder_notify_service(self, app, monkeypatch):
        # De banner in de app moet ook werken als er geen push is ingesteld.
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        self._seed([24.0] * 37)
        srv._write_json('notificatie_instellingen', {'enabled': False, 'notify_service': ''})
        try:
            srv._tank_bewaking_tick()
            assert len(srv._read_json('tank_alarmen', [])) == 1
        finally:
            self._clean()

    def test_escalatie_meldt_opnieuw(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(m) or True))
        # Eerst 20 °C op een doel van 18: buiten de band, maar niet groot.
        self._seed([20.0] * 37)
        try:
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_alarmen', [])[0]['soort'] == 'waarschuwing'
            # Het loopt verder op naar 24: dezelfde regel, zwaardere soort.
            srv._write_json('gist_metingen', self._metingen(1, [24.0] * 37))
            srv._tank_bewaking_tick()
            alarmen = srv._read_json('tank_alarmen', [])
            assert len(alarmen) == 1 and alarmen[0]['soort'] == 'alarm'
            assert len(calls) == 2
        finally:
            self._clean()

    def test_sluit_alarm_van_een_batch_die_de_tank_uit_is(self, app, monkeypatch):
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        self._seed([24.0] * 37)
        try:
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_alarmen', [])[0]['hersteld_op'] is None
            # Batch is afgevuld: er valt niets meer te bewaken, dus de storing
            # mag niet eeuwig in de banner blijven staan.
            batches = srv._read_json('batches', [])
            batches[0]['status'] = 'Afgevuld'
            srv._write_json('batches', batches)
            srv._tank_bewaking_tick()
            regel = srv._read_json('tank_alarmen', [])[0]
            assert regel['hersteld_op'] and regel['afgesloten_zonder_meting']
        finally:
            self._clean()

    def test_lopende_storing_schrijft_niet_elke_ronde(self, app, monkeypatch):
        # Elke ronde wegschrijven zou elke vijf minuten een versiebump geven.
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        self._seed([24.0] * 37)
        try:
            srv._tank_bewaking_tick()
            versie = srv._data_version("tank_alarmen")
            srv._tank_bewaking_tick()
            assert srv._data_version("tank_alarmen") == versie
        finally:
            self._clean()

    # ── Het werkelijke setpoint van de koeling ──────────────────────────────

    @staticmethod
    def _koppel_climate(entity='climate.tank1'):
        """Hang een climate-entity aan T1 (bovenop wat _seed heeft gezet)."""
        inst = srv._read_json('ha_instellingen', {})
        inst['climates_enabled'] = True
        inst['climates'] = [{'id': 1, 'tank': 'T1', 'entity': entity}]
        srv._write_json('ha_instellingen', inst)

    def test_toetst_aan_het_werkelijke_setpoint(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(m) or True))
        # Het schema zegt 18, maar de brouwer heeft de koeling zelf op 24 gezet
        # en de tank staat keurig op 24. Dat is geen storing.
        self._seed([24.0] * 37)
        self._koppel_climate()
        monkeypatch.setattr(srv, '_ha_fetch_climate_setpoint', lambda e: 24.0)
        try:
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_alarmen', []) == []
            assert calls == []
            rij = srv._read_json('tank_setpoints', [])[0]
            assert rij['tank'] == 'T1' and rij['setpoint'] == 24.0
            # Eerste waarneming: geen wisselmoment, dus ook geen instelvenster
            # dat een lopende storing zou verzwijgen.
            assert rij['sinds'] is None and rij['gezien']
        finally:
            self._clean()

    def test_alarm_als_de_tank_het_setpoint_niet_haalt(self, app, monkeypatch):
        calls = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (calls.append(m) or True))
        # Schema én meting zeggen 24, maar de koeling stuurt op 18: de tank
        # hangt al uren zes graden boven z'n setpoint.
        self._seed([24.0] * 37, doel=24)
        self._koppel_climate()
        monkeypatch.setattr(srv, '_ha_fetch_climate_setpoint', lambda e: 18.0)
        try:
            srv._tank_bewaking_tick()
            alarmen = srv._read_json('tank_alarmen', [])
            assert len(alarmen) == 1 and alarmen[0]['doel'] == 18.0
            assert len(calls) == 1
        finally:
            self._clean()

    def test_setpoint_wissel_zet_sinds_en_geeft_instelruimte(self, app, monkeypatch):
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        self._seed([24.0] * 37, doel=24)
        self._koppel_climate()
        monkeypatch.setattr(srv, '_ha_fetch_climate_setpoint', lambda e: 24.0)
        try:
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_alarmen', []) == []
            # De brouwer zet de koeling naar 12 (cold crash): de tank staat nog
            # op 24, maar dat is instellen — geen storing.
            monkeypatch.setattr(srv, '_ha_fetch_climate_setpoint', lambda e: 12.0)
            srv._tank_bewaking_tick()
            rij = srv._read_json('tank_setpoints', [])[0]
            assert rij['setpoint'] == 12.0 and rij['sinds']
            assert srv._read_json('tank_alarmen', []) == []
        finally:
            self._clean()

    def test_ongewijzigd_setpoint_schrijft_niet_elke_ronde(self, app, monkeypatch):
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        self._seed([18.2] * 37)
        self._koppel_climate()
        monkeypatch.setattr(srv, '_ha_fetch_climate_setpoint', lambda e: 18.0)
        try:
            srv._tank_bewaking_tick()
            versie = srv._data_version('tank_setpoints')
            srv._tank_bewaking_tick()
            assert srv._data_version('tank_setpoints') == versie
        finally:
            self._clean()

    def test_onleesbare_climate_valt_terug_op_het_schema(self, app, monkeypatch):
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        # Geen enkele waarde te lezen (HA even weg): het schema blijft gelden,
        # dus 24 °C op een doel van 18 is gewoon alarm.
        self._seed([24.0] * 37)
        self._koppel_climate()
        monkeypatch.setattr(srv, '_ha_fetch_climate_setpoint', lambda e: None)
        try:
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_setpoints', []) == []
            assert len(srv._read_json('tank_alarmen', [])) == 1
        finally:
            self._clean()

    def test_zonder_climate_koppeling_geen_setpoints(self, app, monkeypatch):
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        gelezen = []
        monkeypatch.setattr(srv, '_ha_fetch_climate_setpoint',
                            lambda e: (gelezen.append(e) or 18.0))
        self._seed([24.0] * 37)
        try:
            srv._tank_bewaking_tick()
            assert gelezen == []            # niets te lezen zonder koppeling
            assert len(srv._read_json('tank_alarmen', [])) == 1
        finally:
            self._clean()


class TestRuimteklimaat:
    """De airco van de ruimte bijzetten als een tank zijn setpoint niet haalt:
    koelen als hij te warm blijft, verwarmen als hij te koud blijft.

    Wat níét mag: de airco aanzetten voor een tank die netjes naar zijn doel
    beweegt, een airco overnemen die iemand zelf gebruikt, een andere tank in
    de ruimte de verkeerde kant op duwen, of koelen en verwarmen tegelijk
    willen."""

    NU = 1_800_000_000.0
    CFG = srv._ruimteklimaat_cfg({})
    STIL = 45 * 60
    ENTITY = 'climate.ruimte'

    @classmethod
    def _reeks(cls, temps, stap_min=10):
        """Meetpunten tot nu; temps[0] is het oudste punt."""
        stap = stap_min * 60
        start = cls.NU - (len(temps) - 1) * stap
        return [(start + i * stap, t) for i, t in enumerate(temps)]

    @classmethod
    def _vlak(cls, temp, uren):
        return cls._reeks([temp] * (uren * 6 + 1))

    def _tank(self, doel, punten, doel_sinds=None, tank='T1', naam='Tripel', cfg=None):
        a = srv._rk_tank(doel, self.NU - 5 * 86400 if doel_sinds is None else doel_sinds,
                         punten, self.NU, cfg or self.CFG, self.STIL)
        a.update(tank=tank, batch_id=1, naam=naam)
        return a

    @staticmethod
    def _staat(stand='off', setpoint=19.0, ruimte=22.0, **extra):
        return {'stand': stand, 'setpoint': setpoint, 'ruimte': ruimte, 'min': 17.0,
                'max': 30.0, 'stap': 1.0, 'naam': 'Ruimte',
                'modi': ['off', 'heat_cool', 'cool', 'heat', 'fan_only', 'dry'], **extra}

    AIRCO = {**CFG, 'entity': 'climate.ruimte', 'richting': 'koelen'}

    def _besluit(self, tanks, staat, vorige=None, **airco):
        return srv._rk_besluit({**self.AIRCO, **airco}, tanks, staat, vorige or {}, self.NU)

    def _eigen(self, richting='koelen', uren_aan=2.0, setpoint=18.0, gezien=18.0):
        sinds = datetime.datetime.fromtimestamp(self.NU - uren_aan * 3600, datetime.timezone.utc)
        return {'eigen': True, 'richting': richting, 'sinds': sinds.isoformat(),
                'setpoint': setpoint, 'gezien_setpoint': gezien}

    # ── Haalt de tank het? ──────────────────────────────────────────────────

    def test_hangende_cold_crash_wil_koeling(self):
        a = self._tank(2.0, self._vlak(3.5, 3))
        assert a['wil'] == 'koelen' and a['vers'] and abs(a['trend']) < 0.05

    def test_te_koude_ale_wil_warmte(self):
        a = self._tank(20.0, self._vlak(17.5, 3))
        assert a['wil'] == 'verwarmen' and a['te_koud']

    def test_een_tank_die_nadert_haalt_het_wel(self):
        # Drie uur lang een halve graad per uur naar het doel: de eigen regeling wint.
        zakt = self._tank(2.0, self._reeks([6 - i * (0.5 / 6) for i in range(19)]))
        assert zakt['wil'] is None and zakt['bijna'] == 'koelen' and zakt['trend'] < -0.4
        stijgt = self._tank(20.0, self._reeks([15 + i * (0.5 / 6) for i in range(19)]))
        assert stijgt['wil'] is None and stijgt['bijna'] == 'verwarmen'

    def test_vlak_na_een_setpointwissel_nog_niet(self):
        # Veertig minuten geleden van 18 naar 12: dat het bier er nog boven
        # zit is de bedoeling, geen falende koeling.
        a = self._tank(12.0, self._vlak(18, 6), doel_sinds=self.NU - 40 * 60)
        assert a['wil'] is None and a['bijna'] == 'koelen' and a['buiten_min'] < 60

    def test_binnen_de_startmarge_niets(self):
        a = self._tank(2.0, self._vlak(2.8, 3))
        assert a['wil'] is None and a['bijna'] is None
        assert not a['klaar_koelen'] and a['klaar_verwarmen']

    def test_op_temperatuur(self):
        assert self._tank(2.0, self._vlak(2.2, 1))['klaar_koelen']
        assert not self._tank(2.0, self._reeks([2.2] * 3))['klaar_koelen']   # pas 20 minuten
        assert self._tank(20.0, self._vlak(19.8, 1))['klaar_verwarmen']

    def test_stille_sensor_zegt_niets(self):
        punten = [(ts - 2 * 3600, t) for ts, t in self._vlak(3.5, 3)]
        a = self._tank(2.0, punten)
        assert not a['vers'] and a['wil'] is None

    # ── Op welke temperatuur? ───────────────────────────────────────────────

    def test_koelen_nooit_kouder_dan_de_warmste_tank_in_de_ruimte(self):
        tanks = [self._tank(2.0, self._vlak(3.5, 3)),
                 self._tank(18.5, self._vlak(18.5, 3), tank='T2', naam='Saison')]
        # De ale op 18,5 °C heeft alleen koeling: de ruimte gaat naar 19, niet 18.
        assert srv._rk_setpoint(self.AIRCO, 'koelen', tanks, self._staat()) == 19.0
        assert srv._rk_setpoint(self.AIRCO, 'koelen', tanks[:1], self._staat()) == 18.0
        # En nooit buiten het bereik van de airco.
        laag = {**self.AIRCO, 'koelen_tot': 12.0}
        assert srv._rk_setpoint(laag, 'koelen', [], self._staat()) == 17.0

    def test_verwarmen_nooit_warmer_dan_de_tank_die_warmte_vraagt(self):
        tanks = [self._tank(18.5, self._vlak(16.0, 3)),
                 self._tank(10.0, self._vlak(10.2, 3), tank='T2', naam='Lager')]
        # Ingesteld op 22, maar de koude ale wil 18,5: afgerond naar beneden = 18.
        airco = {**self.AIRCO, 'richting': 'verwarmen', 'verwarmen_tot': 22.0}
        assert srv._rk_setpoint(airco, 'verwarmen', tanks, self._staat()) == 18.0
        # De lager op 10 °C remt het verwarmen niet: die heeft zelf koeling.
        assert srv._rk_setpoint(airco, 'verwarmen', tanks[1:], self._staat()) == 22.0

    # ── Het besluit ─────────────────────────────────────────────────────────

    def test_koelt_als_een_tank_te_warm_blijft(self):
        b = self._besluit([self._tank(2.0, self._vlak(3.5, 3))], self._staat())
        assert b['actie'] == 'aan' and b['richting'] == 'koelen' and b['setpoint'] == 18.0
        assert b['tank']['tank'] == 'T1'

    def test_verwarmt_als_een_tank_te_koud_blijft(self):
        b = self._besluit([self._tank(20.0, self._vlak(17.5, 3))], self._staat(ruimte=12.0),
                          richting='verwarmen')
        assert b['actie'] == 'aan' and b['richting'] == 'verwarmen' and b['setpoint'] == 20.0

    def test_alleen_de_ingestelde_richting(self):
        # Een airco die alleen mag koelen, verwarmt niet voor een koude tank.
        b = self._besluit([self._tank(20.0, self._vlak(17.5, 3))], self._staat(ruimte=12.0))
        assert b['actie'] is None and b['stand'] == 'uit'
        # 'beide' doet allebei.
        b = self._besluit([self._tank(20.0, self._vlak(17.5, 3))], self._staat(ruimte=12.0),
                          richting='beide')
        assert b['actie'] == 'aan' and b['richting'] == 'verwarmen'

    def test_tegenstrijdige_vraag_doet_niets(self):
        tanks = [self._tank(2.0, self._vlak(3.5, 3)),
                 self._tank(20.0, self._vlak(17.5, 3), tank='T2', naam='Saison')]
        b = self._besluit(tanks, self._staat(), richting='beide')
        assert b['actie'] is None and b['stand'] == 'tegenstrijdig'
        # Ook een airco die alleen mag koelen, koelt niet terwijl T2 juist warmte wil.
        b = self._besluit(tanks, self._staat())
        assert b['actie'] is None and b['stand'] == 'tegenstrijdig' and b['tank']['tank'] == 'T2'

    def test_neemt_een_airco_die_al_aan_staat_niet_over(self):
        b = self._besluit([self._tank(2.0, self._vlak(3.5, 3))], self._staat('heat'))
        assert b['actie'] is None and b['stand'] == 'bezet'

    def test_niet_aan_als_de_ruimte_al_op_temperatuur_is(self):
        b = self._besluit([self._tank(2.0, self._vlak(3.5, 3))], self._staat(ruimte=18.0))
        assert b['actie'] is None and b['stand'] == 'al_op_temp'
        b = self._besluit([self._tank(20.0, self._vlak(17.5, 3))], self._staat(ruimte=21.0),
                          richting='verwarmen')
        assert b['actie'] is None and b['stand'] == 'al_op_temp'

    def test_beschermt_een_andere_tank(self):
        # Koelen niet terwijl een ale al net te koud is (maar nog niet lang genoeg).
        koud = self._reeks([18.5] * 13 + [17.2] * 3)
        tanks = [self._tank(2.0, self._vlak(3.5, 3)),
                 self._tank(18.5, koud, tank='T2', naam='Saison')]
        b = self._besluit(tanks, self._staat())
        assert b['actie'] is None and b['stand'] == 'beschermd' and b['tank']['tank'] == 'T2'
        # Verwarmen niet terwijl een andere tank al te warm is.
        warm = self._reeks([10.0] * 13 + [11.3] * 3)
        tanks = [self._tank(20.0, self._vlak(17.5, 3)),
                 self._tank(10.0, warm, tank='T2', naam='Lager')]
        b = self._besluit(tanks, self._staat(ruimte=12.0), richting='verwarmen')
        assert b['actie'] is None and b['stand'] == 'beschermd' and b['tank']['tank'] == 'T2'

    def test_wacht_terwijl_de_tank_nog_niet_lang_genoeg_ernaast_zit(self):
        punten = self._vlak(2.1, 3)[:-3] + self._reeks([3.5, 3.5, 3.5])
        b = self._besluit([self._tank(2.0, punten)], self._staat())
        assert b['actie'] is None and b['stand'] == 'wacht' and b['richting'] == 'koelen'

    def test_pauze_na_handmatig_ingrijpen(self):
        tot = datetime.datetime.fromtimestamp(self.NU + 3600, datetime.timezone.utc).isoformat()
        b = self._besluit([self._tank(2.0, self._vlak(3.5, 3))], self._staat(),
                          vorige={'pauze_tot': tot})
        assert b['actie'] is None and b['stand'] == 'pauze'

    def test_uit_als_de_tanks_op_temperatuur_zijn(self):
        b = self._besluit([self._tank(2.0, self._vlak(2.2, 2))],
                          self._staat('cool', 18.0), self._eigen())
        assert b['actie'] == 'uit' and b['reden'] == 'op_temperatuur'
        b = self._besluit([self._tank(20.0, self._vlak(19.9, 2))],
                          self._staat('heat', 20.0), self._eigen('verwarmen', setpoint=20.0, gezien=20.0),
                          richting='verwarmen')
        assert b['actie'] == 'uit' and b['reden'] == 'op_temperatuur'

    def test_minstens_een_uur_aan(self):
        b = self._besluit([self._tank(2.0, self._vlak(2.2, 2))],
                          self._staat('cool', 18.0), self._eigen(uren_aan=0.5))
        assert b['actie'] is None and b['stand'] == 'aan'

    def test_meteen_uit_als_een_tank_de_verkeerde_kant_op_gaat(self):
        tanks = [self._tank(2.0, self._vlak(3.0, 2)),
                 self._tank(18.5, self._vlak(17.2, 2), tank='T2', naam='Saison')]
        b = self._besluit(tanks, self._staat('cool', 18.0), self._eigen(uren_aan=0.2))
        assert b['actie'] == 'uit' and b['reden'] in ('beschermd', 'tegenstrijdig')
        tanks = [self._tank(20.0, self._vlak(18.0, 2)),
                 self._tank(10.0, self._vlak(11.3, 2), tank='T2', naam='Lager')]
        b = self._besluit(tanks, self._staat('heat', 18.0),
                          self._eigen('verwarmen', uren_aan=0.2), richting='verwarmen')
        assert b['actie'] == 'uit' and b['reden'] in ('beschermd', 'tegenstrijdig')

    def test_uit_zonder_tank_of_verse_meting(self):
        b = self._besluit([], self._staat('cool', 18.0), self._eigen())
        assert b['actie'] == 'uit' and b['reden'] == 'geen_tanks'
        stil = [(ts - 2 * 3600, t) for ts, t in self._vlak(3.5, 3)]
        b = self._besluit([self._tank(2.0, stil)], self._staat('cool', 18.0), self._eigen())
        assert b['actie'] == 'uit' and b['reden'] == 'geen_meting'

    def test_uit_als_de_richting_niet_meer_mag(self):
        b = self._besluit([self._tank(2.0, self._vlak(3.5, 3))], self._staat('cool', 18.0),
                          self._eigen(), richting='verwarmen')
        assert b['actie'] == 'uit' and b['reden'] == 'uitgezet'

    def test_met_de_hand_bijgesteld_is_overgenomen(self):
        warm = [self._tank(2.0, self._vlak(3.5, 3))]
        for staat in (self._staat('off', 18.0), self._staat('cool', 21.0), self._staat('heat', 18.0)):
            b = self._besluit(warm, staat, self._eigen())
            assert b['vrijgeven'] and b['actie'] is None and b['stand'] == 'overgenomen'

    def test_een_afgerond_setpoint_is_niet_overgenomen(self):
        # De app vroeg 18,5; de airco zegt stappen van 0,5 te kennen maar meldt
        # 18. Dat telt als van ons (hij kreeg het setpoint, hij rondt af).
        warm = [self._tank(2.0, self._vlak(3.5, 3))]
        b = self._besluit(warm, self._staat('cool', 18.0, stap=0.5),
                          self._eigen(setpoint=18.5, gezien=18.0), koelen_tot=18.5)
        assert not b['vrijgeven'] and b['actie'] is None and b['stand'] == 'aan'

    def test_setpoint_schuift_mee_met_een_warmere_tank(self):
        tanks = [self._tank(2.0, self._vlak(3.5, 3)),
                 self._tank(20.0, self._vlak(20.0, 3), tank='T2', naam='Saison')]
        b = self._besluit(tanks, self._staat('cool', 18.0), self._eigen())
        assert b['actie'] == 'setpoint' and b['setpoint'] == 20.0

    def test_onbereikbare_airco_doet_niets(self):
        b = self._besluit([self._tank(2.0, self._vlak(3.5, 3))], None, self._eigen())
        assert b['actie'] is None and b['stand'] == 'onbereikbaar'

    # ── Instellingen ────────────────────────────────────────────────────────

    def test_instellingen_vallen_terug_op_defaults(self):
        cfg = srv._ruimteklimaat_cfg({'ruimteklimaat': {
            'enabled': 'ja', 'start_marge': 0, 'start_min': '90', 'herstel': 0,
            'stop_marge': -1, 'entity': 'climate.ruimte', 'koelen_tot': '19',
            'tanks': ['T1', 2, True, ''], 'richting': 'blazen'}})
        assert cfg['enabled'] is False                           # alleen een echte true
        assert cfg['start_marge'] == 1.0 and cfg['start_min'] == 90.0
        assert cfg['herstel'] == 0.0                             # 0 mag
        assert cfg['stop_marge'] == 0.3
        assert cfg['entity'] == 'climate.ruimte' and cfg['tanks'] == ['2', 'T1']
        assert cfg['koelen_tot'] == 19.0 and cfg['verwarmen_tot'] == srv._RK_VERWARMEN_TOT_DEFAULT
        assert cfg['richting'] == 'koelen'                       # onbekend = koelen
        assert srv._ruimteklimaat_cfg({'ruimteklimaat': {'entity': 'sensor.geen_airco'}})['entity'] is None
        assert srv._ruimteklimaat_cfg({'ruimteklimaat': {'richting': 'beide'}})['richting'] == 'beide'

    def test_python_en_typescript_gebruiken_dezelfde_defaults(self):
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'ruimteklimaat.ts').read_text(encoding='utf-8')
        blok = bron.split('RUIMTEKLIMAAT_DEFAULTS')[1].split('}')[0]
        ts_waarden = dict(re.findall(r'(\w+):\s*([\d.]+)', blok))
        assert ts_waarden, 'RUIMTEKLIMAAT_DEFAULTS niet gevonden in ruimteklimaat.ts'
        for sleutel, waarde in srv._RUIMTEKLIMAAT_DEFAULTS.items():
            assert float(ts_waarden[sleutel]) == waarde, f'{sleutel} loopt uiteen'
        for naam, waarde in (('RK_KOELEN_TOT_DEFAULT', srv._RK_KOELEN_TOT_DEFAULT),
                             ('RK_VERWARMEN_TOT_DEFAULT', srv._RK_VERWARMEN_TOT_DEFAULT)):
            gevonden = re.search(naam + r' = ([\d.]+)', bron)
            assert gevonden and float(gevonden.group(1)) == waarde, naam

    # ── De tick tegen een nep-airco ─────────────────────────────────────────

    @staticmethod
    def _clean():
        conn = srv._db()
        with conn:
            for key in ('batches', 'gist_metingen', 'tank_alarmen', 'tank_setpoints'):
                conn.execute('DELETE FROM records WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))
            for key in ('ha_instellingen', 'notificatie_instellingen', 'ruimteklimaat_status'):
                conn.execute('DELETE FROM kv WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))

    @pytest.fixture()
    def airco(self, monkeypatch):
        """Een nep-airco in HA: `staat` is wat HA meldt, `aanroepen` wat de
        server vroeg. Een aanroep werkt de staat bij zoals HA dat zou doen."""
        staat = {self.ENTITY: self._staat(), 'climate.andere': self._staat()}
        aanroepen, meldingen = [], []

        def dienst(service, data):
            aanroepen.append((service, dict(data)))
            s = staat[data['entity_id']]
            if service == 'set_hvac_mode':
                s['stand'] = data['hvac_mode']
            else:
                s['setpoint'] = float(data['temperature'])
            return True

        monkeypatch.setattr(srv, '_ha_climate_staat',
                            lambda e: dict(staat[e]) if staat.get(e) else None)
        monkeypatch.setattr(srv, '_ha_climate_dienst', dienst)
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (meldingen.append(m) or True))
        yield {'staat': staat, 'aanroepen': aanroepen, 'meldingen': meldingen}
        self._clean()

    def _seed(self, temps, doel=2.0, enabled=True, **airco):
        srv._write_json('ha_instellingen', {
            'enabled': True,
            'sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.t1'}],
            'ruimteklimaat': {'enabled': enabled, 'entity': self.ENTITY, 'richting': 'beide',
                              'koelen_tot': 18, 'verwarmen_tot': 20, 'tanks': ['T1'], **airco}})
        srv._write_json('notificatie_instellingen',
                        {'enabled': True, 'notify_service': 'mobile_app_test'})
        srv._write_json('batches', [{
            'id': 1, 'naam': 'Tripel', 'tank': 'T1', 'status': 'Conditioneren',
            'vergistingsprofiel': [{'temp': doel, 'tijd': 6}],
            'vergisting_stap_start': (datetime.datetime.now(datetime.timezone.utc)
                                      - datetime.timedelta(days=3)).isoformat()}])
        self._meet(temps)

    @staticmethod
    def _meet(temps):
        srv._write_json('gist_metingen', TestTankBewaking._metingen(1, temps))

    @staticmethod
    def _status():
        return srv._read_json('ruimteklimaat_status', {}) or {}

    def _schuif_sinds(self, uren):
        """Doe alsof de app de airco `uren` geleden aanzette."""
        st = self._status()
        st['sinds'] = (datetime.datetime.now(datetime.timezone.utc)
                       - datetime.timedelta(hours=uren)).isoformat()
        srv._write_json('ruimteklimaat_status', st)

    def test_koelt_en_zet_weer_uit(self, app, airco):
        self._seed([3.5] * 19)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'] == [
            ('set_hvac_mode', {'entity_id': self.ENTITY, 'hvac_mode': 'cool'}),
            ('set_temperature', {'entity_id': self.ENTITY, 'temperature': 18.0})]
        regel = self._status()
        assert regel['eigen'] is True and regel['richting'] == 'koelen' and regel['setpoint'] == 18.0
        assert regel['tank']['tank'] == 'T1' and regel['laatste_actie']['soort'] == 'aan'
        assert len(airco['meldingen']) == 1 and 'koelt de ruimte' in airco['meldingen'][0]

        # De tank zakt naar 2,1 °C. Maar de airco draait pas net: nog niet uit.
        self._meet([2.1] * 13)
        srv._ruimteklimaat_tick()
        assert len(airco['aanroepen']) == 2 and self._status()['eigen'] is True

        # Een uur later: uit, met een herstelmelding.
        self._schuif_sinds(2)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'][-1] == (
            'set_hvac_mode', {'entity_id': self.ENTITY, 'hvac_mode': 'off'})
        regel = self._status()
        assert regel['eigen'] is False and regel['laatste_actie']['reden'] == 'op_temperatuur'
        assert len(airco['meldingen']) == 2 and 'op temperatuur' in airco['meldingen'][1]

    def test_verwarmt_een_te_koude_tank(self, app, airco):
        airco['staat'][self.ENTITY]['ruimte'] = 12.0
        self._seed([17.5] * 19, doel=20.0)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'] == [
            ('set_hvac_mode', {'entity_id': self.ENTITY, 'hvac_mode': 'heat'}),
            ('set_temperature', {'entity_id': self.ENTITY, 'temperature': 20.0})]
        regel = self._status()
        assert regel['eigen'] is True and regel['richting'] == 'verwarmen'
        assert 'verwarmt de ruimte' in airco['meldingen'][0]
        # Op temperatuur en een uur later: uit.
        self._meet([19.9] * 13)
        self._schuif_sinds(2)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'][-1][1]['hvac_mode'] == 'off'
        assert self._status()['eigen'] is False

    def test_laat_een_airco_los_die_iemand_zelf_uitzet(self, app, airco):
        self._seed([3.5] * 19)
        srv._ruimteklimaat_tick()
        srv._ruimteklimaat_tick()               # eerste ronde ná het zetten: setpoint gezien
        airco['staat'][self.ENTITY]['stand'] = 'off'   # de brouwer zet hem uit
        n = len(airco['aanroepen'])
        srv._ruimteklimaat_tick()
        regel = self._status()
        assert regel['eigen'] is False and regel['stand'] == 'overgenomen' and regel['pauze_tot']
        # Ook de ronde daarna: geen nieuwe poging, de tank is nog steeds warm.
        srv._ruimteklimaat_tick()
        assert len(airco['aanroepen']) == n and self._status()['stand'] == 'pauze'

    def test_laat_een_airco_los_die_iemand_bijstelt(self, app, airco):
        self._seed([3.5] * 19)
        srv._ruimteklimaat_tick()
        srv._ruimteklimaat_tick()
        airco['staat'][self.ENTITY]['setpoint'] = 22.0
        srv._ruimteklimaat_tick()
        assert self._status()['eigen'] is False
        # De app zet hem later ook niet uit: hij is nu van de brouwer.
        self._meet([2.0] * 13)
        self._schuif_sinds(3)
        srv._ruimteklimaat_tick()
        assert airco['staat'][self.ENTITY]['stand'] == 'cool'

    def test_neemt_een_draaiende_airco_niet_over(self, app, airco):
        airco['staat'][self.ENTITY] = self._staat('heat')
        self._seed([3.5] * 19)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'] == [] and self._status()['stand'] == 'bezet'

    def test_uitzetten_van_de_functie_ruimt_op(self, app, airco):
        self._seed([3.5] * 19)
        srv._ruimteklimaat_tick()
        self._seed([3.5] * 19, enabled=False)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'][-1][1]['hvac_mode'] == 'off'
        assert 'entity' not in self._status()
        assert 'staat uit in BrewAdmin' in airco['meldingen'][-1]
        # Daarna is er niets meer te doen.
        n = len(airco['aanroepen'])
        srv._ruimteklimaat_tick()
        assert len(airco['aanroepen']) == n

    def test_zonder_instelling_niets(self, app, airco):
        self._seed([3.5] * 19, enabled=False)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'] == [] and srv._read_json('ruimteklimaat_status') is None

    def test_een_andere_airco_kiezen_zet_de_oude_uit(self, app, airco):
        self._seed([3.5] * 19)
        srv._ruimteklimaat_tick()
        assert airco['staat'][self.ENTITY]['stand'] == 'cool'
        self._seed([3.5] * 19, entity='climate.andere')
        srv._ruimteklimaat_tick()
        # De oude gaat uit, de nieuwe neemt het over.
        assert airco['staat'][self.ENTITY]['stand'] == 'off'
        assert airco['staat']['climate.andere']['stand'] == 'cool'
        assert self._status()['entity'] == 'climate.andere' and self._status()['eigen'] is True

    def test_gezonde_tank_niets(self, app, airco):
        self._seed([2.3] * 19)
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'] == [] and self._status()['stand'] == 'uit'

    def test_schrijft_niet_elke_ronde(self, app, airco):
        self._seed([3.5] * 19)
        srv._ruimteklimaat_tick()
        srv._ruimteklimaat_tick()
        versie = srv._data_version('ruimteklimaat_status')
        srv._ruimteklimaat_tick()
        assert srv._data_version('ruimteklimaat_status') == versie

    def test_tank_buiten_de_lijst_telt_niet(self, app, airco):
        self._seed([3.5] * 19, tanks=['T2'])
        srv._ruimteklimaat_tick()
        assert airco['aanroepen'] == []

    def test_status_is_niet_terug_te_zetten_en_alleen_beheer(self):
        assert 'ruimteklimaat_status' in srv._NIET_TERUGZETBAAR
        assert 'ruimteklimaat_status' in srv._BEHEER_KEYS
        assert srv._KEY_TYPES['ruimteklimaat_status'] == 'object'


# ── Lokale tijd zoals de app (dag-datums, wintertijd) ───────────────────────

# POSIX-notatie van Europe/Amsterdam: werkt ook zonder tzdata in de container.
_TZ_AMSTERDAM = 'CET-1CEST,M3.5.0,M10.5.0/3'


@pytest.fixture()
def amsterdam(monkeypatch):
    """Draai de test in Nederlandse tijd (de Supervisor geeft TZ mee aan de
    addon). Na afloop de oude tijdzone terug."""
    monkeypatch.setenv('TZ', _TZ_AMSTERDAM)
    time.tzset()
    yield
    monkeypatch.undo()
    time.tzset()


class TestLokaleTijd:
    """`_iso_naar_epoch` zette een dag-datum op middernacht UTC, de app
    (`new Date(`${iso}T00:00`)`, vergisting.ts) op lokale middernacht: bij de
    start van stap 1 liepen server en app een (winter) tot twee (zomer) uur
    uiteen. En `_meting_epoch` las de lokale kloktijd van een automatische
    meting terug; in het herhaalde uur van de wintertijdwissel koos dat het
    eerdere moment, zodat de bewaking elk jaar vals 'sensor stil' meldde."""

    def test_dag_datum_is_lokale_middernacht(self, amsterdam):
        # Gelijk aan wat de browser geeft voor new Date('…T00:00').
        assert srv._iso_naar_epoch('2026-07-05') == 1783202400    # zomer, UTC+2
        assert srv._iso_naar_epoch('2026-01-05') == 1767567600    # winter, UTC+1
        # Tijdstip zonder tijdzone: ook lokaal, net als new Date('…T10:00').
        assert srv._iso_naar_epoch('2026-07-05T10:00') == 1783202400 + 10 * 3600
        # Met Z of offset telt die, ongeacht de tijdzone van de server.
        assert srv._iso_naar_epoch('2026-07-05T00:00:00Z') == 1783209600
        assert srv._iso_naar_epoch('2026-07-05T00:00:00+00:00') == 1783209600
        assert srv._iso_naar_epoch('onzin') is None
        assert srv._iso_naar_epoch(None) is None

    def test_stap_1_start_op_lokale_middernacht(self, amsterdam):
        batch = {'status': 'Vergisten', 'vergistingsprofiel': [{'temp': 18, 'tijd': 5}],
                 'tank_historie': [{'status': 'Vergisten', 'from': '2026-07-05'}]}
        assert srv._tank_doel(batch)[1] == 1783202400

    def test_meting_epoch_geeft_ts_voorrang(self, amsterdam):
        # 02:30 lokaal komt op 25 oktober twee keer voor; `ts` zegt welke.
        rij = {'datum': '2026-10-25', 'tijd': '02:30', 'ts': '2026-10-25T01:30:00+00:00'}
        assert srv._meting_epoch(rij) == datetime.datetime(
            2026, 10, 25, 1, 30, tzinfo=datetime.timezone.utc).timestamp()
        # Zonder (bruikbare) `ts` precies zoals voorheen: lokaal teruggeparst.
        oud = {'datum': '2026-03-10', 'tijd': '08:30'}
        verwacht = datetime.datetime(2026, 3, 10, 8, 30).timestamp()
        assert srv._meting_epoch(oud) == verwacht
        assert srv._meting_epoch({**oud, 'ts': 'kapot'}) == verwacht
        assert srv._meting_epoch({**oud, 'ts': None}) == verwacht

    @staticmethod
    def _wintertijd_metingen(met_ts):
        """Automatische metingen elke tien minuten rond de wintertijdwissel,
        zoals _auto_metingen_tick ze wegschrijft (lokale datum/tijd)."""
        start = datetime.datetime(2026, 10, 24, 22, 0, tzinfo=datetime.timezone.utc)
        rijen = []
        for i in range(6 * 6):  # zes uur
            moment = start + datetime.timedelta(minutes=10 * i)
            lokaal = datetime.datetime.fromtimestamp(moment.timestamp())
            rij = {'datum': lokaal.strftime('%Y-%m-%d'), 'tijd': lokaal.strftime('%H:%M'),
                   'temp': 18.0, 'auto': True}
            if met_ts:
                rij['ts'] = moment.isoformat(timespec='seconds')
            rijen.append(rij)
        return rijen

    def test_wintertijdwissel_geeft_geen_vals_sensor_stil(self, amsterdam):
        cfg = srv._bewaking_cfg({})
        begin = datetime.datetime(2026, 10, 25, 0, 0, tzinfo=datetime.timezone.utc).timestamp()
        start = datetime.datetime(2026, 10, 24, 22, 0, tzinfo=datetime.timezone.utc).timestamp()

        def oordelen(met_ts):
            rijen = self._wintertijd_metingen(met_ts)
            statussen = []
            for stap in range(0, 181, 5):
                nu = begin + stap * 60
                # Alleen de metingen die op `nu` al geschreven waren.
                bestaand = [r for i, r in enumerate(rijen) if start + i * 600 <= nu]
                punten = [(srv._meting_epoch(r), r['temp']) for r in bestaand]
                statussen.append(srv._beoordeel_tank(18.0, None, None, punten, nu, cfg)['status'])
            return statussen

        # Met `ts` (zoals de tick nu schrijft): de hele nacht in orde.
        assert set(oordelen(met_ts=True)) == {'ok'}
        # Zonder `ts` — het oude gedrag — zou het herhaalde uur 'sensor stil'
        # geven; die rijen blijven zo gerekend worden (terugval).
        assert 'sensor_stil' in oordelen(met_ts=False)


# ── Niet-eindige getallen (NaN/Infinity) ────────────────────────────────────

class _NepAntwoord:
    def __init__(self, body: bytes):
        self._body = body

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False


class TestNietEindigeGetallen:
    """Een HA-sensor die bij een leesfout 'nan' meldt kwam als float NaN in de
    opslag; Python schreef letterlijk `NaN`, wat geen JSON is. De app kon de
    key (en /api/bulk) daarna niet meer lezen, en voor de bewaking leek een
    kapotte sensor 'ok'."""

    @staticmethod
    def _reset(*keys):
        conn = srv._db()
        with conn:
            for key in keys:
                conn.execute('DELETE FROM records WHERE key=?', (key,))
                conn.execute('DELETE FROM kv WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))

    def _ha(self, monkeypatch, body: bytes):
        monkeypatch.setenv('SUPERVISOR_TOKEN', 'test')
        monkeypatch.setattr(srv.urllib.request, 'urlopen',
                            lambda *a, **k: _NepAntwoord(body))

    @pytest.mark.parametrize('staat', ['nan', 'NaN', 'inf', '-inf', '1e999', 'unavailable', ''])
    def test_ha_state_zonder_eindig_getal_is_niet_te_lezen(self, monkeypatch, staat):
        self._ha(monkeypatch, json.dumps({'state': staat}).encode())
        assert srv._ha_fetch_state('sensor.t1') is None

    def test_ha_state_met_getal(self, monkeypatch):
        self._ha(monkeypatch, b'{"state": "18.4"}')
        assert srv._ha_fetch_state('sensor.t1') == 18.4

    @pytest.mark.parametrize('temperatuur', ['"nan"', '"inf"', '1e999', 'NaN'])
    def test_climate_setpoint_zonder_eindig_getal(self, monkeypatch, temperatuur):
        self._ha(monkeypatch, f'{{"attributes": {{"temperature": {temperatuur}}}}}'.encode())
        assert srv._ha_fetch_climate_setpoint('climate.t1') is None

    def test_climate_setpoint_met_getal(self, monkeypatch):
        self._ha(monkeypatch, b'{"attributes": {"temperature": 18.5}}')
        assert srv._ha_fetch_climate_setpoint('climate.t1') == 18.5

    @pytest.mark.parametrize('waarde', [b'NaN', b'Infinity', b'-Infinity', b'1e999'])
    def test_schrijfwegen_weigeren_niet_eindige_getallen(self, app, waarde):
        key = 'carbonatie_sessies'
        self._reset(key)
        try:
            assert req(app, 'POST', f'/api/data/{key}', body=[{'id': 1, 'druk': 1.2}])[0] == 200
            status, _, headers = req(app, 'GET', f'/api/data/{key}')
            versie = headers.get('X-Data-Version')
            rec = b'{"id":2,"druk":' + waarde + b'}'
            assert req(app, 'POST', f'/api/data/{key}', body=b'[' + rec + b']')[0] == 400
            assert req(app, 'POST', '/api/commit',
                       body=b'{"data":{"' + key.encode() + b'":[' + rec + b']}}')[0] == 400
            assert req(app, 'POST', f'/api/delta/{key}',
                       body=b'{"upsert":[' + rec + b'],"delete":[]}',
                       headers={'X-Data-Version': versie})[0] == 400
            # Niets geschreven.
            status, body, headers = req(app, 'GET', f'/api/data/{key}')
            assert body == [{'id': 1, 'druk': 1.2}]
            assert headers.get('X-Data-Version') == versie
        finally:
            self._reset(key)

    def test_opslag_schrijft_nooit_nan(self, app):
        # Vangnet voor een servertick: zoals JSON.stringify wordt het null.
        assert srv._json_compact({'a': float('nan'), 'b': [float('inf'), 1.5]}) \
            == '{"a":null,"b":[null,1.5]}'
        key = 'carbonatie_sessies'
        self._reset(key)
        try:
            srv._write_json(key, [{'id': 1, 'co2': float('nan')}])
            status, body, _ = req(app, 'GET', f'/api/data/{key}')
            assert status == 200 and body == [{'id': 1, 'co2': None}]
        finally:
            self._reset(key)

    def test_opschoning_bij_start_herstelt_een_besmette_key(self, app):
        conn = srv._db()
        self._reset('gist_metingen', 'batch_notities', 'brewery_details')
        try:
            with conn:
                # Zoals een versie van vóór de filter hem wegschreef.
                conn.execute("INSERT INTO records(key, seq, record_id, data) VALUES "
                             "('gist_metingen', 0, '1', '{\"id\":1,\"temp\":18.0}'), "
                             "('gist_metingen', 1, '2', '{\"id\":2,\"temp\":NaN}')")
                conn.execute("INSERT INTO versies(key, versie, soort) "
                             "VALUES ('gist_metingen', 'oud', 'array')")
                conn.execute("INSERT INTO kv(key, data) VALUES "
                             "('brewery_details', '{\"x\":Infinity}')")
                conn.execute("INSERT INTO versies(key, versie, soort) "
                             "VALUES ('brewery_details', 'oud', 'kv')")
            # 'NaN' in een tekst is gewoon data en blijft ongemoeid.
            srv._write_json('batch_notities', [{'id': 1, 'tekst': 'NaN-bier, Infinity IPA'}])
            notitie_versie = srv._data_version('batch_notities')

            srv._herstel_niet_eindige_getallen(conn)

            status, body, _ = req(app, 'GET', '/api/data/gist_metingen')
            assert status == 200 and body == [{'id': 1, 'temp': 18.0}, {'id': 2, 'temp': None}]
            assert req(app, 'GET', '/api/data/brewery_details')[1] == {'x': None}
            assert srv._data_version('batch_notities') == notitie_versie
            # Het herstel staat in de server-audit.
            regels = [json.loads(r) for f in srv.AUDIT_DIR.glob('audit_*.jsonl')
                      for r in f.read_text(encoding='utf-8').splitlines()]
            hersteld = {r['key'] for r in regels if r.get('actie') == 'nan_herstel'}
            assert {'gist_metingen', 'brewery_details'} <= hersteld
        finally:
            self._reset('gist_metingen', 'batch_notities', 'brewery_details')

    def test_bewaking_laat_zich_niet_maskeren_door_een_nan_meting(self, app, monkeypatch):
        """Een tank ver boven z'n doel met als laatste rij een 'nan' (van een
        kapotte sensor) moet alarm blijven — niet 'ok'."""
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: True)
        tb = TestTankBewaking()
        tb._seed([24.0] * 37)
        try:
            metingen = srv._read_json('gist_metingen', [])
            metingen[-1]['temp'] = 'nan'
            srv._write_json('gist_metingen', metingen)
            srv._tank_bewaking_tick()
            alarmen = srv._read_json('tank_alarmen', [])
            assert len(alarmen) == 1 and alarmen[0]['hersteld_op'] is None
            # Nog een ronde met de NaN-rij: het alarm blijft open.
            srv._tank_bewaking_tick()
            assert srv._read_json('tank_alarmen', [])[0]['hersteld_op'] is None
        finally:
            TestTankBewaking._clean()


# ── Uitdunnen van automatische metingen ─────────────────────────────────────

class TestAutoMetingenUitdunnen:
    """`gist_metingen` groeide met één rij per bewaakte tank per tien minuten,
    zonder grens. Boven de 10 MB die een request mag zijn werd elke handmatige
    meting geweigerd. De server dunt automatische metingen van ouder dan 48 u
    nu uit tot één per batch per uur; handmatige rijen blijven altijd."""

    NU = 1_800_000_000.0

    @classmethod
    def _auto(cls, batch_id, uren, start_id=1):
        """Auto-metingen elke tien minuten over `uren`, eindigend op NU."""
        rijen = []
        n = uren * 6
        for i in range(n + 1):
            ts = cls.NU - (n - i) * 600
            rijen.append({'id': start_id + i, 'batch_id': batch_id, 'temp': 18.0,
                          'auto': True,
                          'ts': datetime.datetime.fromtimestamp(
                              ts, datetime.timezone.utc).isoformat(timespec='seconds')})
        return rijen

    def test_dunt_alleen_oude_automatische_rijen_uit(self):
        oud_handmatig = {'id': 1, 'batch_id': 7, 'datum': '2020-01-01', 'tijd': '09:00', 'sg': 1.050}
        fg = {'id': 2, 'batch_id': 7, 'datum': '2020-01-02', 'sg': 1.010, 'bron': 'fg'}
        onleesbaar = {'id': 3, 'batch_id': 7, 'auto': True, 'temp': 18.0}
        metingen = [oud_handmatig, fg, onleesbaar] + self._auto(7, 72, 100) + self._auto(8, 72, 1000)
        uit = srv._dun_auto_metingen(metingen, self.NU, 48)

        # Handmatige rijen (ook bron 'fg') en rijen zonder tijdstip blijven.
        for rij in (oud_handmatig, fg, onleesbaar):
            assert rij in uit
        grens = self.NU - 48 * 3600
        for batch in (7, 8):
            eigen = [r for r in uit if r.get('batch_id') == batch and r.get('ts')]
            recent = [r for r in eigen if srv._meting_epoch(r) >= grens]
            oud = [r for r in eigen if srv._meting_epoch(r) < grens]
            # De laatste 48 u volledig (elke tien minuten), ouder één per uur:
            # van de 144 oude rijen (24 u × 6) blijven er ~24 over.
            assert len(recent) == 48 * 6 + 1
            uren = [int(srv._meting_epoch(r) // 3600) for r in oud]
            assert len(uren) == len(set(uren)) and 23 <= len(uren) <= 25
            # Per uur de laatste meting van dat uur.
            for r in oud:
                epoch = srv._meting_epoch(r)
                assert epoch % 3600 >= 3000 or epoch // 3600 == grens // 3600
        # Volgorde blijft gelijk, en een tweede ronde verandert niets.
        assert [r['id'] for r in uit] == sorted(r['id'] for r in uit)
        assert srv._dun_auto_metingen(uit, self.NU, 48) == uit

    def test_vers_venster_blijft_ruim_boven_de_bewaking(self):
        assert srv._auto_metingen_vers_uren({}) == 48
        # Een ruim ingestelde trendperiode: de bewaking kijkt 60 u terug.
        assert srv._auto_metingen_vers_uren({'bewaking': {'trend_uren': 20}}) >= 60 + 24

    @staticmethod
    def _clean():
        conn = srv._db()
        with conn:
            for key in ('batches', 'gist_metingen', 'tank_setpoints'):
                conn.execute('DELETE FROM records WHERE key=?', (key,))
                conn.execute('DELETE FROM versies WHERE key=?', (key,))
            conn.execute("DELETE FROM kv WHERE key='ha_instellingen'")
            conn.execute("DELETE FROM versies WHERE key='ha_instellingen'")

    def test_tick_schrijft_ts_en_dunt_eens_per_dag(self, app, monkeypatch):
        nu = time.time()
        srv._write_json('ha_instellingen', {
            'enabled': True, 'sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.t1'}]})
        srv._write_json('batches', [{'id': 7, 'tank': 'T1', 'status': 'Vergisten'}])
        oud = []
        for i in range(3 * 24 * 6):  # drie dagen, van zes tot drie dagen geleden
            ts = nu - 6 * 86400 + i * 600
            oud.append({'id': i + 1, 'batch_id': 7, 'temp': 18.0, 'auto': True,
                        'ts': datetime.datetime.fromtimestamp(
                            ts, datetime.timezone.utc).isoformat(timespec='seconds')})
        handmatig = {'id': 5000, 'batch_id': 7, 'datum': '2020-01-01', 'sg': 1.05}
        srv._write_json('gist_metingen', oud + [handmatig])
        monkeypatch.setattr(srv, '_ha_fetch_state', lambda e: 18.5)
        monkeypatch.setattr(srv, '_auto_metingen_gedund_op', 0.0)
        try:
            srv._auto_metingen_tick()
            metingen = srv._read_json('gist_metingen', [])
            assert handmatig in metingen
            # Alles was ouder dan 48 u: één rij per uur (72 ± 1), plus de
            # handmatige en de nieuwe meting.
            assert len([m for m in metingen if m.get('auto')]) <= 3 * 24 + 2
            nieuw = metingen[-1]
            assert nieuw['temp'] == 18.5 and nieuw['auto'] is True
            assert nieuw['id'] == 5001
            # Absoluut tijdstip naast de lokale datum/tijd.
            assert abs(datetime.datetime.fromisoformat(nieuw['ts']).timestamp() - time.time()) < 60
            assert nieuw['ts'].endswith('+00:00') and nieuw['datum'] and nieuw['tijd']

            # Binnen een dag niet opnieuw: nieuwe oude rijen blijven dan staan.
            srv._write_json('gist_metingen', metingen + oud[:12])
            srv._auto_metingen_tick()
            assert len(srv._read_json('gist_metingen', [])) == len(metingen) + 12 + 1
        finally:
            self._clean()

    def test_druk_en_setpoint_gaan_mee(self, app, monkeypatch):
        """De druksensor (psi → bar) en het verse setpoint van de koeling
        staan op dezelfde automatische meting als de temperatuur."""
        nu_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        srv._write_json('ha_instellingen', {
            'enabled': True,
            'sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.t1'}],
            'druk_sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.druk_t1', 'eenheid': 'psi'}]})
        srv._write_json('batches', [{'id': 7, 'tank': 'T1', 'status': 'Conditioneren'}])
        srv._write_json('tank_setpoints', [
            {'tank': 'T1', 'entity': 'climate.t1', 'setpoint': 2.0, 'sinds': None, 'gezien': nu_iso}])
        srv._write_json('gist_metingen', [])
        waarden = {'sensor.t1': 2.4, 'sensor.druk_t1': 17.4}
        monkeypatch.setattr(srv, '_ha_fetch_state', lambda e: waarden.get(e))
        try:
            srv._auto_metingen_tick()
            [m] = srv._read_json('gist_metingen', [])
            assert m['temp'] == 2.4 and m['setpoint'] == 2.0
            assert m['druk'] == pytest.approx(1.2, abs=0.001)
            assert m['auto'] is True
        finally:
            self._clean()

    def test_alleen_druksensor(self, app, monkeypatch):
        """Een tank met alleen een druksensor krijgt toch een meting, zonder
        temperatuur en dus zonder setpoint; de bewaking leest alleen temp."""
        srv._write_json('ha_instellingen', {
            'enabled': True, 'sensors': [],
            'druk_sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.druk_t1', 'eenheid': 'bar'}]})
        srv._write_json('batches', [{'id': 7, 'tank': 'T1', 'status': 'Vergisten'}])
        srv._write_json('gist_metingen', [])
        monkeypatch.setattr(srv, '_ha_fetch_state', lambda e: 0.85)
        try:
            srv._auto_metingen_tick()
            [m] = srv._read_json('gist_metingen', [])
            assert m['druk'] == 0.85 and 'temp' not in m and 'setpoint' not in m
            assert srv._temp_punten_per_batch([m], 0) == {}
        finally:
            self._clean()

    def test_oud_setpoint_gaat_niet_mee(self, app, monkeypatch):
        oud = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).isoformat()
        srv._write_json('ha_instellingen', {
            'enabled': True, 'sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.t1'}]})
        srv._write_json('batches', [{'id': 7, 'tank': 'T1', 'status': 'Vergisten'}])
        srv._write_json('tank_setpoints', [
            {'tank': 'T1', 'entity': 'climate.t1', 'setpoint': 20.0, 'sinds': None, 'gezien': oud}])
        srv._write_json('gist_metingen', [])
        monkeypatch.setattr(srv, '_ha_fetch_state', lambda e: 19.6)
        try:
            srv._auto_metingen_tick()
            [m] = srv._read_json('gist_metingen', [])
            assert m['temp'] == 19.6 and 'setpoint' not in m and 'druk' not in m
        finally:
            self._clean()

    def test_druk_naar_bar(self):
        assert srv._druk_naar_bar(14.5038, 'psi') == 1.0
        assert srv._druk_naar_bar(120, 'kPa') == 1.2
        assert srv._druk_naar_bar('0.9', None) == 0.9
        assert srv._druk_naar_bar(float('nan'), 'bar') is None
        assert srv._druk_naar_bar('', 'bar') is None

    def test_onleesbare_sensor_schrijft_niets(self, app, monkeypatch):
        srv._write_json('ha_instellingen', {
            'enabled': True, 'sensors': [{'id': 1, 'tank': 'T1', 'entity': 'sensor.t1'}]})
        srv._write_json('batches', [{'id': 7, 'tank': 'T1', 'status': 'Vergisten'}])
        srv._write_json('gist_metingen', [])
        monkeypatch.setenv('SUPERVISOR_TOKEN', 'test')
        monkeypatch.setattr(srv.urllib.request, 'urlopen',
                            lambda *a, **k: _NepAntwoord(b'{"state": "nan"}'))
        try:
            versie = srv._data_version('gist_metingen')
            srv._auto_metingen_tick()
            assert srv._read_json('gist_metingen', []) == []
            assert srv._data_version('gist_metingen') == versie
        finally:
            self._clean()


# ── SPA-statische-cache (performance-audit: gzip + ETag/304) ────────────────

class TestStaticCaching:
    """GET / (SPA-fallback): tot dusver werd `dist/index.html` bij élk
    verzoek van schijf gelezen en ongecomprimeerd geserveerd zonder
    validator (geen ETag/Last-Modified, dus nooit een 304). Deze klasse
    leidt STATIC_FILE om naar een eigen tijdelijk bestand — los van de
    echte 6,5 MB build — en reset de module-cache (`srv._static_cache`)
    zodat elke test met een schone lei begint. urllib volgt 304 niet netjes
    (het gooit een HTTPError of leest gewoon door), dus http.client zoals
    de andere integratietests hierboven."""

    INHOUD = b'<html><body>eerste-versie ' + b'x' * 500 + b'</body></html>'

    @pytest.fixture()
    def static(self, app, tmp_path, monkeypatch):
        pad = tmp_path / 'index.html'
        pad.write_bytes(self.INHOUD)
        monkeypatch.setattr(srv, 'STATIC_FILE', pad)
        # Verse cache-entry per test — anders zou een gelijke mtime uit een
        # vorige test (of de echte build) hier per ongeluk hergebruikt worden.
        srv._static_cache['mtime'] = None
        srv._static_cache['body'] = b''
        srv._static_cache['gzip'] = b''
        srv._static_cache['etag'] = ''
        srv._static_cache['themas'] = {}
        host, poort = app.replace('http://', '').split(':')
        yield pad, host, int(poort)

    @staticmethod
    def _get(host, poort, headers=None):
        conn = http.client.HTTPConnection(host, poort, timeout=10)
        conn.request('GET', '/', headers=headers or {})
        resp = conn.getresponse()
        body = resp.read()
        conn.close()
        return resp, body

    def test_200_heeft_etag_en_vary_maar_geen_content_encoding(self, static):
        _, host, poort = static
        resp, body = self._get(host, poort)
        assert resp.status == 200
        assert body == self.INHOUD
        assert resp.getheader('Content-Length') == str(len(self.INHOUD))
        assert resp.getheader('ETag')
        assert resp.getheader('Vary') == 'Accept-Encoding'
        assert resp.getheader('Content-Encoding') is None
        # De validerende Cache-Control blijft ongewijzigd (altijd revalideren,
        # met een 304 als het antwoord dat toelaat) — geen max-age erbij.
        assert resp.getheader('Cache-Control') == 'no-cache, must-revalidate'

    def test_accept_encoding_gzip_geeft_gecomprimeerde_body(self, static):
        _, host, poort = static
        resp, body = self._get(host, poort, headers={'Accept-Encoding': 'gzip'})
        assert resp.status == 200
        assert resp.getheader('Content-Encoding') == 'gzip'
        assert resp.getheader('Vary') == 'Accept-Encoding'
        assert gzip.decompress(body) == self.INHOUD

    def test_if_none_match_geeft_304_zonder_body(self, static):
        _, host, poort = static
        eerste, _ = self._get(host, poort)
        etag = eerste.getheader('ETag')
        assert etag
        tweede, body2 = self._get(host, poort, headers={'If-None-Match': etag})
        assert tweede.status == 304
        assert body2 == b''
        assert tweede.getheader('ETag') == etag

    def test_onbekende_if_none_match_blijft_200(self, static):
        _, host, poort = static
        resp, body = self._get(host, poort, headers={'If-None-Match': '"niet-de-juiste"'})
        assert resp.status == 200
        assert body == self.INHOUD

    def test_gewijzigd_bestand_geeft_nieuwe_etag_en_inhoud(self, static):
        pad, host, poort = static
        eerste, _ = self._get(host, poort)
        etag1 = eerste.getheader('ETag')
        nieuwe_inhoud = self.INHOUD + b'-gewijzigd'
        pad.write_bytes(nieuwe_inhoud)
        # mtime-resolutie op sommige bestandssystemen is grof (1s) — zet de
        # mtime expliciet in de toekomst zodat de cache de wijziging altijd ziet.
        toekomst = time.time() + 5
        os.utime(pad, (toekomst, toekomst))
        tweede, body2 = self._get(host, poort)
        assert tweede.status == 200
        assert body2 == nieuwe_inhoud
        etag2 = tweede.getheader('ETag')
        assert etag2 and etag2 != etag1
        # De oude ETag hoort nu niet meer te matchen
        derde, body3 = self._get(host, poort, headers={'If-None-Match': etag1})
        assert derde.status == 200
        assert body3 == nieuwe_inhoud


# ── Thema in de eerste weergave (iOS-home-screen-statusbalk) ────────────────

class TestThemaInjectie:
    """iOS 26 bemonstert de html-/body-achtergrond van de éérste weergave voor
    de statusbalk van een home-screen-app en werkt die niet bij als de app
    het thema later via JS zet. De server vult daarom de theme-color-meta en
    de lege `<style id="thema-init">` uit index.html met het opgeslagen
    `nav_theme` — per thema één gecachte variant met eigen ETag."""

    PLAATSHOUDERS = (b'<html><head><meta name="theme-color" content="#451a03" />'
                     b'<style id="thema-init"></style></head><body>x</body></html>')

    @pytest.fixture()
    def static(self, app, tmp_path, monkeypatch):
        pad = tmp_path / 'index.html'
        pad.write_bytes(self.PLAATSHOUDERS)
        monkeypatch.setattr(srv, 'STATIC_FILE', pad)
        srv._static_cache['mtime'] = None
        srv._static_cache['themas'] = {}
        host, poort = app.replace('http://', '').split(':')
        yield host, int(poort)
        srv._write_json('nav_theme', 'amber')

    @staticmethod
    def _get(host, poort, headers=None):
        conn = http.client.HTTPConnection(host, poort, timeout=10)
        conn.request('GET', '/', headers=headers or {})
        resp = conn.getresponse()
        body = resp.read()
        conn.close()
        return resp, body

    def test_python_en_typescript_thematabellen_zijn_gelijk(self):
        # Een thema dat alleen in constants.ts staat krijgt bij het openen
        # amber in de statusbalk; een dat alleen hier staat is onkiesbaar.
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'constants.ts').read_text(encoding='utf-8')
        blok = bron.split('export const NAV_THEMES')[1].split('\n}\n')[0]
        ts = {}
        for naam, inhoud in re.findall(r'^\s+(\w+):\s*\{(.*?)\},?$', blok, re.S | re.M):
            ts[naam] = dict(re.findall(r"(\w+):'(#[0-9a-fA-F]{6})'", inhoud))
        assert set(ts) == set(srv._NAV_THEMAS), 'themanamen lopen uiteen'
        for naam, py in srv._NAV_THEMAS.items():
            for veld, kleur in py.items():
                assert ts[naam][veld].lower() == kleur.lower(), f'{naam}.{veld} loopt uiteen'

    def test_opgeslagen_thema_staat_in_de_head(self, static):
        host, poort = static
        srv._write_json('nav_theme', 'sand')
        resp, body = self._get(host, poort)
        assert resp.status == 200
        zand = srv._NAV_THEMAS['sand']
        assert f'<meta name="theme-color" content="{zand["from"]}" />'.encode() in body
        assert f'--t-bg:{zand["bg"]}'.encode() in body
        assert f'html{{background:{zand["bg"]}}}'.encode() in body
        # Home-screen-modus: html én body donker (de strook achter de klok).
        assert f'(display-mode: standalone){{html,html body{{background:{zand["from"]}}}}}'.encode() in body
        assert resp.getheader('Content-Length') == str(len(body))

    def test_themawissel_geeft_andere_etag_en_inhoud(self, static):
        host, poort = static
        srv._write_json('nav_theme', 'blue')
        blauw, body_blauw = self._get(host, poort)
        srv._write_json('nav_theme', 'green')
        groen, body_groen = self._get(host, poort)
        assert body_blauw != body_groen
        assert blauw.getheader('ETag') != groen.getheader('ETag')
        # De blauwe ETag valideert niet meer tegen de groene variant …
        nog, _ = self._get(host, poort, headers={'If-None-Match': blauw.getheader('ETag')})
        assert nog.status == 200
        # … en gzip levert dezelfde thema-variant.
        gz, body_gz = self._get(host, poort, headers={'Accept-Encoding': 'gzip'})
        assert gz.getheader('Content-Encoding') == 'gzip'
        assert gzip.decompress(body_gz) == body_groen

    def test_onbekend_of_ongeldig_thema_valt_terug_op_de_standaard(self, static):
        # De standaard is amber (App.tsx: THEMA_STANDAARD).
        assert srv._THEMA_STANDAARD == 'amber'
        host, poort = static
        srv._write_json('nav_theme', 'neon')
        _, body = self._get(host, poort)
        assert f'--t-bg:{srv._NAV_THEMAS["amber"]["bg"]}'.encode() in body
        assert srv._thema_naam(['sand']) == 'amber'
        assert srv._thema_naam(None) == 'amber'
        assert srv._thema_naam('sand') == 'sand'
        assert srv._thema_naam('amber') == 'amber'

    def test_typescript_gebruikt_dezelfde_standaard(self):
        bron = (Path(__file__).resolve().parent.parent
                / 'src' / 'utils' / 'constants.ts').read_text(encoding='utf-8')
        assert f"export const THEMA_STANDAARD = '{srv._THEMA_STANDAARD}'" in bron

    def test_build_zonder_plaatshouders_blijft_ongewijzigd(self):
        html = b'<html><body>zonder plaatshouders</body></html>'
        assert srv._pas_thema_toe(html, 'sand') == html


class TestWebsiteTelemetrie:
    """Website-telemetrie: elk uur een momentopname met brouwerijcijfers naar
    de plugin Craftery Brouwerij. Het bericht is een pure functie; de tick
    verstuurt alleen als alles aan staat, en ruimt de site op als hij uitgaat."""

    NU = datetime.datetime(2026, 9, 22, 21, 0).timestamp()
    CREDS = {'storeUrl': 'https://winkel.example', 'consumerKey': 'ck', 'consumerSecret': 'cs',
             'enabled': True}
    TOEGESTAAN = {'bron', 'gisting', 'sensoren', 'waarden', 'regels'}
    TANKREGEL = {'tank', 'bier', 'temp', 'koeling', 'verwarming'}

    @staticmethod
    def _inst(*aan, enabled=True, interval=60):
        return srv._website_instellingen({'enabled': enabled, 'interval_min': interval,
                                          'onderdelen': {k: True for k in aan}})

    @classmethod
    def _meting(cls, batch_id, temp, uren_geleden):
        t = datetime.datetime.fromtimestamp(cls.NU - uren_geleden * 3600)
        return {'batch_id': batch_id, 'datum': t.strftime('%Y-%m-%d'), 'tijd': t.strftime('%H:%M'), 'temp': temp}

    @classmethod
    def _data(cls, **extra):
        d = {
            'tanks': [{'id': 't1', 'naam': 'F1'}, {'id': 't2', 'naam': 'F2'}, {'id': 't3', 'naam': 'F3'}],
            'batches': [
                {'id': 1, 'naam': 'Session NEIPA', 'batch_nummer': '123', 'status': 'Vergisten',
                 'tank': 't2', 'liter_vergist': 500},
                {'id': 2, 'naam': 'Stout', 'batch_nummer': '124', 'status': 'Gepland', 'tank': 't1'},
                {'id': 3, 'naam': 'Pils', 'batch_nummer': '120', 'status': 'Afgevuld'},
                {'id': 4, 'naam': 'Blond', 'batch_nummer': '121', 'status': 'Gesloten'},
            ],
            'ha_instellingen': {'enabled': True, 'sensors': [
                {'id': 1, 'tank': 't1', 'entity': 'sensor.f1'},
                {'id': 2, 'tank': 't2', 'entity': 'sensor.f2'},
                {'id': 3, 'tank': 't3', 'entity': ''},
            ]},
            'gist_metingen': [],
            'tank_alarmen': [],
            'ingredienten': [{'id': 10, 'type': 'Hop'}, {'id': 11, 'type': 'Mout'}, {'id': 12, 'type': 'Gist'}],
            'lots': [
                {'id': 1, 'ingredient_id': 10, 'hoeveelheid': 2400, 'eenheid': 'g', 'beschikbaar': True},
                {'id': 2, 'ingredient_id': 10, 'hoeveelheid': 10, 'eenheid': 'kg', 'beschikbaar': True},
                {'id': 3, 'ingredient_id': 10, 'hoeveelheid': 5, 'eenheid': 'kg', 'beschikbaar': False},
                {'id': 4, 'ingredient_id': 10, 'hoeveelheid': 3, 'eenheid': 'pkg', 'beschikbaar': True},
                {'id': 5, 'ingredient_id': 11, 'hoeveelheid': 125, 'eenheid': 'kg', 'beschikbaar': True},
                {'id': 6, 'ingredient_id': 12, 'hoeveelheid': 1, 'eenheid': 'kg', 'beschikbaar': True},
            ],
            'afvullingen': [
                {'id': 50, 'batch_id': 1, 'hoeveelheid': 60, 'inhoud_per_eenheid': 0.33},
                {'id': 51, 'batch_id': 3, 'aantal': 10, 'inhoud_liter': 20},
            ],
            'verlies_registraties': [{'batch_id': 1, 'liter': 50.2}],
            'uitleveringen': [{'afvulling_id': 51, 'aantal': 4, 'datum': '2026-09-01'}],
            'verplaatsingen': [],
            'afboekingen': [],
            'locaties': [{'id': 1, 'naam': 'AGP', 'is_agp': True}],
            # Dit mag er nooit in terechtkomen.
            'klanten': [{'id': 1, 'naam': 'Geheim BV'}],
            'bestellingen': [{'id': 1, 'totaal': 999}],
        }
        d.update(extra)
        return d

    def _bericht(self, inst, data=None, live=None, bron='BrewAdmin 1.12.78'):
        return srv._website_bericht(inst, data or self._data(),
                                    {'sensor.f1': '4.0', 'sensor.f2': '2.44'} if live is None else live,
                                    self.NU, bron)

    # ── Instellingen ──────────────────────────────────────────────────────
    def test_instellingen_standaard_uit_en_interval_begrensd(self):
        leeg = srv._website_instellingen(None)
        assert leeg['enabled'] is False and leeg['interval_min'] == 60
        assert set(leeg['onderdelen']) == set(srv.WEBSITE_ONDERDELEN)
        assert not any(leeg['onderdelen'].values())
        assert srv._website_instellingen({'interval_min': 5})['interval_min'] == 15
        assert srv._website_instellingen({'interval_min': '999'})['interval_min'] == 240
        # Alleen een echte true zet iets aan.
        inst = srv._website_instellingen({'enabled': 'ja', 'onderdelen': {'gisting': 1, 'hop_kg': True, 'x': True}})
        assert inst['enabled'] is False and inst['onderdelen']['gisting'] is False
        assert inst['onderdelen']['hop_kg'] is True and 'x' not in inst['onderdelen']

    # ── Het bericht ───────────────────────────────────────────────────────
    def test_alles_uit_is_leeg_bericht(self):
        assert self._bericht(self._inst()) == {}
        # De hoofdschakelaar zelf zit niet in de pure functie: die kijkt naar
        # de onderdelen.
        assert self._bericht(self._inst(enabled=False)) == {}

    def test_schakelaars_worden_gerespecteerd(self):
        b = self._bericht(self._inst('hop_kg'))
        assert set(b) == {'bron', 'waarden'} and set(b['waarden']) == {'hop_kg'}
        b = self._bericht(self._inst('sensoren'))
        assert set(b) == {'bron', 'sensoren'}
        b = self._bericht(self._inst('gisting'))
        assert set(b) == {'bron', 'gisting'}
        b = self._bericht(self._inst('batches_gebrouwen', 'mout_kg'))
        assert set(b['waarden']) == {'batches_gebrouwen', 'mout_kg'}

    def test_gisting_alleen_volle_tanks_met_bier(self):
        b = self._bericht(self._inst('gisting'))
        assert b['gisting'] == [{'tank': 'F2', 'bier': '#123 Session NEIPA', 'temp': 2.4}]
        # Alles uit de tank (afgevuld + verlies) → lege tank, niet meesturen.
        data = self._data()
        data['afvullingen'].append({'id': 52, 'batch_id': 1, 'hoeveelheid': 1, 'inhoud_per_eenheid': 500})
        assert 'gisting' not in self._bericht(self._inst('gisting'), data)
        # Zonder naam en nummer is er geen bier → geen regel.
        data = self._data()
        data['batches'][0].update({'naam': '', 'batch_nummer': ''})
        assert 'gisting' not in self._bericht(self._inst('gisting'), data)
        # Zonder batchnummer alleen de naam; tank zonder naam → zijn id.
        data = self._data(tanks=[{'id': 't2'}])
        data['batches'][0]['batch_nummer'] = ''
        assert self._bericht(self._inst('gisting'), data)['gisting'][0] == \
            {'tank': 't2', 'bier': 'Session NEIPA', 'temp': 2.4}

    def test_temperatuur_live_dan_meting_hooguit_twee_uur_oud(self):
        data = self._data(gist_metingen=[self._meting(1, 18.24, 1.5), self._meting(1, 30, 5)])
        # Sensor onbereikbaar → laatste meting (anderhalf uur oud).
        b = self._bericht(self._inst('gisting'), data, live={'sensor.f2': 'unavailable'})
        assert b['gisting'][0]['temp'] == 18.2
        # Supervisor niet te bereiken → idem.
        assert 'temp' in self._bericht(self._inst('gisting'), data, live={})['gisting'][0]
        # Alleen een meting van drie uur oud → geen temperatuur.
        data = self._data(gist_metingen=[self._meting(1, 18.0, 3)])
        regel = self._bericht(self._inst('gisting'), data, live={'sensor.f2': 'unknown'})['gisting'][0]
        assert 'temp' not in regel
        # Een onzinwaarde van de sensor telt niet als temperatuur.
        regel = self._bericht(self._inst('gisting'), self._data(), live={'sensor.f2': '250'})['gisting'][0]
        assert 'temp' not in regel

    def test_sensorstatus(self):
        b = self._bericht(self._inst('sensoren'))
        assert b['sensoren'] == {'online': 2, 'totaal': 2}  # de lege entity telt niet mee
        b = self._bericht(self._inst('sensoren'), live={'sensor.f1': 'unavailable', 'sensor.f2': '3.1'})
        assert b['sensoren'] == {'online': 1, 'totaal': 2}
        b = self._bericht(self._inst('sensoren'), live={'sensor.f2': '3.1'})  # f1 niet te lezen
        assert b['sensoren'] == {'online': 1, 'totaal': 2}
        # Een open sensor_stil-alarm op de tank → niet online; een gesloten wel.
        alarmen = [{'tank': 't1', 'soort': 'sensor_stil', 'hersteld_op': None},
                   {'tank': 't2', 'soort': 'sensor_stil', 'hersteld_op': '2026-09-22T10:00:00+00:00'},
                   {'tank': 't2', 'soort': 'alarm', 'hersteld_op': None}]
        b = self._bericht(self._inst('sensoren'), self._data(tank_alarmen=alarmen))
        assert b['sensoren'] == {'online': 1, 'totaal': 2}
        # HA-sensoren uit → geen sensorblok (0/0 zegt niets).
        data = self._data()
        data['ha_instellingen']['enabled'] = False
        assert 'sensoren' not in self._bericht(self._inst('sensoren'), data)

    def test_voorraadwaarden(self):
        b = self._bericht(self._inst('hop_kg', 'mout_kg', 'liters_tank', 'liters_verpakt', 'batches_gebrouwen'))
        # Hop: 2400 g + 10 kg; niet beschikbaar en 'pkg' tellen niet.
        assert b['waarden']['hop_kg'] == 12.4
        assert b['waarden']['mout_kg'] == 125
        # Tank: 500 − 60 × 0,33 − 50,2 = 430.
        assert b['waarden']['liters_tank'] == 430
        # Verpakt: 60 × 0,33 (batch 1) + (10 − 4) × 20 (batch 3) = 139,8 → 140.
        assert b['waarden']['liters_verpakt'] == 140
        # Gebrouwen: Vergisten, Afgevuld, Gesloten — niet Gepland.
        assert b['waarden']['batches_gebrouwen'] == 3

    def test_grenzen_uit_het_contract(self):
        tanks = [{'id': f't{i}', 'naam': f'Fermentor nummer {i}'} for i in range(12)]
        batches = [{'id': 100 + i, 'naam': '<b>Heel</b> lange naam ' * 6, 'batch_nummer': str(i),
                    'status': 'Conditioneren', 'tank': f't{i}'} for i in range(12)]
        sensors = [{'id': i, 'tank': f't{i % 12}', 'entity': f'sensor.s{i}'} for i in range(1200)]
        data = self._data(tanks=tanks, batches=batches,
                          ha_instellingen={'enabled': True, 'sensors': sensors})
        live = {f'sensor.s{i}': '-45' for i in range(1200)}
        inst = self._inst(*srv.WEBSITE_ONDERDELEN)
        b = self._bericht(inst, data, live=live, bron='BrewAdmin ' + 'x' * 80)
        assert set(b) <= self.TOEGESTAAN
        assert len(b['bron']) <= 40
        assert len(b['gisting']) == 8
        for regel in b['gisting']:
            assert set(regel) <= self.TANKREGEL
            assert 0 < len(regel['tank']) <= 12 and 0 < len(regel['bier']) <= 60
            assert '<' not in regel['bier']
            assert 'temp' not in regel  # −45 °C ligt buiten −30…120
        s = b['sensoren']
        assert isinstance(s['online'], int) and isinstance(s['totaal'], int)
        assert 0 <= s['online'] <= s['totaal'] <= 999
        assert len(b['waarden']) <= 20
        for naam, waarde in b['waarden'].items():
            assert re.match(r'^[a-z0-9_]{1,32}$', naam)
            assert isinstance(waarde, (int, float)) or (isinstance(waarde, str) and len(waarde) <= 40)
        assert len(srv._website_json(b)) <= srv.WEBSITE_MAX_BYTES

    def test_nooit_andere_velden(self):
        b = self._bericht(self._inst(*srv.WEBSITE_ONDERDELEN))
        assert set(b) <= self.TOEGESTAAN
        assert set(b['waarden']) <= {'hop_kg', 'mout_kg', 'liters_tank', 'liters_verpakt', 'batches_gebrouwen'}
        assert set(b['sensoren']) == {'online', 'totaal'}
        for regel in b['gisting']:
            assert set(regel) <= self.TANKREGEL
        tekst = json.dumps(b)
        assert 'Geheim' not in tekst and '999' not in tekst

    # ── Voorraad per locatie (spiegel van voorraadPerLocatie) ─────────────
    def test_voorraad_per_locatie(self):
        locs = [{'id': 1, 'is_agp': True}, {'id': 2}]
        afv = {'id': 7, 'hoeveelheid': 10}
        vpl = srv._voorraad_per_locatie
        assert vpl(afv, locs, [], [], []) == {'1': 10}
        verpl = [{'afvulling_id': 7, 'van_locatie_id': 1, 'naar_locatie_id': 2, 'aantal': 4, 'datum': '2026-01-02'}]
        uit = [{'afvulling_id': 7, 'aantal': 3, 'datum': '2026-01-03', 'bron_locatie_id': 2}]
        assert vpl(afv, locs, uit, verpl, []) == {'1': 6, '2': 1}
        # Een verplaatsing wordt gecapt op wat er op de bron staat.
        verpl2 = [{'afvulling_id': 7, 'van_locatie_id': 1, 'naar_locatie_id': 2, 'aantal': 50, 'datum': '2026-01-02'}]
        assert vpl(afv, locs, [], verpl2, []) == {'1': 0, '2': 10}
        # Afboeking zonder locatie die niet op de AGP past → schuift door.
        afb = [{'afvulling_id': 7, 'aantal': 8, 'datum': '2026-01-05'}]
        assert vpl(afv, locs, [], verpl, afb) == {'1': 0, '2': 2}
        # Met locatie: alleen van die locatie, geen doorschuif.
        afb2 = [{'afvulling_id': 7, 'aantal': 8, 'datum': '2026-01-05', 'bron_locatie_id': 2}]
        assert vpl(afv, locs, [], verpl, afb2) == {'1': 6, '2': 0}
        # Chronologisch: een uitlevering vóór de verplaatsing gaat eerst.
        uit_vroeg = [{'afvulling_id': 7, 'aantal': 8, 'datum': '2026-01-01'}]
        assert vpl(afv, locs, uit_vroeg, verpl, []) == {'1': 0, '2': 2}
        # Andere afvullingen tellen niet; geen locaties → synthetische AGP.
        assert vpl(afv, [], [{'afvulling_id': 8, 'aantal': 5}], [], []) == {'1': 10}

    def test_voorraad_per_locatie_bijboeking(self):
        # Inventarisatie-overschot = afboeking met negatief aantal: die flesjes
        # komen erbij (net als voorraadPerLocatie in calculations.ts), anders
        # zijn ze nooit uit te slaan of te verkopen.
        locs = [{'id': 1, 'is_agp': True}, {'id': 2}]
        afv = {'id': 7, 'hoeveelheid': 24}
        vpl = srv._voorraad_per_locatie
        assert vpl(afv, locs, [], [], [{'afvulling_id': 7, 'aantal': -2, 'datum': '2026-01-05'}]) == {'1': 26}
        # Mét locatie: op die locatie erbij.
        afb = [{'afvulling_id': 7, 'aantal': -3, 'datum': '2026-01-05', 'bron_locatie_id': 2}]
        assert vpl(afv, locs, [], [], afb) == {'1': 24, '2': 3}
        # Daarna is alles verplaatsbaar.
        verpl = [{'afvulling_id': 7, 'van_locatie_id': 1, 'naar_locatie_id': 2, 'aantal': 26, 'datum': '2026-01-06'}]
        assert vpl(afv, locs, [], verpl, [{'afvulling_id': 7, 'aantal': -2, 'datum': '2026-01-05'}]) == {'1': 0, '2': 26}
        # Een negatieve verplaatsing of uitlevering blijft genegeerd.
        verpl_neg = [{'afvulling_id': 7, 'van_locatie_id': 1, 'naar_locatie_id': 2, 'aantal': -5, 'datum': '2026-01-06'}]
        assert vpl(afv, locs, [{'afvulling_id': 7, 'aantal': -4, 'datum': '2026-01-06'}], verpl_neg, []) == {'1': 24}

    # ── _wc_request ───────────────────────────────────────────────────────
    def test_wc_request_bouwt_zonder_api_pad_hetzelfde_adres(self, monkeypatch):
        gezien = []

        class _Resp:
            status = 200
            def __enter__(self):
                return self
            def __exit__(self, *a):
                return False
            def read(self):
                return b'{}'

        def fake(req, timeout=None):
            gezien.append((req.full_url, req.get_method()))
            return _Resp()

        monkeypatch.setattr(srv.urllib.request, 'urlopen', fake)
        creds = {'url': 'https://winkel.example', 'key': 'ck', 'secret': 'cs'}
        srv._wc_request(creds, 'GET', 'products?per_page=1')
        srv._wc_request(creds, 'POST', 'products', b'{}', herkansing=False)
        srv._wc_request(creds, 'POST', 'brouwerij', b'{}', herkansing=False, api_pad=srv.WEBSITE_API_PATH)
        assert gezien == [
            ('https://winkel.example/wp-json/wc/v3/products?per_page=1', 'GET'),
            ('https://winkel.example/wp-json/wc/v3/products', 'POST'),
            ('https://winkel.example/wp-json/wc-craftery/v1/brouwerij', 'POST'),
        ]

    def test_foutcodes(self):
        assert srv._website_fout(401, b'{"code":"woocommerce_rest_authentication_error"}')['code'] == 'sleutel'
        assert srv._website_fout(403, b'{"code":"crfb_geen_toegang"}')['code'] == 'rechten'
        assert srv._website_fout(404, b'{"code":"rest_no_route"}')['code'] == 'plugin'
        assert srv._website_fout(413, b'')['code'] == 'te_groot'
        assert srv._website_fout(429, b'')['code'] == 'te_snel'
        assert srv._website_fout(400, b'')['code'] == 'ongeldig'
        f = srv._website_fout(504, b'{"oorzaak":"timeout"}')
        assert f['code'] == 'netwerk' and f['oorzaak'] == 'timeout'
        assert srv._website_fout(500, b'<html>')['code'] == 'http'
        a = srv._website_antwoord(json.dumps({
            'ok': True, 'versie': '1.1.0', 'ontvangen': '2026-09-22T19:06:18+00:00', 'vers': True,
            'max_leeftijd': 10800, 'regels': ['<i>gisting</i> · F2'] * 20, 'plaatshouders': ['hop_kg']}).encode())
        assert a['versie'] == '1.1.0' and a['max_leeftijd'] == 10800 and a['vers'] is True
        assert len(a['regels']) == 8 and a['regels'][0] == 'gisting · F2'
        assert srv._website_antwoord(b'[]') == {}

    # ── De loop ───────────────────────────────────────────────────────────
    @staticmethod
    def _seed(inst=None, creds=None, status=None):
        for k in ('website_telemetrie', 'woocommerce_creds', 'website_telemetrie_status'):
            TestWebsiteTelemetrie._wis(k)
        if inst is not None:
            srv._write_json('website_telemetrie', inst)
        if creds is not None:
            srv._write_json('woocommerce_creds', creds)
        if status is not None:
            srv._write_json('website_telemetrie_status', status)
        srv._website_laatste_poging = 0.0
        srv._website_laatste_verzending = 0.0

    @staticmethod
    def _wis(key):
        conn = srv._db()
        with conn:
            conn.execute('DELETE FROM kv WHERE key=?', (key,))
            conn.execute('DELETE FROM versies WHERE key=?', (key,))

    def _nep_winkel(self, monkeypatch, status=200, antwoord=None):
        verzonden = []

        def fake(creds, method, subpath, body=None, herkansing=True, api_pad=srv.WC_API_PATH):
            verzonden.append({'method': method, 'subpath': subpath, 'api_pad': api_pad,
                              'herkansing': herkansing, 'body': json.loads(body) if body else None})
            return status, json.dumps(antwoord if antwoord is not None else
                                      {'ok': True, 'versie': '1.1.0', 'max_leeftijd': 10800,
                                       'regels': ['sensoren online: 2/2']}).encode()

        monkeypatch.setattr(srv, '_wc_request', fake)
        monkeypatch.setattr(srv, '_website_bericht_nu',
                            lambda inst: {'bron': 'BrewAdmin t', 'waarden': {'hop_kg': 1}}
                            if any(inst['onderdelen'].values()) else {})
        return verzonden

    def test_loop_verstuurt_niets_als_hij_uit_staat(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        try:
            # Uit, maar met onderdelen en WooCommerce.
            self._seed(inst={'enabled': False, 'onderdelen': {'hop_kg': True}}, creds=self.CREDS)
            srv._website_tick(force=True)
            # Aan, maar geen enkel onderdeel.
            self._seed(inst={'enabled': True, 'onderdelen': {}}, creds=self.CREDS)
            srv._website_tick(force=True)
            # Nooit ingesteld.
            self._seed(creds=self.CREDS)
            srv._website_tick(force=True)
            assert verzonden == []
            assert srv._read_json('website_telemetrie_status') is None
        finally:
            self._seed()

    def test_loop_verstuurt_niets_zonder_woocommerce(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        inst = {'enabled': True, 'onderdelen': {'hop_kg': True}}
        try:
            self._seed(inst=inst)
            srv._website_tick(force=True)
            self._seed(inst=inst, creds=dict(self.CREDS, consumerSecret=''))
            srv._website_tick(force=True)
            self._seed(inst=inst, creds=dict(self.CREDS, storeUrl='http://winkel.example'))
            srv._website_tick(force=True)
            self._seed(inst=inst, creds=dict(self.CREDS, enabled=False))
            srv._website_tick(force=True)
            assert verzonden == []
        finally:
            self._seed()

    def test_loop_verstuurt_eenmaal_per_interval_en_ruimt_op(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        try:
            self._seed(inst={'enabled': True, 'interval_min': 60, 'onderdelen': {'hop_kg': True}},
                       creds=self.CREDS)
            srv._website_tick(now=1_000_000)
            assert len(verzonden) == 1
            v = verzonden[0]
            assert v['method'] == 'POST' and v['subpath'] == 'brouwerij'
            assert v['api_pad'] == '/wp-json/wc-craftery/v1' and v['herkansing'] is False
            assert v['body'] == {'bron': 'BrewAdmin t', 'waarden': {'hop_kg': 1}}
            st = srv._read_json('website_telemetrie_status')
            assert st['gelukt'] is True and st['op_site'] is True and st['fout'] is None
            assert st['antwoord']['regels'] == ['sensoren online: 2/2']
            # Binnen het interval: niets.
            srv._website_laatste_verzending = 0.0
            srv._website_tick(now=1_000_000 + 30 * 60)
            assert len(verzonden) == 1
            # Uitgezet terwijl er iets op de site staat → één leeg bericht.
            srv._write_json('website_telemetrie', {'enabled': False, 'onderdelen': {'hop_kg': True}})
            srv._website_tick(now=1_000_000 + 31 * 60)
            assert len(verzonden) == 2 and verzonden[1]['body'] == {}
            assert srv._read_json('website_telemetrie_status')['op_site'] is False
            # Daarna blijft hij stil.
            srv._website_laatste_verzending = 0.0
            srv._website_tick(force=True)
            assert len(verzonden) == 2
        finally:
            self._seed()

    def test_mislukte_poging_legt_de_reden_vast(self, app, monkeypatch):
        self._nep_winkel(monkeypatch, status=404, antwoord={'code': 'rest_no_route'})
        try:
            self._seed(inst={'enabled': True, 'onderdelen': {'hop_kg': True}}, creds=self.CREDS)
            uitkomst = srv._website_tick(force=True)
            assert uitkomst['ok'] is False and uitkomst['fout']['code'] == 'plugin'
            st = srv._read_json('website_telemetrie_status')
            assert st['gelukt'] is False and st['fout']['code'] == 'plugin' and 'laatst_gelukt' not in st
        finally:
            self._seed()

    # ── Endpoints ─────────────────────────────────────────────────────────
    def test_endpoints_voorbeeld_en_versturen(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        try:
            self._seed(creds=self.CREDS)
            status, body, _ = req(app, 'POST', '/api/website/voorbeeld', body={})
            assert status == 200 and body['bericht'] == {} and body['max_bytes'] == 8192
            status, body, _ = req(app, 'POST', '/api/website/voorbeeld',
                                  body={'instellingen': {'onderdelen': {'hop_kg': True}}})
            assert status == 200 and body['bericht']['waarden'] == {'hop_kg': 1}
            # Versturen terwijl hij uit staat → 409, niets verstuurd.
            status, body, _ = req(app, 'POST', '/api/website/verstuur', body={})
            assert status == 409 and verzonden == []
            status, body, _ = req(app, 'POST', '/api/website/verstuur',
                                  body={'instellingen': {'enabled': True, 'onderdelen': {'hop_kg': True}}})
            assert status == 200 and body['ok'] is True and len(verzonden) == 1
            # Nog eens binnen tien seconden → de app houdt hem zelf tegen.
            status, body, _ = req(app, 'POST', '/api/website/verstuur',
                                  body={'instellingen': {'enabled': True, 'onderdelen': {'hop_kg': True}}})
            assert body['ok'] is False and body['fout']['code'] == 'te_snel' and len(verzonden) == 1
            assert req(app, 'POST', '/api/website/voorbeeld', body=b'[1]')[0] == 400
        finally:
            self._seed()

    def test_endpoint_test_leest_alleen(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch, antwoord={'versie': '1.1.0', 'ontvangen': None,
                                                            'vers': False, 'max_leeftijd': 10800})
        try:
            self._seed(creds=self.CREDS)
            status, body, _ = req(app, 'POST', '/api/website/test', body={})
            assert status == 200 and body['ok'] is True and body['antwoord']['versie'] == '1.1.0'
            assert [v['method'] for v in verzonden] == ['GET']
            assert srv._read_json('website_telemetrie_status') is None
            self._seed()
            status, body, _ = req(app, 'POST', '/api/website/test', body={})
            assert body['ok'] is False and body['fout']['code'] == 'geen_wc'
        finally:
            self._seed()

    def test_alleen_beheer(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        admin = {'X-Remote-User-Name': 'admin'}
        assert req(app, 'POST', '/api/data/gebruikers_rollen',
                   body={'gebruikers': {'admin': 'beheer', 'piet': 'productie'}}, headers=admin)[0] == 200
        try:
            self._seed(creds=self.CREDS)
            piet = {'X-Remote-User-Name': 'piet'}
            for pad in ('/api/website/voorbeeld', '/api/website/test', '/api/website/verstuur'):
                assert req(app, 'POST', pad, body={}, headers=piet)[0] == 403
            for key in ('website_telemetrie', 'website_telemetrie_status'):
                assert req(app, 'POST', f'/api/data/{key}', body={}, headers=piet)[0] == 403
                assert req(app, 'POST', f'/api/data/{key}', body=[], headers=admin)[0] == 422
            assert verzonden == []
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={}, headers=admin)[0] == 200
            self._seed()

    def test_bron_uit_config_yaml(self):
        versie = re.search(r'^version:\s*"([^"]+)"', (Path(srv.__file__).parent / 'config.yaml').read_text(), re.M)
        assert srv._app_versie() == versie.group(1)


class TestBrouwlog:
    """Brouwlog: per aangevinkte batch een release note naar de plugin
    Craftery Brouwerij 1.2.0 (`wc-craftery/v1/brouwlog`). Het bericht is een
    pure functie; de tick verstuurt alleen bij een verandering (of eens per
    dag), en ruimt de site op als hij uitgaat. Het contract per batch deelt
    deze suite met vitest (src/utils/__tests__/brouwlogContract.json)."""

    CONTRACT = json.loads((Path(srv.__file__).parent / 'src' / 'utils' / '__tests__'
                           / 'brouwlogContract.json').read_text(encoding='utf-8'))
    NU = datetime.datetime(2026, 11, 3, 15, 0, tzinfo=datetime.timezone.utc).timestamp()
    CREDS = {'storeUrl': 'https://winkel.example', 'consumerKey': 'ck', 'consumerSecret': 'cs',
             'enabled': True}
    VELDEN = {'nummer', 'bier', 'status', 'brouwdatum', 'afvuldatum', 'liters', 'flessen', 'abv',
              'og', 'fg', 'tank', 'notitie', 'product_id', 'sku', 'link'}

    @staticmethod
    def _b(nummer, **extra):
        b = {'id': nummer, 'batch_nummer': str(nummer), 'naam': f'Bier {nummer}', 'status': 'Vergisten',
             'brouwlog_publiek': True}
        b.update(extra)
        return b

    def _bericht(self, batches, **data):
        return srv._brouwlog_bericht({'batches': batches, **data}, bron='BrewAdmin 1.13.29', now=self.NU)

    def _een(self, **velden):
        """De ene batch uit het bericht (of None als hij niet meegaat)."""
        batches = self._bericht([self._b(1, **velden)])['batches']
        return batches[0] if batches else None

    # ── Het contract: hetzelfde als de regel bij de batch in de app ─────────
    def test_contract_zelfde_als_de_app(self):
        data = self.CONTRACT['data']
        now = datetime.datetime(self.CONTRACT['jaar'], 6, 1, tzinfo=datetime.timezone.utc).timestamp()
        ctx = srv._brouwlog_ctx(data, now)
        assert {str(b['id']) for b in data['batches']} == set(self.CONTRACT['verwacht'])
        for b in data['batches']:
            verwacht = self.CONTRACT['verwacht'][str(b['id'])]
            regel, reden = srv._brouwlog_batch(b, ctx)
            if 'reden' in verwacht:
                assert (regel, reden) == (None, verwacht['reden']), b['id']
            else:
                assert reden is None and regel == verwacht, b['id']

    def test_contract_als_bericht(self):
        data = self.CONTRACT['data']
        now = datetime.datetime(self.CONTRACT['jaar'], 6, 1, tzinfo=datetime.timezone.utc).timestamp()
        bericht, overgeslagen = srv._brouwlog_samenstellen(data, 'BrewAdmin t', now)
        # Alleen aangevinkt (5 en 13 niet), Gepland en de onbruikbare nooit;
        # hoogste nummer eerst.
        assert [b['nummer'] for b in bericht['batches']] == [143, 142, 141, 140, 139, 138, 132, 131, 130, 129,
                                                             128, 126, 125, 124]
        assert {(o['batch_id'], o['reden']) for o in overgeslagen} == {
            (3, 'gepland'), (4, 'nummer'), (10, 'status'), (11, 'bier')}
        assert bericht['alles'] is True and set(bericht) == {'bron', 'alles', 'batches'}

    # ── Instellingen ──────────────────────────────────────────────────────
    def test_instellingen_standaard_uit(self):
        assert srv._brouwlog_instellingen(None) == {'enabled': False}
        assert srv._brouwlog_instellingen({'enabled': 'ja'}) == {'enabled': False}
        assert srv._brouwlog_instellingen({'enabled': 1}) == {'enabled': False}
        assert srv._brouwlog_instellingen({'enabled': True}) == {'enabled': True}

    # ── Wat er mee gaat ───────────────────────────────────────────────────
    def test_niets_aangevinkt_is_een_lege_lijst(self):
        b = self._bericht([self._b(1, brouwlog_publiek=False), self._b(2, brouwlog_publiek='true'),
                           self._b(3, brouwlog_publiek=1), {k: v for k, v in self._b(4).items()
                                                          if k != 'brouwlog_publiek'}])
        assert b == {'bron': 'BrewAdmin 1.13.29', 'alles': True, 'batches': []}
        assert self._bericht([]) == b
        assert srv._brouwlog_bericht({}, bron='x', now=self.NU) == {'bron': 'x', 'alles': True, 'batches': []}

    def test_alleen_aangevinkt_en_gepland_nooit(self):
        b = self._bericht([self._b(1), self._b(2, status='Gepland'), self._b(3, brouwlog_publiek=False)])
        assert [x['nummer'] for x in b['batches']] == [1]

    def test_zonder_bruikbaar_nummer_niet_mee(self):
        for nr in ('', None, 'B-12', '12a', '0', '1000000', '1.5', True, 12.5):
            assert self._een(batch_nummer=nr) is None, nr
        for nr, verwacht in (('#126', 126), (' 126 ', 126), (126, 126), (126.0, 126), ('0126', 126)):
            assert self._een(batch_nummer=nr)['nummer'] == verwacht

    def test_statusvertaling(self):
        for fase, site in (('Brouwen', 'gebrouwen'), ('Vergisten', 'vergisten'),
                           ('Conditioneren', 'conditioneren'), ('Afgevuld', 'afgevuld'),
                           ('Gesloten', 'afgevuld'), ('Verpakt', 'afgevuld'),
                           ('Vergisting', 'vergisten'), ('Lagering', 'conditioneren')):
            assert self._een(status=fase)['status'] == site
        for fase in ('Gepland', '', None, 'Iets anders'):
            assert self._een(status=fase) is None

    def test_verwachte_waarden_nooit(self):
        # Ook niet als de gemeten waarde ontbreekt.
        uit = self._een(verwacht_og=1.06, verwacht_fg=1.01, verwacht_abv=6.6)
        assert set(uit) == {'nummer', 'bier', 'status', 'link'} and uit['link'] is False
        # Een ABV uit het recept telt ook vastgezet niet als meting.
        assert 'abv' not in self._een(ABV=6.6, abv_bron='recept', abv_definitief=True)
        assert self._een(ABV=6.6, abv_bron='lab', abv_definitief=True)['abv'] == 6.6
        assert self._een(ABV=6.6)['abv'] == 6.6
        assert 'abv' not in self._een(ABV=0)

    def test_liters_pas_na_de_brouwdag(self):
        # Bij het plannen staat liter_vergist al op de batchgrootte van het recept.
        assert 'liters' not in self._een(status='Brouwen', liter_vergist=500)
        assert self._een(status='Brouwen', liter_vergist=480, gist_volume_l=480)['liters'] == 480
        assert self._een(status='Vergisten', liter_vergist=480)['liters'] == 480

    def test_fusten_tellen_nooit_mee_in_de_flessen(self):
        vp = [{'id': 1, 'type': 'fles'}, {'id': 2, 'type': 'fust'}, {'id': 3, 'type': 'blik'},
              {'id': 4, 'type': 'krat'}]

        def flessen(*afv):
            uit = self._bericht([self._b(1, status='Afgevuld')], verpakkingen=vp,
                                afvullingen=[dict(a, batch_id=1) for a in afv])['batches'][0]
            return uit.get('flessen')

        assert flessen({'verpakking_id': 2, 'aantal': 4}) is None
        assert flessen({'verpakking_id': 2, 'aantal': 4}, {'verpakking_id': 1, 'aantal': 120}) == 120
        assert flessen({'verpakking_id': 3, 'aantal': 24}, {'verpakking_id': 1, 'hoeveelheid': 50, 'aantal': 9}) == 50
        assert flessen({'verpakking_type': 'fles', 'aantal': 10}) == 10
        # Niet zuiver te scheiden (een eigen soort of alleen een naam): niets.
        assert flessen({'verpakking_id': 4, 'aantal': 5}, {'verpakking_id': 1, 'aantal': 120}) is None
        assert flessen({'verpakking_type': 'Fust 20L', 'aantal': 2}, {'verpakking_id': 1, 'aantal': 120}) is None
        # Een lege afvulling telt niet als twijfel.
        assert flessen({'verpakking_id': 4, 'aantal': 0}, {'verpakking_id': 1, 'aantal': 120}) == 120
        tekst = json.dumps(self._bericht([self._b(1, status='Afgevuld')], verpakkingen=vp,
                                         afvullingen=[{'batch_id': 1, 'verpakking_id': 2, 'aantal': 4}]))
        assert 'fust' not in tekst.lower()

    def test_interne_gegevens_nooit(self):
        b = self._b(1, notities='GEHEIM-1', allergeen_notities='GEHEIM-2', kostprijs=12.3,
                    electra_kosten=9, recept_id='r1', brewfather_id='GEHEIM-3', product_id=5)
        data = {
            'batch_notities': [{'batch_id': 1, 'tekst': 'GEHEIM-4'}],
            'klanten': [{'naam': 'GEHEIM-5'}], 'bestellingen': [{'totaal': 'GEHEIM-6'}],
            'recepten': [{'id': 'r1', 'naam': 'Receptnaam', 'ingredienten': 'GEHEIM-7'}],
            'producten': [{'id': 5, 'naam': 'Tripel A', 'prijs': 'GEHEIM-8'}],
            'product_artikelen': [{'product_id': 5, 'verkoopprijs': 'GEHEIM-9', 'wc': {'wc_id': 77}}],
        }
        bericht = self._bericht([b], **data)
        tekst = json.dumps(bericht)
        assert 'GEHEIM' not in tekst
        assert bericht['batches'] == [{'nummer': 1, 'bier': 'Tripel A', 'status': 'vergisten',
                                       'product_id': 77}]

    def test_nooit_andere_velden(self):
        data = self.CONTRACT['data']
        batches = [dict(b, brouwlog_publiek=True, extra='x', fusten=3) for b in data['batches']]
        bericht = srv._brouwlog_bericht(dict(data, batches=batches), bron='b', now=self.NU)
        assert set(bericht) == {'bron', 'alles', 'batches'}
        for b in bericht['batches']:
            assert set(b) <= self.VELDEN
            assert {'nummer', 'bier', 'status'} <= set(b)

    def test_naam_zonder_batchnummer(self):
        for naam in ('Tripel A #1', '#1 Tripel A', '#1 · Tripel A', 'Tripel A (#1)', 'Tripel A - #001'):
            assert self._een(naam=naam)['bier'] == 'Tripel A', naam
        # Een ander nummer blijft staan.
        assert self._een(naam='Tripel #12')['bier'] == 'Tripel #12'
        # De productnaam gaat voor de receptnaam, die voor de eigen naam.
        data = {'producten': [{'id': 9, 'naam': 'Product'}],
                'recepten': [{'id': 'r', 'naam': 'Recept'}, {'id': 'r__v1', 'naam': 'Versie', 'is_huidige': False}]}
        assert self._bericht([self._b(1, product_id=9, recept_id='r__v1')], **data)['batches'][0]['bier'] == 'Product'
        assert self._bericht([self._b(1, recept_id='r__v1')], **data)['batches'][0]['bier'] == 'Recept'

    def test_koppeling_met_het_product_in_de_webshop(self):
        vp = [{'id': 1, 'type': 'fles'}, {'id': 2, 'type': 'fust'}]

        def link(*artikelen, keuze=None, afvullingen=()):
            data = {'producten': [{'id': 5, 'naam': 'Bokchain'}, {'id': 6, 'naam': 'Anders'}],
                    'product_artikelen': [dict({'product_id': 5}, **a) for a in artikelen],
                    'verpakkingen': vp, 'afvullingen': [dict(a, batch_id=1) for a in afvullingen]}
            b = self._b(1, product_id=5, **({'brouwlog_artikel': keuze} if keuze is not None else {}))
            uit = self._bericht([b], **data)['batches'][0]
            return {k: uit[k] for k in ('bier', 'product_id', 'sku', 'link') if k in uit}

        # Een gekoppeld WooCommerce-product en/of een SKU.
        assert link({'id': 1, 'wc': {'wc_id': 77}}) == {'bier': 'Bokchain', 'product_id': 77}
        assert link({'id': 1, 'artikelnummer': 'BCFL033'}) == {'bier': 'Bokchain', 'sku': 'BCFL033'}
        assert link({'id': 1, 'artikelnummer': 'BCFL033', 'wc': {'wc_id': 77}}) == \
            {'bier': 'Bokchain', 'product_id': 77, 'sku': 'BCFL033'}
        # Niet in de webshop (geen product, concept, SKU zonder voorraadpush): geen link.
        assert link() == {'bier': 'Bokchain', 'link': False}
        assert link({'id': 1, 'wc': {'wc_id': 77, 'status': 'draft'}}) == {'bier': 'Bokchain', 'link': False}
        assert link({'id': 1, 'artikelnummer': 'EE-1', 'wc_push': False}) == {'bier': 'Bokchain', 'link': False}
        assert link({'id': 1, 'wc': {'wc_id': '77'}}) == {'bier': 'Bokchain', 'link': False}
        # De beste gok: de verpakking waarin het meeste is afgevuld, anders een fles.
        fust = {'id': 1, 'verpakking_id': 2, 'wc': {'wc_id': 70}}
        fles = {'id': 2, 'verpakking_id': 1, 'wc': {'wc_id': 71}}
        assert link(fust, fles)['product_id'] == 71
        assert link(fust, fles, afvullingen=[{'verpakking_id': 2, 'aantal': 3},
                                             {'verpakking_id': 1, 'aantal': 2}])['product_id'] == 70
        # Zelf gekozen: het artikel, en de batch heet als zijn product.
        anders = {'id': 3, 'product_id': 6, 'artikelnummer': 'AN-1'}
        assert link(fles, anders, keuze=3) == {'bier': 'Anders', 'sku': 'AN-1'}
        assert link(fles, keuze=3.0)['product_id'] == 71  # bestaat niet → automatisch
        assert link(fles, keuze='geen') == {'bier': 'Bokchain', 'link': False}
        assert link(fles, keuze=True)['product_id'] == 71
        assert self._een(brouwlog_artikel='geen', naam='Eigen')['bier'] == 'Eigen'
        # Nergens aan gekoppeld: de naam van de batch en geen link (niet op naam zoeken).
        assert self._een(naam='Zonder product') == {'nummer': 1, 'bier': 'Zonder product',
                                                     'status': 'vergisten', 'link': False}

    def test_gerebrand_heet_zoals_hij_verkocht_wordt(self):
        # #124 op craftery.nl: gebrouwen als Rollbok, helemaal gerebrand naar
        # Bokchain. De brouwlog moet Bokchain tonen en naar Bokchain linken.
        data = {
            'producten': [{'id': 4, 'naam': 'Rollbok'}, {'id': 5, 'naam': 'Bokchain'}],
            'product_artikelen': [{'product_id': 4, 'wc': {'wc_id': 70}},
                                  {'product_id': 5, 'wc': {'wc_id': 80}}],
            'afvullingen': [{'batch_id': 1, 'product_id': 5, 'aantal': 51, 'inhoud_per_eenheid': 0.33,
                             'rebrand_van_product_id': 4}],
        }

        def een(**velden):
            return self._bericht([self._b(1, status='Afgevuld', product_id=4, **velden)], **data)['batches'][0]

        uit = een(product_ids=[5])
        assert uit['bier'] == 'Bokchain' and uit['product_id'] == 80
        assert 'Rollbok' not in json.dumps(uit)
        # Vóór het afvullen heet hij nog zoals hij gebrouwen is.
        voor = self._bericht([self._b(1, status='Vergisten', product_id=4)],
                             **dict(data, afvullingen=[]))['batches'][0]
        assert voor['bier'] == 'Rollbok' and voor['product_id'] == 70
        # Een afvulling zonder eigen product hoort bij het product van de batch.
        data['afvullingen'] = [{'batch_id': 1, 'aantal': 10}]
        assert een()['bier'] == 'Rollbok'

    def test_deels_gerebrand_de_meeste_liters_wint(self):
        data = {'producten': [{'id': 4, 'naam': 'Rollbok'}, {'id': 5, 'naam': 'Bokchain'}]}

        def bier(*afv):
            return self._bericht([self._b(1, status='Afgevuld', product_id=4)],
                                 afvullingen=[dict(a, batch_id=1) for a in afv], **data)['batches'][0]['bier']

        assert bier({'product_id': 5, 'aantal': 30, 'inhoud_per_eenheid': 0.33},
                    {'aantal': 1, 'inhoud_per_eenheid': 20}) == 'Rollbok'
        assert bier({'product_id': 5, 'aantal': 70, 'inhoud_per_eenheid': 0.33},
                    {'aantal': 1, 'inhoud_per_eenheid': 20}) == 'Bokchain'
        # Zonder inhoud tellen de stuks; bij gelijkstand het eerst afgevulde.
        assert bier({'product_id': 5, 'aantal': 3}, {'aantal': 2}) == 'Bokchain'
        assert bier({'aantal': 2}, {'product_id': 5, 'aantal': 2}) == 'Rollbok'
        # Een product dat niet (meer) bestaat: de naam van de batch.
        assert bier({'product_id': 99, 'aantal': 5}) == 'Rollbok'

    def test_tank_alleen_als_het_bier_erin_ligt_of_lag(self):
        data = {'tanks': [{'id': 't1', 'naam': 'FV1'}, {'id': 't2', 'naam': 'BBT twee lang'}]}

        def tank(**velden):
            return self._bericht([self._b(1, **velden)], **data)['batches'][0].get('tank')

        assert tank(status='Vergisten', tank='t1') == 'FV1'
        assert tank(status='Brouwen', tank='t1') is None
        assert tank(status='Afgevuld', tank='', tank_historie=[{'tank': 't1'}, {'tank': 't2'}]) == 'BBT twee lan'
        assert tank(status='Afgevuld') is None

    def test_afvuldatum_eerste_afvulling_of_sessie(self):
        data = {'afvullingen': [{'batch_id': 1, 'datum': '2026-10-12', 'aantal': 1},
                                {'batch_id': 1, 'datum': '2026-10-10', 'aantal': 1},
                                {'batch_id': 2, 'datum': '2026-01-01', 'aantal': 1}],
                'afvul_sessies': [{'batch_id': 1, 'start': '2026-10-09T08:00:00', 'status': 'afgebroken'},
                                  {'batch_id': 1, 'start': '2026-10-11T08:00:00', 'status': 'afgesloten'}]}
        uit = self._bericht([self._b(1, status='Afgevuld')], **data)['batches'][0]
        assert uit['afvuldatum'] == '2026-10-10'
        assert 'afvuldatum' not in self._een(status='Conditioneren')

    def test_grenzen_van_het_contract(self):
        assert self._een(liter_vergist=0.04).get('liters') is None
        assert self._een(liter_vergist=0.06)['liters'] == 0.1
        assert self._een(liter_vergist=10000.04)['liters'] == 10000
        assert self._een(liter_vergist=10000.06).get('liters') is None
        assert self._een(liter_vergist='120,5').get('liters') is None
        assert self._een(liter_vergist=118.45)['liters'] == 118.5
        assert self._een(ABV=20.004)['abv'] == 20
        assert self._een(ABV=20.006).get('abv') is None
        assert self._een(ABV=6.455)['abv'] == 6.46
        assert self._een(OG=0.9795)['og'] == 0.98
        assert self._een(OG=1.2004)['og'] == 1.2
        assert self._een(OG=1.2006).get('og') is None
        assert self._een(OG=18).get('og') is None  # °Plato is geen soortelijk gewicht
        assert self._een(FG='1.0105')['fg'] == 1.011
        assert self._een(FG=float('nan')).get('fg') is None
        assert self._een(tank='t', status='Vergisten').get('tank') == 't'
        assert self._bericht([self._b(1, status='Vergisten', tank='x')],
                             tanks=[{'id': 'x', 'naam': 'Dertien tekens'}])['batches'][0]['tank'] == 'Dertien teke'
        assert self._een(naam='x' * 61)['bier'] == 'x' * 60
        assert self._een(naam='<b>Tripel</b>  A\t%41')['bier'] == 'Tripel A'
        assert self._een(naam='<script></script>') is None
        assert self._een(batch_nummer='999999')['nummer'] == 999999
        assert srv._brouwlog_bericht({}, bron='y' * 50, now=self.NU)['bron'] == 'y' * 40
        # Datums: JJJJ-MM-DD, niet vóór 2018 en niet na volgend jaar.
        assert self._een(datum='2026-10-24T09:00')['brouwdatum'] == '2026-10-24'
        assert self._een(datum='2017-12-31').get('brouwdatum') is None
        assert self._een(datum='2027-12-31')['brouwdatum'] == '2027-12-31'
        assert self._een(datum='2028-01-01').get('brouwdatum') is None
        assert self._een(datum='2026-02-30').get('brouwdatum') is None
        assert self._een(datum='24-10-2026').get('brouwdatum') is None

    def test_notitie_platte_tekst_hooguit_600(self):
        assert self._een(brouwlog_notitie='a\r\nb\n\n\n\nc  ')['notitie'] == 'a\nb\n\nc'
        assert self._een(brouwlog_notitie='<b>Vet</b> en 50%20 %%4141klaar')['notitie'] == 'Vet en 50 klaar'
        assert self._een(brouwlog_notitie='x' * 601)['notitie'] == 'x' * 600
        assert self._een(brouwlog_notitie='\U0001F37A' * 601)['notitie'] == '\U0001F37A' * 600
        assert 'notitie' not in self._een(brouwlog_notitie='  \n ')
        assert 'notitie' not in self._een(brouwlog_notitie=['geen tekst'])

    def test_max_50_de_hoogste_nummers(self):
        batches = [self._b(n) for n in range(1, 61)]
        bericht, overgeslagen = srv._brouwlog_samenstellen({'batches': batches}, 'b', self.NU)
        assert [b['nummer'] for b in bericht['batches']] == list(range(60, 10, -1))
        assert sorted(o['batch_id'] for o in overgeslagen if o['reden'] == 'te_veel') == list(range(1, 11))

    def test_hetzelfde_nummer_maar_een_keer(self):
        a, b = self._b(5, naam='Eerste'), dict(self._b(5, naam='Tweede'), id=99)
        bericht, overgeslagen = srv._brouwlog_samenstellen({'batches': [a, b]}, 'b', self.NU)
        assert [x['bier'] for x in bericht['batches']] == ['Eerste']
        assert overgeslagen == [{'batch_id': 99, 'nummer': '5', 'reden': 'dubbel'}]

    def test_hooguit_64_kb(self):
        batches = [self._b(n, brouwlog_notitie='\U0001F37A' * 600) for n in range(1, 51)]
        bericht, overgeslagen = srv._brouwlog_samenstellen({'batches': batches}, 'b', self.NU)
        assert len(srv._website_json(bericht)) <= srv.BROUWLOG_MAX_BYTES
        nummers = [b['nummer'] for b in bericht['batches']]
        assert nummers[0] == 50 and len(nummers) < 50
        assert sorted(o['batch_id'] for o in overgeslagen) == list(range(1, 51 - len(nummers)))
        assert {o['reden'] for o in overgeslagen} == {'te_groot'}

    # ── Alleen versturen als er iets veranderd is ─────────────────────────
    def test_hash_en_eens_per_dag(self):
        bericht = self._bericht([self._b(1, brouwlog_notitie='Eerste versie')])
        iso = datetime.datetime.fromtimestamp(self.NU, datetime.timezone.utc).isoformat(timespec='seconds')
        status = {'hash': srv._brouwlog_hash(bericht), 'laatst_gelukt': iso}
        assert srv._brouwlog_moet_versturen(bericht, status, self.NU + 60) is False
        # Een nieuwe versie van de app (bron) is geen reden.
        assert srv._brouwlog_moet_versturen(dict(bericht, bron='BrewAdmin 9.9.9'), status, self.NU + 60) is False
        anders = self._bericht([self._b(1, brouwlog_notitie='Tweede versie')])
        assert srv._brouwlog_moet_versturen(anders, status, self.NU + 60) is True
        assert srv._brouwlog_moet_versturen(bericht, status, self.NU + 24 * 3600) is True
        assert srv._brouwlog_moet_versturen(bericht, {}, self.NU) is True
        assert srv._brouwlog_moet_versturen(bericht, dict(status, laatst_gelukt=None), self.NU) is True

    def test_antwoord_begrensd(self):
        a = srv._brouwlog_antwoord(json.dumps({
            'ok': True, 'versie': '1.2.0', 'ontvangen': '2026-11-03T15:18:12+00:00', 'aantal': 5, 'max': 50,
            'pagina': 'https://www.craftery.nl/brouwlog/',
            'overgeslagen': [{'index': 4, 'nummer': '127', 'reden': 'bier'}] * 80,
            'weggevallen': [1, 'x', True, 2.0],
            'batches': [{'nummer': 126, 'bier': '<b>Tripel</b> A', 'status': 'vergisten', 'notitie': 'lang'},
                        {'nummer': 'x'}],
        }).encode())
        assert a['versie'] == '1.2.0' and a['aantal'] == 5 and a['max'] == 50
        assert a['pagina'] == 'https://www.craftery.nl/brouwlog/'
        assert len(a['overgeslagen']) == 50 and a['overgeslagen'][0] == {'index': 4, 'nummer': '127', 'reden': 'bier'}
        assert a['weggevallen'] == [1, 2]
        assert a['batches'] == [{'nummer': 126, 'bier': 'Tripel A', 'status': 'vergisten'}]
        for pagina in ('javascript:alert(1)', 'https://x/<script>', None, 5):
            assert srv._brouwlog_antwoord(json.dumps({'pagina': pagina}).encode())['pagina'] is None
        assert srv._brouwlog_antwoord(b'[]') == {} and srv._brouwlog_antwoord(b'<html>') == {}

    # ── De loop ───────────────────────────────────────────────────────────
    @staticmethod
    def _wis(key):
        conn = srv._db()
        with conn:
            conn.execute('DELETE FROM kv WHERE key=?', (key,))
            conn.execute('DELETE FROM versies WHERE key=?', (key,))

    @classmethod
    def _seed(cls, inst=None, creds=None, status=None):
        for k in ('website_brouwlog', 'woocommerce_creds', 'website_brouwlog_status'):
            cls._wis(k)
        if inst is not None:
            srv._write_json('website_brouwlog', inst)
        if creds is not None:
            srv._write_json('woocommerce_creds', creds)
        if status is not None:
            srv._write_json('website_brouwlog_status', status)
        srv._brouwlog_laatste_ronde = 0.0
        srv._brouwlog_laatste_verzending = 0.0

    def _nep_winkel(self, monkeypatch, status=200, antwoord=None, batches=None):
        """Een nep-webshop en een vast bericht (`batches` is een lijst die de
        test kan wijzigen). Nooit de echte webshop."""
        verzonden = []
        lijst = batches if batches is not None else [{'nummer': 126, 'bier': 'Tripel A', 'status': 'vergisten'}]

        def fake(creds, method, subpath, body=None, herkansing=True, api_pad=srv.WC_API_PATH):
            verzonden.append({'method': method, 'subpath': subpath, 'api_pad': api_pad,
                              'herkansing': herkansing, 'body': json.loads(body) if body else None})
            if antwoord is not None:
                return status, json.dumps(antwoord).encode()
            mee = json.loads(body)['batches'] if body else []
            return status, json.dumps({'ok': True, 'overgeslagen': [], 'weggevallen': [], 'versie': '1.2.0',
                                       'ontvangen': '2026-11-03T15:18:12+00:00', 'aantal': len(mee),
                                       'max': 50, 'pagina': 'https://winkel.example/brouwlog/',
                                       'batches': mee}).encode()

        monkeypatch.setattr(srv, '_wc_request', fake)
        monkeypatch.setattr(srv, '_brouwlog_bericht_nu',
                            lambda: {'bron': 'BrewAdmin t', 'alles': True, 'batches': [dict(b) for b in lijst]})
        return verzonden

    def _volgende(self):
        # Het lokale slot van 10 seconden; in een test zitten er geen 10 s tussen.
        srv._brouwlog_laatste_verzending = 0.0

    def test_loop_stil_als_hij_uit_staat_of_zonder_woocommerce(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        try:
            for inst, creds in (({'enabled': False}, self.CREDS), (None, self.CREDS),
                                ({'enabled': 'ja'}, self.CREDS), ({'enabled': True}, None),
                                ({'enabled': True}, dict(self.CREDS, consumerSecret='')),
                                ({'enabled': True}, dict(self.CREDS, storeUrl='http://winkel.example')),
                                ({'enabled': True}, dict(self.CREDS, enabled=False))):
                self._seed(inst=inst, creds=creds)
                assert srv._brouwlog_tick(force=True) is None
            assert verzonden == []
            assert srv._read_json('website_brouwlog_status') is None
        finally:
            self._seed()

    def test_loop_alleen_bij_een_verandering(self, app, monkeypatch):
        lijst = [{'nummer': 126, 'bier': 'Tripel A', 'status': 'vergisten'}]
        verzonden = self._nep_winkel(monkeypatch, batches=lijst)
        try:
            self._seed(inst={'enabled': True}, creds=self.CREDS)
            uitkomst = srv._brouwlog_tick(now=self.NU)
            assert uitkomst['ok'] is True and len(verzonden) == 1
            v = verzonden[0]
            assert v['method'] == 'POST' and v['subpath'] == 'brouwlog'
            assert v['api_pad'] == '/wp-json/wc-craftery/v1' and v['herkansing'] is False
            assert v['body']['alles'] is True and v['body']['batches'] == lijst
            st = srv._read_json('website_brouwlog_status')
            assert st['gelukt'] is True and st['op_site'] is True and st['fout'] is None
            assert st['hash'] == srv._brouwlog_hash(v['body']) and st['antwoord']['aantal'] == 1
            # Binnen het kwartier: de tick bouwt niet eens een bericht.
            self._volgende()
            assert srv._brouwlog_tick(now=self.NU + 5 * 60) is None and len(verzonden) == 1
            # Een kwartier later, niets veranderd: niets.
            self._volgende()
            assert srv._brouwlog_tick(now=self.NU + 16 * 60) is None and len(verzonden) == 1
            # Notitie veranderd: wel.
            lijst[0]['notitie'] = 'Gist rustig op 19 graden.'
            self._volgende()
            assert srv._brouwlog_tick(force=True)['ok'] is True and len(verzonden) == 2
            # Een dag na het laatst gelukte bericht: voor de zekerheid nog eens.
            self._volgende()
            assert srv._brouwlog_tick(force=True) is None and len(verzonden) == 2
            self._volgende()
            assert srv._brouwlog_tick(now=time.time() + 24 * 3600 + 60)['ok'] is True
            assert len(verzonden) == 3
        finally:
            self._seed()

    def test_aan_zonder_batches_een_keer_leeg(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch, batches=[])
        try:
            self._seed(inst={'enabled': True}, creds=self.CREDS)
            srv._brouwlog_tick(force=True)
            self._volgende()
            srv._brouwlog_tick(force=True)
            self._volgende()
            srv._brouwlog_tick(force=True)
            assert [v['body'] for v in verzonden] == [{'bron': 'BrewAdmin t', 'alles': True, 'batches': []}]
            assert srv._read_json('website_brouwlog_status')['op_site'] is False
        finally:
            self._seed()

    def test_uitzetten_stuurt_precies_een_leeg_bericht(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        try:
            self._seed(inst={'enabled': True}, creds=self.CREDS)
            srv._brouwlog_tick(force=True)
            assert len(verzonden) == 1 and srv._read_json('website_brouwlog_status')['op_site'] is True
            # Uitgezet: meteen (niet pas na een kwartier) één lege lijst.
            srv._write_json('website_brouwlog', {'enabled': False})
            self._volgende()
            assert srv._brouwlog_tick(now=srv._brouwlog_laatste_ronde + 60)['ok'] is True
            assert len(verzonden) == 2
            assert verzonden[1]['body']['alles'] is True and verzonden[1]['body']['batches'] == []
            assert srv._read_json('website_brouwlog_status')['op_site'] is False
            # Daarna blijft hij stil.
            for _ in range(3):
                self._volgende()
                assert srv._brouwlog_tick(force=True) is None
            assert len(verzonden) == 2
        finally:
            self._seed()

    def test_uitzetten_zonder_iets_op_de_site_stuurt_niets(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        try:
            self._seed(inst={'enabled': False}, creds=self.CREDS, status={'op_site': False, 'gelukt': True})
            assert srv._brouwlog_tick(force=True) is None and verzonden == []
        finally:
            self._seed()

    def test_te_snel_slaat_de_ronde_over(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch, status=429, antwoord={'code': 'crfb_te_snel'})
        try:
            self._seed(inst={'enabled': True}, creds=self.CREDS)
            uitkomst = srv._brouwlog_tick(force=True)
            assert uitkomst['ok'] is False and uitkomst['fout']['code'] == 'te_snel'
            assert len(verzonden) == 1  # geen herkansing
            st = srv._read_json('website_brouwlog_status')
            assert st['gelukt'] is False and 'hash' not in st and 'laatst_gelukt' not in st
            # De volgende ronde probeert het gewoon weer.
            self._volgende()
            srv._brouwlog_tick(force=True)
            assert len(verzonden) == 2
        finally:
            self._seed()

    def test_mislukt_legt_de_reden_vast(self, app, monkeypatch):
        self._nep_winkel(monkeypatch, status=404, antwoord={'code': 'rest_no_route'})
        try:
            self._seed(inst={'enabled': True}, creds=self.CREDS)
            uitkomst = srv._brouwlog_tick(force=True)
            assert uitkomst['fout']['code'] == 'plugin' and uitkomst['fout']['wp_code'] == 'rest_no_route'
            assert srv._read_json('website_brouwlog_status')['fout']['code'] == 'plugin'
        finally:
            self._seed()

    def test_los_van_de_telemetrie(self, app, monkeypatch):
        # Eigen slot van tien seconden: de telemetrie die net verstuurde houdt
        # de brouwlog niet tegen.
        verzonden = self._nep_winkel(monkeypatch)
        try:
            self._seed(inst={'enabled': True}, creds=self.CREDS)
            srv._website_laatste_verzending = time.time()
            assert srv._brouwlog_tick(force=True)['ok'] is True and len(verzonden) == 1
        finally:
            srv._website_laatste_verzending = 0.0
            self._seed()

    # ── Endpoints ─────────────────────────────────────────────────────────
    def test_endpoints_voorbeeld_en_versturen(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        monkeypatch.setattr(srv, '_brouwlog_gegevens', lambda: self.CONTRACT['data'])
        try:
            self._seed(creds=self.CREDS)
            status, body, _ = req(app, 'POST', '/api/website/brouwlog/voorbeeld', body={})
            assert status == 200 and body['enabled'] is False
            assert body['bericht']['alles'] is True and body['aantal'] == 14 and body['max_batches'] == 50
            assert body['max_bytes'] == 65536 and body['bytes'] == len(srv._website_json(body['bericht']))
            assert {(o['batch_id'], o['reden']) for o in body['overgeslagen']} == {
                (3, 'gepland'), (4, 'nummer'), (10, 'status'), (11, 'bier')}
            # Versturen terwijl hij uit staat → 409, niets verstuurd.
            status, body, _ = req(app, 'POST', '/api/website/brouwlog/verstuur', body={})
            assert status == 409 and verzonden == []
            # Met de schakelaar van het scherm: meteen, ook zonder verandering.
            status, body, _ = req(app, 'POST', '/api/website/brouwlog/verstuur',
                                  body={'instellingen': {'enabled': True}})
            assert status == 200 and body['ok'] is True and len(verzonden) == 1
            assert verzonden[0]['body']['alles'] is True
            # Nog eens binnen tien seconden → de app houdt hem zelf tegen.
            status, body, _ = req(app, 'POST', '/api/website/brouwlog/verstuur',
                                  body={'instellingen': {'enabled': True}})
            assert body['ok'] is False and body['fout']['code'] == 'te_snel' and len(verzonden) == 1
            assert req(app, 'POST', '/api/website/brouwlog/voorbeeld', body=b'[1]')[0] == 400
            assert req(app, 'POST', '/api/website/brouwlog/verstuur', body={'instellingen': 'aan'})[0] == 400
            regels = [json.loads(r) for f in srv.AUDIT_DIR.glob('audit_*.jsonl')
                      for r in f.read_text(encoding='utf-8').splitlines() if r.strip()]
            assert any(r.get('actie') == 'website_brouwlog_verstuur' and r.get('ok') is True for r in regels)
        finally:
            self._seed()

    def test_endpoint_test_leest_alleen(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch, antwoord={
            'versie': '1.2.0', 'ontvangen': None, 'aantal': 0, 'max': 50,
            'pagina': 'https://winkel.example/brouwlog/', 'batches': []})
        try:
            self._seed(creds=self.CREDS)
            status, body, _ = req(app, 'POST', '/api/website/brouwlog/test', body={})
            assert status == 200 and body['ok'] is True
            assert body['antwoord']['versie'] == '1.2.0' and body['antwoord']['aantal'] == 0
            assert body['antwoord']['pagina'] == 'https://winkel.example/brouwlog/'
            assert [(v['method'], v['subpath']) for v in verzonden] == [('GET', 'brouwlog')]
            assert srv._read_json('website_brouwlog_status') is None
            self._seed()
            status, body, _ = req(app, 'POST', '/api/website/brouwlog/test', body={})
            assert body['ok'] is False and body['fout']['code'] == 'geen_wc'
        finally:
            self._seed()

    def test_alleen_beheer(self, app, monkeypatch):
        verzonden = self._nep_winkel(monkeypatch)
        admin = {'X-Remote-User-Name': 'admin'}
        assert req(app, 'POST', '/api/data/gebruikers_rollen',
                   body={'gebruikers': {'admin': 'beheer', 'piet': 'productie'}}, headers=admin)[0] == 200
        try:
            self._seed(creds=self.CREDS)
            piet = {'X-Remote-User-Name': 'piet'}
            for pad in ('/api/website/brouwlog/voorbeeld', '/api/website/brouwlog/test',
                        '/api/website/brouwlog/verstuur'):
                assert req(app, 'POST', pad, body={'instellingen': {'enabled': True}}, headers=piet)[0] == 403
            for key in ('website_brouwlog', 'website_brouwlog_status'):
                assert req(app, 'POST', f'/api/data/{key}', body={'enabled': True}, headers=piet)[0] == 403
                assert req(app, 'POST', f'/api/data/{key}', body=[], headers=admin)[0] == 422
            assert verzonden == []
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={}, headers=admin)[0] == 200
            self._seed()

    def test_status_niet_terug_te_zetten(self):
        assert 'website_brouwlog_status' in srv._NIET_TERUGZETBAAR
        assert 'website_brouwlog' not in srv._NIET_TERUGZETBAAR
        assert {'website_brouwlog', 'website_brouwlog_status'} <= srv._BEHEER_KEYS


# ── Versleutelde credentials in de serverbackup (ERP-plan 5.8) ───────────────

class TestBackupVersleuteling:
    """Wachtwoorden en API-sleutels staan in de serverbackup alleen als
    versleutelde envelop: in de dagmap, in de db-kopie en in de offsite-ZIP.
    De backup blijft volledig herstelbaar met het sleutelbestand of het
    backup-wachtwoord uit de addon-opties."""

    GEHEIM = 'cs_ZEERGEHEIM_4711'

    @pytest.fixture()
    def offsite(self, tmp_path, monkeypatch):
        doel = tmp_path / 'backup' / 'brewadmin'
        doel.mkdir(parents=True)
        monkeypatch.setattr(srv, 'OFFSITE_BACKUP_DIR', doel)
        return doel

    @pytest.fixture()
    def creds(self, app):
        body = {'storeUrl': 'https://shop.example', 'consumerKey': 'ck_1', 'consumerSecret': self.GEHEIM}
        assert req(app, 'POST', '/api/data/woocommerce_creds', body=body)[0] == 200
        yield body
        with srv._data_lock:
            conn = srv._db()
            with conn:
                srv._schrijf_key(conn, 'woocommerce_creds', {})

    @pytest.fixture()
    def opties(self):
        pad = srv.DATA_DIR / 'options.json'
        yield pad
        pad.unlink(missing_ok=True)
        srv._wachtwoord_sleutel_cache.clear()

    def _bevat_geheim(self, data: bytes) -> bool:
        return self.GEHEIM.encode() in data

    def test_envelop_roundtrip_en_manipulatie(self, app):
        bs = srv._backup_sleutel_voor_versleutelen()
        env = srv._versleutel_waarde({'apiKey': 'geheim', 'n': 1}, bs)
        assert srv._is_versleuteld(env) and 'geheim' not in json.dumps(env)
        assert srv._ontsleutel_waarde(env) == {'apiKey': 'geheim', 'n': 1}
        # Verse nonce per envelop: dezelfde tekst geeft een andere envelop.
        env2 = srv._versleutel_waarde({'apiKey': 'geheim', 'n': 1}, bs)
        assert env2['nonce'] != env['nonce'] and env2['data'] != env['data']
        # Eén bit omgedraaid in de versleutelde tekst → geweigerd.
        data = bytearray(base64.b64decode(env['data']))
        data[0] ^= 1
        with pytest.raises(srv.BackupOntsleutelFout) as fout:
            srv._ontsleutel_waarde({**env, 'data': base64.b64encode(bytes(data)).decode()})
        assert fout.value.reden == 'beschadigd'
        # De kop is ook geauthenticeerd.
        with pytest.raises(srv.BackupOntsleutelFout) as fout:
            srv._ontsleutel_waarde({**env, 'extra': 'x'})
        assert fout.value.reden == 'beschadigd'
        with pytest.raises(srv.BackupOntsleutelFout) as fout:
            srv._ontsleutel_waarde({**env, 'sleutel_id': '0' * 16})
        assert fout.value.reden == 'andere_sleutel'

    def test_dagmap_dbkopie_en_offsite_zonder_leesbaar_geheim(self, app, offsite, creds):
        import sqlite3
        import zipfile
        datum = srv._run_backup()
        dest = srv.BACKUP_DIR / datum
        assert not self._bevat_geheim((dest / 'woocommerce_creds.json').read_bytes())
        # Ook niet in vrije pagina's van de db-kopie (VACUUM) en zonder sidecars.
        assert not self._bevat_geheim((dest / srv.DB_NAAM).read_bytes())
        assert not any((dest / (srv.DB_NAAM + s)).exists() for s in ('-wal', '-shm', '-journal'))
        conn = sqlite3.connect(str(dest / srv.DB_NAAM))
        try:
            rij = conn.execute("SELECT data FROM kv WHERE key='woocommerce_creds'").fetchone()
        finally:
            conn.close()
        assert srv._ontsleutel_waarde(json.loads(rij[0])) == creds
        with zipfile.ZipFile(offsite / f'brewadmin_backup_{datum}.zip') as zf:
            assert zf.comment == srv._OFFSITE_ZIP_COMMENTAAR
            assert not any(self._bevat_geheim(zf.read(n)) for n in zf.namelist())
        # Het sleutelbestand: 0600 en nooit zelf in de backup.
        sleutel = srv._backup_sleutel_bestand()
        assert sleutel.stat().st_mode & 0o777 == 0o600
        assert not any(p.name == sleutel.name for p in dest.rglob('*'))
        status, body, _ = req(app, 'GET', '/api/health')
        assert body['backup_versleuteling'] == {'methode': 'sleutelbestand', 'sleutel_aanwezig': True}

    def test_oude_backups_worden_eenmalig_omgezet(self, app, offsite):
        import sqlite3
        import zipfile
        oud = srv.BACKUP_DIR / '2026-01-01'
        oud.mkdir(parents=True, exist_ok=True)
        (oud / 'woocommerce_creds.json').write_text(json.dumps({'storeUrl': 'x', 'consumerSecret': self.GEHEIM}))
        (oud / 'gn_codes.json').write_text('[{"id": 1}]')
        conn = sqlite3.connect(str(oud / srv.DB_NAAM))
        srv._maak_schema(conn)
        with conn:
            srv._schrijf_key(conn, 'woocommerce_creds', {'consumerSecret': self.GEHEIM})
            srv._schrijf_key(conn, 'gn_codes', [{'id': 1}])
        conn.close()
        zip_pad = offsite / 'brewadmin_backup_2026-01-01.zip'
        with zipfile.ZipFile(zip_pad, 'w') as zf:
            for f in sorted(oud.iterdir()):
                zf.write(f, f.name)
            zf.writestr('inkoop_facturen/factuur.pdf', b'%PDF-1.4 bijlage')
        assert srv._versleutel_bestaande_backups() >= 2
        assert not self._bevat_geheim((oud / 'woocommerce_creds.json').read_bytes())
        assert not self._bevat_geheim((oud / srv.DB_NAAM).read_bytes())
        assert json.loads((oud / 'gn_codes.json').read_text()) == [{'id': 1}]
        with zipfile.ZipFile(zip_pad) as zf:
            assert zf.comment == srv._OFFSITE_ZIP_COMMENTAAR
            assert zf.read('inkoop_facturen/factuur.pdf') == b'%PDF-1.4 bijlage'
            assert not any(self._bevat_geheim(zf.read(n)) for n in zf.namelist())
            envelop = json.loads(zf.read('woocommerce_creds.json'))
        assert srv._ontsleutel_waarde(envelop)['consumerSecret'] == self.GEHEIM
        assert zip_pad.stat().st_mode & 0o777 == 0o600
        # Idempotent, en geen uitgepakte db-kopie achtergebleven in /data.
        assert srv._versleutel_bestaande_backups() == 0
        assert not list(srv.DATA_DIR.glob('.backup_db_*'))

    def test_backup_wachtwoord(self, app, offsite, creds, opties):
        opties.write_text(json.dumps({'backup_password': 'correct paard batterij niet'}))
        status, body, _ = req(app, 'GET', '/api/health')
        assert body['backup_versleuteling'] == {'methode': 'wachtwoord'}
        datum = srv._run_backup()
        env = json.loads((srv.BACKUP_DIR / datum / 'woocommerce_creds.json').read_text())
        assert env['methode'] == 'wachtwoord'
        assert env['kdf']['naam'] in ('scrypt', 'pbkdf2_sha256') and env['kdf']['salt']
        assert srv._ontsleutel_waarde(env) == creds
        # Ook zonder sleutelbestand (ander volume verloren) te openen.
        sleutel = srv._backup_sleutel_bestand()
        bewaard = sleutel.read_bytes()
        sleutel.unlink()
        try:
            srv._wachtwoord_sleutel_cache.clear()
            assert srv._ontsleutel_waarde(env) == creds
        finally:
            sleutel.write_bytes(bewaard)
            os.chmod(sleutel, 0o600)
        opties.write_text(json.dumps({'backup_password': 'fout'}))
        with pytest.raises(srv.BackupOntsleutelFout) as fout:
            srv._ontsleutel_waarde(env)
        assert fout.value.reden == 'andere_sleutel'
        opties.write_text('{}')
        with pytest.raises(srv.BackupOntsleutelFout) as fout:
            srv._ontsleutel_waarde(env)
        assert fout.value.reden == 'geen_wachtwoord'

    def test_teruggezette_db_wordt_bij_de_start_ontsleuteld(self, app, creds):
        bs = srv._backup_sleutel_voor_versleutelen()
        with srv._data_lock:
            conn = srv._db()
            with conn:
                srv._schrijf_key(conn, 'woocommerce_creds', srv._versleutel_waarde(creds, bs))
        # Vóór het herstel: lege credentials in de app, geen ciphertext.
        assert req(app, 'GET', '/api/data/woocommerce_creds')[1] == {}
        srv._herstel_versleutelde_geheimen()
        assert srv._read_json('woocommerce_creds') == creds
        body = req(app, 'GET', '/api/data/woocommerce_creds')[1]
        assert body['consumerSecret'] == srv._SECRET_SENTINEL and body['storeUrl'] == creds['storeUrl']

    def test_niet_te_openen_envelop_blijft_staan(self, app, opties):
        opties.write_text(json.dumps({'backup_password': 'eerder'}))
        bs = srv._backup_sleutel_voor_versleutelen()
        env = srv._versleutel_waarde({'apiKey': 'sk_x'}, bs)
        opties.write_text('{}')
        with srv._data_lock:
            conn = srv._db()
            with conn:
                srv._schrijf_key(conn, 'claude_creds', env)
        try:
            srv._herstel_versleutelde_geheimen()
            assert srv._read_json('claude_creds') == env  # een later ingesteld wachtwoord opent hem alsnog
            assert req(app, 'GET', '/api/data/claude_creds')[1] == {}
            opties.write_text(json.dumps({'backup_password': 'eerder'}))
            srv._herstel_versleutelde_geheimen()
            assert srv._read_json('claude_creds') == {'apiKey': 'sk_x'}
        finally:
            with srv._data_lock:
                conn = srv._db()
                with conn:
                    srv._schrijf_key(conn, 'claude_creds', {})

    def test_onleesbaar_sleutelbestand_faalt_dicht(self, app, offsite, creds):
        import sqlite3
        sleutel = srv._backup_sleutel_voor_versleutelen() and srv._backup_sleutel_bestand()
        bewaard = sleutel.read_bytes()
        sleutel.write_text('kapot')
        try:
            datum = srv._run_backup()
            dest = srv.BACKUP_DIR / datum
            # Liever geen credentials in de backup dan leesbare.
            assert not (dest / 'woocommerce_creds.json').exists()
            assert not self._bevat_geheim((dest / srv.DB_NAAM).read_bytes())
            conn = sqlite3.connect(str(dest / srv.DB_NAAM))
            try:
                assert conn.execute("SELECT 1 FROM kv WHERE key='woocommerce_creds'").fetchone() is None
            finally:
                conn.close()
            # En het kapotte bestand wordt nooit stil vervangen.
            assert sleutel.read_text() == 'kapot'
        finally:
            sleutel.write_bytes(bewaard)
            os.chmod(sleutel, 0o600)



# ── Facturen per e-mail (IMAP) ───────────────────────────────────────────────

def _pdf(inhoud: bytes = b'factuur') -> bytes:
    return b'%PDF-1.4\n' + inhoud + b'\n%%EOF'


def _mail(van='Jan Jansen <jan@brouwerij.nl>', onderwerp='Fwd: Factuur 2026-0173',
          bijlagen=(), tekst='Zie bijlage'):
    """Een RFC 822-bericht; `bijlagen` = (bestandsnaam, bytes[, mimetype])."""
    m = email.message.EmailMessage()
    m['From'] = van
    m['To'] = 'facturen@brouwerij.nl'
    m['Subject'] = onderwerp
    m['Date'] = 'Tue, 29 Sep 2026 14:02:11 +0200'
    m['Message-ID'] = '<abc123@mail.example>'
    m.set_content(tekst)
    for item in bijlagen:
        maintype, subtype = (item[2] if len(item) > 2 else 'application/pdf').split('/')
        m.add_attachment(item[1], maintype=maintype, subtype=subtype, filename=item[0])
    return m


def _raw(**kw) -> bytes:
    return _mail(**kw).as_bytes()


class _NepImap:
    """IMAP4-vervanger met één map berichten {uid: ruwe bytes}. Doet wat een
    echte server doet, inclusief dat `UID n:*` altijd het laatste bericht
    teruggeeft, ook als dat ouder is dan n."""

    def __init__(self, berichten, uidvalidity=1000, faal_bij_uid=None, zonder_grootte=False):
        self.berichten = berichten
        self.uidvalidity = uidvalidity      # None = de server meldt hem niet
        self.faal_bij_uid = faal_bij_uid
        self.zonder_grootte = zonder_grootte  # antwoordt op RFC822.SIZE zonder getal
        self.aanroepen = []
        self.uitgelogd = False

    def select(self, mailbox, readonly=False):
        self.aanroepen.append(('select', mailbox, readonly))
        return 'OK', [str(len(self.berichten)).encode()]

    def response(self, code):
        # Zoals imaplib: (code, [None]) als de server het niet meldde.
        return code, [None if self.uidvalidity is None else str(self.uidvalidity).encode()]

    def uid(self, commando, *args):
        self.aanroepen.append(('uid', commando) + args)
        if commando == 'SEARCH':
            alle = sorted(self.berichten)
            if args == ('ALL',):
                uids = alle
            else:
                laagste = int(args[1].split(':')[0])
                uids = [u for u in alle if u >= laagste] or alle[-1:]
            return 'OK', [b' '.join(str(u).encode() for u in uids) or None]
        uid, wat = int(args[0]), args[1]
        if uid not in self.berichten:
            return 'OK', [None]
        raw = self.berichten[uid]
        if 'RFC822.SIZE' in wat:
            if self.zonder_grootte:
                return 'OK', [f'1 (UID {uid})'.encode()]
            return 'OK', [f'1 (UID {uid} RFC822.SIZE {len(raw)})'.encode()]
        if uid == self.faal_bij_uid:
            raise imaplib.IMAP4.abort('socket error: EOF')
        if 'HEADER.FIELDS' in wat:
            kop = raw.split(b'\r\n\r\n', 1)[0] + b'\r\n\r\n'
            return 'OK', [(b'1 (BODY[HEADER.FIELDS] {%d}' % len(kop), kop), b')']
        # Gedeeltelijke FETCH (`BODY.PEEK[]<0.n>`): hooguit n bytes, zoals een echte server.
        deel = re.search(r'<0\.(\d+)>', wat)
        if deel:
            raw = raw[:int(deel.group(1))]
        return 'OK', [(b'1 (UID %d BODY[] {%d}' % (uid, len(raw)), raw), b')']

    def logout(self):
        self.uitgelogd = True
        return 'BYE', []

    def shutdown(self):
        pass


class _NepFabriek:
    """Vervangt imaplib.IMAP4 / IMAP4_SSL in server.py. Draagt de foutklassen
    van imaplib mee: server.py leest `imaplib.IMAP4.error` en `.abort`."""
    error = imaplib.IMAP4.error
    abort = imaplib.IMAP4.abort

    def __init__(self, soort, log, verbind_fout=None, login_fout=None, starttls_fout=None):
        self.soort = soort
        self.log = log
        self.verbind_fout = verbind_fout
        self.login_fout = login_fout
        self.starttls_fout = starttls_fout
        self.clients = []

    def __call__(self, host, port, **kw):
        self.log.append((self.soort, host, port, kw))
        if self.verbind_fout:
            raise self.verbind_fout
        fabriek = self

        class Client(_NepImap):
            def starttls(self, ssl_context=None):
                self.aanroepen.append(('starttls',))
                if fabriek.starttls_fout:
                    raise fabriek.starttls_fout

            def login(self, gebruiker, wachtwoord):
                self.aanroepen.append(('login', gebruiker, wachtwoord))
                if fabriek.login_fout:
                    raise fabriek.login_fout
                if not (gebruiker + wachtwoord).isascii():
                    raise UnicodeEncodeError('ascii', wachtwoord, 0, 1, 'niet-ASCII')

            def authenticate(self, mechanisme, authobject):
                self.aanroepen.append(('authenticate', mechanisme, authobject(b'')))

        client = Client({})
        self.clients.append(client)
        return client


class _InboxBasis:
    """Gedeelde hulpen voor de inbox-tests: instellingen zaaien, opruimen en
    het postvak vervangen door een nepclient."""

    CREDS = {'enabled': True, 'host': 'imap.example', 'port': 993, 'security': 'ssl',
             'username': 'facturen@brouwerij.nl', 'password': 'geheim', 'mailbox': 'INBOX',
             'interval': 15, 'afzenders': []}
    SLEUTELS = ('imap_creds', 'inkoop_inbox_status', 'inkoop_inbox', 'notificatie_instellingen')

    @classmethod
    def _seed(cls, creds=None, notif=False):
        srv._write_json('imap_creds', dict(cls.CREDS, **(creds or {})))
        srv._write_json('notificatie_instellingen',
                        {'enabled': notif, 'notify_service': 'mobile_app_test', 'on_screen': True})

    @classmethod
    def _clean(cls):
        conn = srv._db()
        with conn:
            conn.execute("DELETE FROM records WHERE key='inkoop_inbox'")
            for k in cls.SLEUTELS:
                conn.execute("DELETE FROM kv WHERE key=?", (k,))
                conn.execute("DELETE FROM versies WHERE key=?", (k,))
        for f in srv.UPLOAD_DIR.glob('inbox_*'):
            f.unlink()
        srv._inbox_laatste_poging = 0.0
        srv._inbox_laatste_check = 0.0
        srv._inbox_laatste_fout = None

    @staticmethod
    def _postvak(monkeypatch, berichten, **kw):
        client = _NepImap(berichten, **kw)
        gevraagd = []

        def verbind(creds, timeout=srv.INBOX_TIMEOUT_S):
            gevraagd.append(creds)
            return client
        monkeypatch.setattr(srv, '_inbox_verbind', verbind)
        client.verbindingen = gevraagd
        return client


class TestInkoopInbox(_InboxBasis):
    """Facturen per e-mail: de server pollt een postvak (IMAP) en zet de
    PDF-bijlagen als `nieuw` in `inkoop_inbox`. Alleen lezen, waterlijn per
    map, nooit dezelfde PDF twee keer."""

    # ── de parser (zuiver) ─────────────────────────────────────────────────
    def test_afzenders_normalisatie(self):
        assert srv._inbox_afzenders('Jan@X.nl, brouwerij.nl; @andere.nl kapot jan@x.nl') == \
            ['jan@x.nl', '@brouwerij.nl', '@andere.nl']
        assert srv._inbox_afzenders(['A@b.nl', 5, None, '', 'a@b.nl']) == ['a@b.nl']
        assert srv._inbox_afzenders(None) == [] and srv._inbox_afzenders({'x': 1}) == []
        assert len(srv._inbox_afzenders([f'a{i}@b.nl' for i in range(80)])) == srv.INBOX_MAX_AFZENDERS

    def test_instellingen(self):
        inst = srv._inbox_instellingen(dict(self.CREDS, host=' IMAP.example ', interval='2', afzenders='a@b.nl'))
        assert inst['host'] == 'IMAP.example' and inst['interval_min'] == srv.INBOX_INTERVAL_MIN
        assert inst['afzenders'] == ['a@b.nl'] and inst['enabled'] is True and inst['mailbox'] == 'INBOX'
        assert srv._inbox_instellingen(dict(self.CREDS, interval=99999))['interval_min'] == srv.INBOX_INTERVAL_MAX
        assert srv._inbox_instellingen(dict(self.CREDS, interval='x'))['interval_min'] == srv.INBOX_INTERVAL_DEFAULT_MIN
        assert srv._inbox_instellingen(dict(self.CREDS, security='rot'))['security'] == 'ssl'
        assert srv._inbox_instellingen(dict(self.CREDS, mailbox=''))['mailbox'] == 'INBOX'
        # zonder server, poort of gebruiker valt er niets te controleren
        for kapot in ({'host': ''}, {'host': 'a b'}, {'port': 0}, {'port': 70000}, {'port': 'x'}, {'username': ' '}):
            assert srv._inbox_instellingen(dict(self.CREDS, **kapot)) is None
        assert srv._inbox_instellingen(None) is None and srv._inbox_instellingen([]) is None
        assert srv._inbox_instellingen({'enabled': True}) is None

    def test_bericht_met_pdf(self):
        pdf = _pdf(b'A')
        res = srv._inbox_lees_bericht(_raw(bijlagen=[('../../x/Factuur 2026-0173.pdf', pdf)]), [], set())
        assert res['kop'] == {'van': 'jan@brouwerij.nl', 'van_naam': 'Jan Jansen',
                              'onderwerp': 'Fwd: Factuur 2026-0173', 'mail_datum': '2026-09-29',
                              'message_id': '<abc123@mail.example>'}
        assert [(p['naam'], p['grootte'], p['sha256'], p['bytes']) for p in res['nieuw']] == \
            [('Factuur 2026-0173.pdf', len(pdf), hashlib.sha256(pdf).hexdigest(), pdf)]  # pad uit de naam
        assert res['overgeslagen'] == []

    def test_zonder_pdf_en_valse_pdf(self):
        pdf = _pdf(b'B')
        # alleen tekst → geen_pdf
        assert srv._inbox_lees_bericht(_raw(), [], set())['overgeslagen'] == [{'reden': 'geen_pdf'}]
        # een plaatje is geen factuur
        res = srv._inbox_lees_bericht(_raw(bijlagen=[('logo.png', b'\x89PNG\r\n', 'image/png')]), [], set())
        assert res['nieuw'] == [] and res['overgeslagen'] == [{'reden': 'geen_pdf'}]
        # het type of de naam zegt niets: de inhoud bepaalt
        res = srv._inbox_lees_bericht(_raw(bijlagen=[
            ('a.pdf', pdf, 'application/octet-stream'),
            ('b.pdf', b'ik ben geen pdf', 'application/pdf'),
            ('zonder-extensie', _pdf(b'C'), 'application/octet-stream'),
        ]), [], set())
        assert [p['naam'] for p in res['nieuw']] == ['a.pdf', 'zonder-extensie']
        assert res['overgeslagen'] == []

    def test_doorgestuurd_als_bijlage(self):
        # "Doorsturen als bijlage": het originele bericht komt als message/rfc822 mee.
        inner = _mail(van='Leverancier <fact@mouterij.nl>', onderwerp='Factuur 77',
                      bijlagen=[('f77.pdf', _pdf(b'77'))])
        outer = _mail(onderwerp='Fwd: Factuur 77')
        outer.add_attachment(inner)
        res = srv._inbox_lees_bericht(outer.as_bytes(), [], set())
        assert [p['naam'] for p in res['nieuw']] == ['f77.pdf']
        # de afzender is de doorstuurder, niet de leverancier: díe staat in het filter
        assert res['kop']['van'] == 'jan@brouwerij.nl'

    def test_afzenderfilter(self):
        raw = _raw(van='Jan <jan@brouwerij.nl>', bijlagen=[('a.pdf', _pdf(b'F'))])
        for toegestaan in ([], ['jan@brouwerij.nl'], ['@brouwerij.nl'], ['@x.nl', 'jan@brouwerij.nl']):
            assert len(srv._inbox_lees_bericht(raw, toegestaan, set())['nieuw']) == 1, toegestaan
        for geweigerd in (['piet@brouwerij.nl'], ['@mail.brouwerij.nl'], ['@x.nl']):
            res = srv._inbox_lees_bericht(raw, geweigerd, set())
            assert res['nieuw'] == [] and res['overgeslagen'] == [{'reden': 'afzender'}], geweigerd
        # hoofdletters in het adres van de mail tellen niet
        hoofd = _raw(van='JAN@BROUWERIJ.NL', bijlagen=[('a.pdf', _pdf(b'F'))])
        assert len(srv._inbox_lees_bericht(hoofd, ['jan@brouwerij.nl'], set())['nieuw']) == 1
        # zonder leesbaar afzenderadres komt er met een filter niets door
        zonder = b'From: onzin\r\nSubject: x\r\n\r\nhoi'
        assert srv._inbox_lees_bericht(zonder, ['@x.nl'], set())['overgeslagen'] == [{'reden': 'afzender'}]

    def test_dubbel_en_grenzen(self, monkeypatch):
        pdf = _pdf(b'D')
        sha = hashlib.sha256(pdf).hexdigest()
        res = srv._inbox_lees_bericht(_raw(bijlagen=[('a.pdf', pdf)]), [], {sha})
        assert res['nieuw'] == [] and res['overgeslagen'] == [{'reden': 'dubbel', 'naam': 'a.pdf'}]
        # dezelfde PDF twee keer in één bericht: één nieuw, één dubbel
        res = srv._inbox_lees_bericht(_raw(bijlagen=[('a.pdf', pdf), ('kopie.pdf', pdf)]), [], set())
        assert [p['naam'] for p in res['nieuw']] == ['a.pdf']
        assert res['overgeslagen'] == [{'reden': 'dubbel', 'naam': 'kopie.pdf'}]
        # te groot
        monkeypatch.setattr(srv, 'INBOX_MAX_PDF_BYTES', 50)
        res = srv._inbox_lees_bericht(_raw(bijlagen=[('groot.pdf', _pdf(b'x' * 100))]), [], set())
        assert res['nieuw'] == [] and res['overgeslagen'] == [{'reden': 'te_groot', 'naam': 'groot.pdf'}]
        monkeypatch.setattr(srv, 'INBOX_MAX_PDF_BYTES', 10 * 1024 * 1024)
        # te veel in één bericht
        monkeypatch.setattr(srv, 'INBOX_MAX_PDF_PER_MAIL', 2)
        res = srv._inbox_lees_bericht(_raw(bijlagen=[(f'{i}.pdf', _pdf(b'%d' % i)) for i in range(3)]), [], set())
        assert len(res['nieuw']) == 2 and res['overgeslagen'] == [{'reden': 'te_veel', 'naam': '2.pdf'}]

    def test_kapotte_invoer_geeft_geen_uitzondering(self):
        diep = b''.join(b'Content-Type: multipart/mixed; boundary="b%d"\r\n\r\n--b%d\r\n' % (i, i)
                        for i in range(2000))
        for raw in (b'', b'\x00\xff\xfe rommel', b'Content-Type: multipart/mixed; boundary=x\r\n\r\n--x\r\n', diep):
            res = srv._inbox_lees_bericht(raw, [], set())
            assert res['nieuw'] == []
            assert res['overgeslagen'] and res['overgeslagen'][0]['reden'] in ('geen_pdf', 'onleesbaar')

    def test_weergavetekst_wordt_gezuiverd(self):
        raw = b'Subject: Fwd:\tFactuur  \x07bel ' + b'x' * 400 + b'\r\nFrom: "A\x01B" <a@b.nl>\r\n\r\nhoi'
        kop = srv._inbox_lees_bericht(raw, [], set())['kop']
        assert kop['onderwerp'].isprintable() and len(kop['onderwerp']) == 200
        assert kop['onderwerp'].startswith('Fwd: Factuur bel xxx')
        assert kop['van'] == 'a@b.nl' and kop['van_naam'].isprintable()
        assert srv._inbox_bestandsnaam('C:\\map\\sub/factuur\n.pdf') == 'factuur .pdf'
        assert srv._inbox_bestandsnaam(None) == ''

    def test_bewaar_pdf_naam_volgt_uit_inhoud(self, app, monkeypatch):
        pdf = _pdf(b'Z')
        sha = hashlib.sha256(pdf).hexdigest()
        try:
            naam = srv._inbox_bewaar_pdf(sha, pdf)
            assert naam == f'inbox_{sha[:20]}.pdf' and srv._valid_upload_filename(naam)
            assert (srv.UPLOAD_DIR / naam).read_bytes() == pdf
            # nog eens: dezelfde inhoud, dezelfde naam, niets herschreven
            monkeypatch.setattr(srv, '_atomic_write_bytes', lambda *a: (_ for _ in ()).throw(AssertionError('herschreven')))
            assert srv._inbox_bewaar_pdf(sha, pdf) == naam
            monkeypatch.undo()
            # een schijf die vol zit is een melding, geen crash
            monkeypatch.setattr(srv, '_atomic_write_bytes', lambda *a: (_ for _ in ()).throw(OSError('vol')))
            with pytest.raises(srv.InboxFout) as e:
                srv._inbox_bewaar_pdf(hashlib.sha256(b'x').hexdigest(), b'%PDF-x')
            assert e.value.code == 'opslag'
        finally:
            self._clean()

    # ── verbinden ──────────────────────────────────────────────────────────
    def _fabrieken(self, monkeypatch, **kw):
        log = []
        ssl_fab = _NepFabriek('ssl', log, **kw)
        plain_fab = _NepFabriek('plain', log, **kw)
        monkeypatch.setattr(srv.imaplib, 'IMAP4_SSL', ssl_fab)
        monkeypatch.setattr(srv.imaplib, 'IMAP4', plain_fab)
        return log, ssl_fab, plain_fab

    def test_verbind_zet_de_juiste_verbinding_op(self, monkeypatch):
        log, ssl_fab, plain_fab = self._fabrieken(monkeypatch)
        inst = srv._inbox_instellingen(self.CREDS)
        client = srv._inbox_verbind(inst, timeout=7.0)
        soort, host, port, kw = log[0]
        assert (soort, host, port, kw['timeout']) == ('ssl', 'imap.example', 993, 7.0)
        assert isinstance(kw['ssl_context'], ssl.SSLContext)
        # imaplib quote het wachtwoord zelf; de gebruikersnaam quoten we hier.
        assert ('login', '"facturen@brouwerij.nl"', 'geheim') in client.aanroepen
        # STARTTLS: gewone verbinding, dan upgraden, dan pas inloggen
        client = srv._inbox_verbind(dict(inst, security='starttls', port=143))
        assert log[1][0] == 'plain' and [a[0] for a in client.aanroepen] == ['starttls', 'login']
        client = srv._inbox_verbind(dict(inst, security='none', port=143))
        assert [a[0] for a in client.aanroepen] == ['login']

    def test_verbind_vertaalt_fouten_naar_codes(self, monkeypatch):
        inst = srv._inbox_instellingen(self.CREDS)
        gevallen = [
            (dict(verbind_fout=ssl.SSLCertVerificationError()), ('certificaat', None)),
            (dict(verbind_fout=ssl.SSLError()), ('tls', None)),
            (dict(verbind_fout=socket.gaierror()), ('verbinding', 'dns')),
            (dict(verbind_fout=TimeoutError()), ('verbinding', 'timeout')),
            (dict(verbind_fout=ConnectionRefusedError()), ('verbinding', 'geweigerd')),
            (dict(verbind_fout=OSError('down')), ('verbinding', None)),
            (dict(verbind_fout=imaplib.IMAP4.error('onverwacht antwoord')), ('protocol', None)),
            (dict(verbind_fout=imaplib.IMAP4.abort('unexpected response: 220 smtp')), ('protocol', None)),
            (dict(login_fout=imaplib.IMAP4.error('[AUTHENTICATIONFAILED] fout')), ('login', None)),
        ]
        for opties, (code, oorzaak) in gevallen:
            self._fabrieken(monkeypatch, **opties)
            with pytest.raises(srv.InboxFout) as e:
                srv._inbox_verbind(inst)
            assert (e.value.code, e.value.oorzaak) == (code, oorzaak), opties
        # bij een mislukte login blijft er geen open verbinding achter
        _, ssl_fab, _ = self._fabrieken(monkeypatch, login_fout=imaplib.IMAP4.error('nee'))
        with pytest.raises(srv.InboxFout):
            srv._inbox_verbind(inst)
        assert ssl_fab.clients[0].uitgelogd
        # STARTTLS die de server niet kent is een tls-fout, geen protocolfout
        self._fabrieken(monkeypatch, starttls_fout=imaplib.IMAP4.error('STARTTLS extension not supported'))
        with pytest.raises(srv.InboxFout) as e:
            srv._inbox_verbind(dict(inst, security='starttls', port=143))
        assert e.value.code == 'tls'

    def test_verbind_weigert_stuurtekens_in_de_inloggegevens(self, monkeypatch):
        # Geen tweede IMAP-commando in de sessie smokkelen via een regeleinde.
        _, ssl_fab, _ = self._fabrieken(monkeypatch)
        for kapot in ({'password': 'a\r\nA2 DELETE INBOX'}, {'username': 'jan\r\nA2 LOGOUT'}, {'password': 'a\x00b'}):
            with pytest.raises(srv.InboxFout) as e:
                srv._inbox_verbind(srv._inbox_instellingen(dict(self.CREDS, **kapot)))
            assert e.value.code == 'login', kapot
        assert all(not any(a[0] == 'login' for a in c.aanroepen) for c in ssl_fab.clients)
        assert all(c.uitgelogd for c in ssl_fab.clients)

    def test_verbind_quote_de_gebruikersnaam(self, monkeypatch):
        # imaplib quote het wachtwoord maar de gebruikersnaam niet: `DOMEIN\\jan` of een naam met
        # spatie of aanhalingsteken verminkte het LOGIN-commando (of schoof er een extra argument in).
        self._fabrieken(monkeypatch)
        for naam, verwacht in (('DOMEIN\\jan', '"DOMEIN\\\\jan"'),
                               ('jan jansen', '"jan jansen"'),
                               ('jan "x"', '"jan \\"x\\""'),
                               ('jan@x.nl', '"jan@x.nl"')):
            client = srv._inbox_verbind(srv._inbox_instellingen(dict(self.CREDS, username=naam)))
            assert client.aanroepen[-1] == ('login', verwacht, 'geheim'), naam

    def test_verbind_wachtwoord_met_niet_ascii_gaat_via_plain(self, monkeypatch):
        self._fabrieken(monkeypatch)
        client = srv._inbox_verbind(srv._inbox_instellingen(dict(self.CREDS, password='wächtwoord')))
        # LOGIN kent alleen ASCII; AUTHENTICATE PLAIN (RFC 4616) gaat in UTF-8
        assert client.aanroepen[-1][:2] == ('authenticate', 'PLAIN')
        assert client.aanroepen[-1][2] == '\0facturen@brouwerij.nl\0wächtwoord'.encode('utf-8')

    def test_map_openen(self):
        class Client(_NepImap):
            def __init__(self, antwoord=None, fout=None, **kw):
                super().__init__({1: b'x'}, **kw)
                self.antwoord, self.fout = antwoord, fout

            def select(self, mailbox, readonly=False):
                if self.fout:
                    raise self.fout
                return self.antwoord or super().select(mailbox, readonly)
        assert srv._inbox_open_map(Client(), 'INBOX') == (1, 1000)
        with pytest.raises(srv.InboxFout) as e:
            srv._inbox_open_map(Client(antwoord=('NO', [b'bestaat niet'])), 'Weg')
        assert e.value.code == 'map'
        with pytest.raises(srv.InboxFout) as e:
            srv._inbox_open_map(Client(fout=imaplib.IMAP4.error('BAD')), 'Weg')
        assert e.value.code == 'map'
        with pytest.raises(srv.InboxFout) as e:
            srv._inbox_open_map(Client(fout=imaplib.IMAP4.abort('EOF')), 'INBOX')
        assert e.value.code == 'verbinding'
        assert srv._inbox_quote('Facturen "2026"') == '"Facturen \\"2026\\""'

    def test_mapnamen_met_haken_en_niet_ascii(self):
        # Gmail: `[Gmail]/Alle berichten`; en accenten gaan als modified UTF-7 (RFC 3501 §5.1.3).
        for geldig in ('INBOX', '[Gmail]/Alle berichten', 'Facturen ë', 'Reçu/2026', 'R&D', '日本語', 'x' * 100):
            assert srv.INBOX_MAP_RE.match(geldig), geldig
        for ongeldig in ('', 'x' * 101, 'a"b', 'a\\b', 'a\nb', 'a\x00b', 'a\x85b'):
            assert not srv.INBOX_MAP_RE.match(ongeldig), repr(ongeldig)
        assert srv._inbox_imap_utf7('INBOX') == 'INBOX'
        assert srv._inbox_imap_utf7('[Gmail]/Alle berichten') == '[Gmail]/Alle berichten'
        assert srv._inbox_imap_utf7('&AOs-') == '&AOs-'                # al gecodeerd getypt: ongemoeid
        assert srv._inbox_imap_utf7('Facturen ë') == 'Facturen &AOs-'
        assert srv._inbox_imap_utf7('Facturen & ë') == 'Facturen &- &AOs-'
        assert srv._inbox_imap_utf7('Reçu é/ü') == 'Re&AOc-u &AOk-/&APw-'
        assert srv._inbox_imap_utf7('日本語') == '&ZeVnLIqe-'
        assert srv._inbox_imap_utf7('x😀y') == 'x&2D3eAA-y'             # buiten het BMP: surrogaatpaar
        client = _NepImap({1: b'x'})
        srv._inbox_open_map(client, 'Facturen ë')
        srv._inbox_open_map(client, '[Gmail]/Alle berichten')
        assert [a[1] for a in client.aanroepen if a[0] == 'select'] == \
            ['"Facturen &AOs-"', '"[Gmail]/Alle berichten"']

    # ── de ronde ───────────────────────────────────────────────────────────
    def test_eerste_ronde_haalt_op_en_onthoudt_waterlijn(self, app, monkeypatch):
        meldingen = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (meldingen.append((s, t, m)) or True))
        pdf_a, pdf_b = _pdf(b'A'), _pdf(b'B')
        client = self._postvak(monkeypatch, {
            1: _raw(onderwerp='Factuur A', bijlagen=[('a.pdf', pdf_a)]),
            2: _raw(onderwerp='Zonder bijlage'),
            3: _raw(onderwerp='Nog eens A', bijlagen=[('a-kopie.pdf', pdf_a)]),
            4: _raw(onderwerp='Factuur B', van='Piet <piet@ander.nl>', bijlagen=[('b.pdf', pdf_b)]),
        })
        self._seed(notif=True)
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst == {'ok': True, 'fout': None, 'berichten': 4, 'nieuw': 2, 'dubbel': 1,
                                'overgeslagen': 2}
            items = srv._read_json('inkoop_inbox')
            assert [i['onderwerp'] for i in items] == ['Factuur A', 'Factuur B']
            assert all(i['status'] == 'nieuw' and isinstance(i['id'], int) for i in items)
            assert len({i['id'] for i in items}) == 2
            a = items[0]
            assert a['van'] == 'jan@brouwerij.nl' and a['van_naam'] == 'Jan Jansen'
            assert a['mail_datum'] == '2026-09-29' and a['message_id'] == '<abc123@mail.example>'
            assert a['sha256'] == hashlib.sha256(pdf_a).hexdigest() and a['grootte'] == len(pdf_a)
            assert a['bijlage'] == {'naam': 'a.pdf', 'bestand': f"inbox_{a['sha256'][:20]}.pdf"}
            assert (srv.UPLOAD_DIR / a['bijlage']['bestand']).read_bytes() == pdf_a
            assert items[1]['van'] == 'piet@ander.nl'
            st = srv._read_json('inkoop_inbox_status')
            assert st['laatste_uid'] == 4 and st['uidvalidity'] == 1000 and st['mailbox'] == 'INBOX'
            assert st['fout'] is None and st['laatst_gelukt'] == st['laatste_check'] and st['handmatig'] is False
            assert st['laatste_ronde'] == {'berichten': 4, 'nieuw': 2, 'dubbel': 1, 'overgeslagen': 2}
            # nieuwste eerst: eerst het duplicaat (bericht 3), dan bericht zonder bijlage
            assert [(o['reden'], o['onderwerp']) for o in st['overgeslagen']] == \
                [('dubbel', 'Nog eens A'), ('geen_pdf', 'Zonder bijlage')]
            # één HA-melding voor de hele ronde
            assert len(meldingen) == 1 and meldingen[0][0] == 'mobile_app_test'
            assert '2 facturen' in meldingen[0][2] and 'Factuur A' in meldingen[0][2]
            # alleen lezen: map met EXAMINE, berichten met PEEK, en netjes uitloggen
            assert ('select', '"INBOX"', True) in client.aanroepen
            assert all('PEEK' in a[3] or 'SIZE' in a[3] for a in client.aanroepen if a[:2] == ('uid', 'FETCH'))
            assert not any(a[1] in ('STORE', 'COPY', 'EXPUNGE') for a in client.aanroepen if a[0] == 'uid')
            # elk item staat in het serveraudit
            audit = srv.AUDIT_DIR / f'audit_{datetime.date.today():%Y-%m}.jsonl'
            regels = [json.loads(r) for r in audit.read_text().splitlines()]
            assert {r['bestand'] for r in regels if r['actie'] == 'inbox_import'} >= \
                {i['bijlage']['bestand'] for i in items}
        finally:
            self._clean()

    def test_volgende_ronde_pakt_alleen_wat_er_bij_kwam(self, app, monkeypatch):
        berichten = {1: _raw(onderwerp='Een', bijlagen=[('1.pdf', _pdf(b'1'))])}
        client = self._postvak(monkeypatch, berichten)
        self._seed()
        try:
            assert srv._inbox_tick(force=True)['nieuw'] == 1
            versie = srv._data_version('inkoop_inbox')
            # Niets nieuws: de server geeft dan toch het laatste bericht terug
            # (`UID 2:*`); de waterlijn houdt het eruit en de lijst blijft ongemoeid.
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['berichten'] == 0 and uitkomst['nieuw'] == 0
            assert srv._data_version('inkoop_inbox') == versie
            berichten[5] = _raw(onderwerp='Vijf', bijlagen=[('5.pdf', _pdf(b'5'))])
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['berichten'] == 1 and uitkomst['nieuw'] == 1
            assert [i['onderwerp'] for i in srv._read_json('inkoop_inbox')] == ['Een', 'Vijf']
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 5
            # de volgende ronde zoekt vanaf de waterlijn + 1
            assert srv._inbox_tick(force=True)['berichten'] == 0
            assert ('uid', 'SEARCH', 'UID', '6:*') in client.aanroepen
        finally:
            self._clean()

    def test_bestaande_items_blijven_en_ids_botsen_niet(self, app, monkeypatch):
        oud = {'id': 1, 'status': 'verwerkt', 'sha256': 'x', 'factuur_id': 7, 'onderwerp': 'oud'}
        srv._write_json('inkoop_inbox', [oud])
        self._postvak(monkeypatch, {1: _raw(bijlagen=[('a.pdf', _pdf(b'a')), ('b.pdf', _pdf(b'b'))])})
        self._seed()
        try:
            srv._inbox_tick(force=True)
            items = srv._read_json('inkoop_inbox')
            assert items[0] == oud and len(items) == 3
            assert len({i['id'] for i in items}) == 3
        finally:
            self._clean()

    def test_zelfde_pdf_komt_er_nooit_nog_eens_bij(self, app, monkeypatch):
        # Ook een genegeerd of al verwerkt item telt: anders komt de factuur
        # die je net hebt weggeklikt bij de volgende doorstuur-mail terug.
        pdf = _pdf(b'K')
        sha = hashlib.sha256(pdf).hexdigest()
        srv._write_json('inkoop_inbox', [{'id': 1, 'status': 'genegeerd', 'sha256': sha}])
        self._postvak(monkeypatch, {1: _raw(bijlagen=[('k.pdf', pdf)])})
        self._seed()
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['nieuw'] == 0 and uitkomst['dubbel'] == 1
            assert len(srv._read_json('inkoop_inbox')) == 1
        finally:
            self._clean()

    def test_uidvalidity_of_map_wijzigt_begint_opnieuw(self, app, monkeypatch):
        berichten = {i: _raw(onderwerp=f'm{i}', bijlagen=[(f'{i}.pdf', _pdf(b'%d' % i))]) for i in (1, 2, 3)}
        client = self._postvak(monkeypatch, berichten)
        self._seed()
        try:
            assert srv._inbox_tick(force=True)['nieuw'] == 3
            # De server bouwt het postvak opnieuw op: alle UID's zeggen niets meer.
            # De bekende PDF's komen er niet nog eens in — wel bekijkt hij ze opnieuw.
            client.uidvalidity = 2000
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['berichten'] == 3 and uitkomst['nieuw'] == 0 and uitkomst['dubbel'] == 3
            assert srv._read_json('inkoop_inbox_status')['uidvalidity'] == 2000
            # Een andere map: eigen waterlijn, dus ook daar opnieuw beginnen.
            self._seed(creds={'mailbox': 'Facturen 2026'})
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['berichten'] == 3
            assert ('select', '"Facturen 2026"', True) in client.aanroepen
            assert srv._read_json('inkoop_inbox_status')['mailbox'] == 'Facturen 2026'
        finally:
            self._clean()

    def test_server_zonder_uidvalidity_houdt_zijn_waterlijn(self, app, monkeypatch):
        # Meldt de server UIDVALIDITY niet, dan geldt de waterlijn gewoon: anders haalde elke
        # ronde de nieuwste 50 berichten opnieuw binnen (en kwam een weggeklikte factuur terug).
        berichten = {i: _raw(onderwerp=f'm{i}', bijlagen=[(f'{i}.pdf', _pdf(b'%d' % i))]) for i in (1, 2)}
        client = self._postvak(monkeypatch, berichten, uidvalidity=None)
        self._seed()
        try:
            assert srv._inbox_tick(force=True)['nieuw'] == 2
            st = srv._read_json('inkoop_inbox_status')
            assert st['uidvalidity'] is None and st['laatste_uid'] == 2
            assert srv._inbox_tick(force=True)['berichten'] == 0
            assert srv._inbox_tick(force=True)['berichten'] == 0
            assert client.aanroepen.count(('uid', 'SEARCH', 'ALL')) == 1
            assert ('uid', 'SEARCH', 'UID', '3:*') in client.aanroepen
            # Gaat de server hem later wél melden, dan zegt de oude waterlijn niets meer.
            client.uidvalidity = 77
            assert srv._inbox_tick(force=True)['berichten'] == 2
            assert client.aanroepen.count(('uid', 'SEARCH', 'ALL')) == 2
        finally:
            self._clean()

    def test_eerste_ronde_kijkt_naar_de_nieuwste_vijftig_en_vervolgt_daarna(self, app, monkeypatch):
        def bericht(i):
            return _raw(onderwerp=f'm{i}', bijlagen=[(f'{i}.pdf', _pdf(b'%d' % i))])
        berichten = {i: bericht(i) for i in range(1, 61)}
        self._postvak(monkeypatch, berichten)
        self._seed()
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['berichten'] == 50 and uitkomst['nieuw'] == 50
            assert srv._read_json('inkoop_inbox')[0]['onderwerp'] == 'm11'  # 1–10 blijven buiten beeld
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 60
            # Komt er meer bij dan in één ronde past, dan verdwijnt er niets: de rest volgt.
            berichten.update({i: bericht(i) for i in range(61, 121)})
            assert srv._inbox_tick(force=True)['berichten'] == 50
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 110
            assert srv._inbox_tick(force=True)['berichten'] == 10
            assert len(srv._read_json('inkoop_inbox')) == 110
        finally:
            self._clean()

    def test_volle_lijst_houdt_de_rest_in_het_postvak(self, app, monkeypatch):
        # Wie het adres kent kan anders schijf en lijst blijven volgooien.
        monkeypatch.setattr(srv, 'INBOX_MAX_OPEN', 3)
        srv._write_json('inkoop_inbox', [{'id': i, 'status': 'nieuw', 'sha256': f'oud{i}'} for i in (1, 2)]
                        + [{'id': 3, 'status': 'genegeerd', 'sha256': 'oud3'}])   # afgehandeld telt niet mee
        berichten = {i: _raw(onderwerp=f'm{i}', bijlagen=[(f'{i}.pdf', _pdf(b'%d' % i))]) for i in (1, 2, 3)}
        self._postvak(monkeypatch, berichten)
        self._seed()
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['ok'] is False and uitkomst['fout'] == {'code': 'vol'} and uitkomst['nieuw'] == 1
            st = srv._read_json('inkoop_inbox_status')
            assert st['laatste_uid'] == 1 and st['fout'] == {'code': 'vol'}
            # Zodra er iets verwerkt is gaat het verder waar het bleef — niets gemist.
            items = srv._read_json('inkoop_inbox')
            srv._write_json('inkoop_inbox', [dict(i, status='verwerkt') for i in items])
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['ok'] is True and uitkomst['nieuw'] == 2
            assert [i.get('onderwerp') for i in srv._read_json('inkoop_inbox')][-3:] == ['m1', 'm2', 'm3']
        finally:
            self._clean()

    def test_te_groot_bericht_wordt_niet_binnengehaald(self, app, monkeypatch):
        monkeypatch.setattr(srv, 'INBOX_MAX_MAIL_BYTES', 300)
        client = self._postvak(monkeypatch, {1: _raw(onderwerp='Enorm', bijlagen=[('a.pdf', _pdf(b'x' * 2000))])})
        self._seed()
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['nieuw'] == 0 and uitkomst['overgeslagen'] == 1
            o = srv._read_json('inkoop_inbox_status')['overgeslagen'][0]
            assert (o['reden'], o['onderwerp'], o['van']) == ('te_groot', 'Enorm', 'jan@brouwerij.nl')
            assert not any('BODY.PEEK[]' in str(a) for a in client.aanroepen)
        finally:
            self._clean()

    def test_onbekende_grootte_haalt_nooit_meer_dan_het_plafond_binnen(self, app, monkeypatch):
        # Meldt de server geen (bruikbare) RFC822.SIZE, dan mag het plafond niet vervallen: de
        # FETCH is gedeeltelijk (`<0.plafond+1>`), dus een enorm bericht komt nooit heel in het geheugen.
        monkeypatch.setattr(srv, 'INBOX_MAX_MAIL_BYTES', 1500)
        klein = _raw(onderwerp='Klein', bijlagen=[('k.pdf', _pdf(b'klein'))])
        assert len(klein) < 1500
        client = self._postvak(monkeypatch, {
            1: klein,
            2: _raw(onderwerp='Enorm', bijlagen=[('e.pdf', _pdf(b'x' * 20000))]),
        }, zonder_grootte=True)
        self._seed()
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['nieuw'] == 1 and uitkomst['overgeslagen'] == 1
            assert [i['onderwerp'] for i in srv._read_json('inkoop_inbox')] == ['Klein']
            o = srv._read_json('inkoop_inbox_status')['overgeslagen'][0]
            assert (o['reden'], o['onderwerp']) == ('te_groot', 'Enorm')
            haalt = [a[3] for a in client.aanroepen if a[:2] == ('uid', 'FETCH') and 'BODY.PEEK[]' in a[3]]
            assert haalt == ['(BODY.PEEK[]<0.1501>)'] * 2       # nooit een onbegrensde FETCH
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 2
        finally:
            self._clean()

    def test_fout_bewaart_waterlijn_en_geeft_een_code(self, app, monkeypatch):
        berichten = {1: _raw(onderwerp='Een', bijlagen=[('1.pdf', _pdf(b'1'))])}
        self._postvak(monkeypatch, berichten)
        self._seed()
        try:
            assert srv._inbox_tick(force=True)['ok'] is True
            gelukt = srv._read_json('inkoop_inbox_status')['laatst_gelukt']

            def stuk(creds, timeout=0):
                raise srv.InboxFout('verbinding', 'dns')
            monkeypatch.setattr(srv, '_inbox_verbind', stuk)
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['ok'] is False and uitkomst['fout'] == {'code': 'verbinding', 'oorzaak': 'dns'}
            st = srv._read_json('inkoop_inbox_status')
            assert st['fout'] == {'code': 'verbinding', 'oorzaak': 'dns'}
            assert st['laatste_uid'] == 1 and st['laatst_gelukt'] == gelukt
            assert srv._inbox_laatste_fout == 'verbinding'
            assert len(srv._read_json('inkoop_inbox')) == 1
            # herstelt de verbinding, dan is de fout weg
            self._postvak(monkeypatch, berichten)
            assert srv._inbox_tick(force=True)['ok'] is True
            assert srv._read_json('inkoop_inbox_status')['fout'] is None and srv._inbox_laatste_fout is None
        finally:
            self._clean()

    def test_uitval_halverwege_houdt_vast_wat_er_al_is(self, app, monkeypatch):
        berichten = {i: _raw(onderwerp=f'm{i}', bijlagen=[(f'{i}.pdf', _pdf(b'%d' % i))]) for i in (1, 2, 3)}
        client = self._postvak(monkeypatch, berichten, faal_bij_uid=3)
        self._seed()
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['ok'] is False and uitkomst['fout'] == {'code': 'verbinding'}
            assert [i['onderwerp'] for i in srv._read_json('inkoop_inbox')] == ['m1', 'm2']
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 2
            # De volgende ronde gaat door bij bericht 3 — niets dubbel, niets gemist.
            client.faal_bij_uid = None
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['ok'] is True and uitkomst['nieuw'] == 1
            assert [i['onderwerp'] for i in srv._read_json('inkoop_inbox')] == ['m1', 'm2', 'm3']
        finally:
            self._clean()

    def test_ongeldige_mapnaam_wordt_niet_stil_vervangen(self, app, monkeypatch):
        client = self._postvak(monkeypatch, {1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])})
        self._seed(creds={'mailbox': 'Inbox"\r\nA1 DELETE x'})
        try:
            uitkomst = srv._inbox_tick(force=True)
            assert uitkomst['fout'] == {'code': 'map'} and client.aanroepen == []
        finally:
            self._clean()

    def test_interval_en_handmatig(self, app, monkeypatch):
        client = self._postvak(monkeypatch, {})
        self._seed()
        try:
            assert srv._inbox_tick(now=1000.0)['ok'] is True
            assert len(client.verbindingen) == 1
            assert srv._inbox_tick(now=1060.0) is None                     # interval (15 min) nog niet om
            assert srv._inbox_tick(now=1000.0 + 15 * 60 + 1) is not None   # nu wel
            assert len(client.verbindingen) == 2
            laatste = srv._inbox_laatste_poging
            # "Nu ophalen": niet vaker dan eens per tien seconden
            uitkomst = srv._inbox_tick(now=laatste + 3, force=True, handmatig=True)
            assert uitkomst == {'ok': False, 'fout': {'code': 'te_snel'}}
            assert len(client.verbindingen) == 2
            uitkomst = srv._inbox_tick(now=laatste + 11, force=True, handmatig=True)
            assert uitkomst['ok'] is True and len(client.verbindingen) == 3
            assert srv._read_json('inkoop_inbox_status')['handmatig'] is True
        finally:
            self._clean()

    def test_opnieuw_doorlopen_laat_de_waterlijn_los(self, app, monkeypatch):
        # Achter de waterlijn komt een bericht nooit terug: ook niet nadat het afzenderfilter is
        # verruimd. "Opnieuw doorlopen" bekijkt de nieuwste berichten weer; wat al in de lijst
        # staat (op SHA-256) komt er niet dubbel bij.
        berichten = {
            1: _raw(onderwerp='Van Piet', van='Piet <piet@ander.nl>', bijlagen=[('p.pdf', _pdf(b'P'))]),
            2: _raw(onderwerp='Van Jan', bijlagen=[('j.pdf', _pdf(b'J'))]),
        }
        client = self._postvak(monkeypatch, berichten)
        self._seed(creds={'afzenders': ['@brouwerij.nl']})
        try:
            assert srv._inbox_tick(force=True)['nieuw'] == 1              # Piet valt buiten het filter
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 2
            self._seed(creds={'afzenders': []})
            assert srv._inbox_tick(force=True)['berichten'] == 0          # de waterlijn houdt hem buiten beeld
            uitkomst = srv._inbox_tick(force=True, opnieuw=True)
            assert (uitkomst['berichten'], uitkomst['nieuw'], uitkomst['dubbel']) == (2, 1, 1)
            assert sorted(i['onderwerp'] for i in srv._read_json('inkoop_inbox')) == ['Van Jan', 'Van Piet']
            assert client.aanroepen.count(('uid', 'SEARCH', 'ALL')) == 2   # de eerste ronde en deze
            # Daarna weer gewoon vanaf de waterlijn.
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 2
            assert srv._inbox_tick(force=True)['berichten'] == 0
        finally:
            self._clean()

    def test_uit_of_onvolledig_doet_niets(self, app, monkeypatch):
        client = self._postvak(monkeypatch, {1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])})
        try:
            assert srv._inbox_tick(force=True) is None                     # niets ingesteld
            for creds in ({'enabled': False}, {'host': ''}, {'username': ''}, {'port': 0}):
                self._seed(creds=creds)
                assert srv._inbox_tick(force=True) is None, creds
            assert client.verbindingen == [] and srv._read_json('inkoop_inbox') is None
        finally:
            self._clean()

    def test_twee_rondes_tegelijk_kan_niet(self, app, monkeypatch):
        client = self._postvak(monkeypatch, {})
        self._seed()
        srv._inbox_lock.acquire()
        try:
            assert srv._inbox_tick(force=True) == {'ok': False, 'fout': {'code': 'bezig'}}
            assert client.verbindingen == []
        finally:
            srv._inbox_lock.release()
            self._clean()

    def test_zonder_notify_geen_melding_maar_wel_import(self, app, monkeypatch):
        meldingen = []
        monkeypatch.setattr(srv, '_ha_notify', lambda s, t, m: (meldingen.append(1) or True))
        self._postvak(monkeypatch, {1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])})
        self._seed(notif=False)
        try:
            assert srv._inbox_tick(force=True)['nieuw'] == 1 and meldingen == []
        finally:
            self._clean()

    # ── endpoints ──────────────────────────────────────────────────────────
    def test_endpoint_test_verbinding(self, app, monkeypatch):
        gezien = []
        client = _NepImap({1: b'x', 2: b'y', 3: b'z'})

        def verbind(creds, timeout=0):
            gezien.append(creds)
            if creds['password'] == 'fout':
                raise srv.InboxFout('login')
            return client
        monkeypatch.setattr(srv, '_inbox_verbind', verbind)
        try:
            status, body, _ = req(app, 'POST', '/api/inbox/test', body=self.CREDS)
            assert status == 200 and body == {'ok': True, 'berichten': 3, 'mailbox': 'INBOX'}
            assert client.uitgelogd and ('select', '"INBOX"', True) in client.aanroepen
            status, body, _ = req(app, 'POST', '/api/inbox/test', body=dict(self.CREDS, password='fout'))
            assert status == 200 and body == {'ok': False, 'fout': {'code': 'login'}}
            status, body, _ = req(app, 'POST', '/api/inbox/test', body=dict(self.CREDS, mailbox='a"b'))
            assert body == {'ok': False, 'fout': {'code': 'map'}}
            assert req(app, 'POST', '/api/inbox/test', body=dict(self.CREDS, host=''))[0] == 400
            assert req(app, 'POST', '/api/inbox/test', body=b'[1]')[0] == 400
            assert req(app, 'POST', '/api/inbox/test', body=b'geen json')[0] == 400
            # Niets opgeslagen en niets opgehaald.
            assert srv._read_json('imap_creds') is None and srv._read_json('inkoop_inbox') is None
        finally:
            self._clean()

    def test_endpoint_test_vult_geheim_niet_in_bij_ander_adres(self, app, monkeypatch):
        gezien = []
        monkeypatch.setattr(srv, '_inbox_verbind',
                            lambda creds, timeout=0: (gezien.append(creds) or _NepImap({})))
        try:
            assert req(app, 'POST', '/api/data/imap_creds', body=self.CREDS)[0] == 200
            sentinel = dict(self.CREDS, password='__SECRET__')
            # Zelfde adres: het opgeslagen wachtwoord gaat mee, de browser kent het niet.
            assert req(app, 'POST', '/api/inbox/test', body=sentinel)[1]['ok'] is True
            assert gezien[-1]['password'] == 'geheim'
            for wijziging in ({'host': 'evil.example'}, {'port': 143}, {'username': 'ander'},
                              {'security': 'none'}):
                status, body, _ = req(app, 'POST', '/api/inbox/test', body=dict(sentinel, **wijziging))
                assert status == 400 and body['error'] == 'secret_opnieuw_invoeren', wijziging
            assert len(gezien) == 1
        finally:
            self._clean()

    def test_endpoint_nu_ophalen(self, app, monkeypatch):
        self._postvak(monkeypatch, {1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])})
        try:
            status, body, _ = req(app, 'POST', '/api/inbox/ophalen', body={})
            assert status == 409 and body == {'ok': False, 'fout': {'code': 'uit'}}
            self._seed()
            status, body, _ = req(app, 'POST', '/api/inbox/ophalen', body={})
            assert status == 200 and body['ok'] is True and body['nieuw'] == 1
            # meteen nog eens: de knop kan dubbel geklikt zijn
            status, body, _ = req(app, 'POST', '/api/inbox/ophalen', body={})
            assert status == 200 and body['fout'] == {'code': 'te_snel'}
        finally:
            self._clean()

    def test_endpoint_opnieuw_doorlopen(self, app, monkeypatch):
        client = self._postvak(monkeypatch, {1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])})
        self._seed()
        try:
            assert req(app, 'POST', '/api/inbox/ophalen', body={})[1]['nieuw'] == 1
            srv._inbox_laatste_poging = 0.0
            assert client.aanroepen.count(('uid', 'SEARCH', 'ALL')) == 1
            # Alleen een echte `true` laat de waterlijn los.
            for niet in ({'opnieuw': 'ja'}, {'opnieuw': 1}, {'opnieuw': False}, []):
                srv._inbox_laatste_poging = 0.0
                assert req(app, 'POST', '/api/inbox/ophalen', body=niet)[0] == 200
            assert client.aanroepen.count(('uid', 'SEARCH', 'ALL')) == 1
            srv._inbox_laatste_poging = 0.0
            status, body, _ = req(app, 'POST', '/api/inbox/ophalen', body={'opnieuw': True})
            assert status == 200 and body['ok'] is True and body['berichten'] == 1 and body['dubbel'] == 1
            assert client.aanroepen.count(('uid', 'SEARCH', 'ALL')) == 2
            assert req(app, 'POST', '/api/inbox/ophalen', body=b'geen json')[0] == 400
            regels = []
            for f in sorted(srv.AUDIT_DIR.glob('audit_*.jsonl')):
                regels += [json.loads(r) for r in f.read_text().splitlines() if r.strip()]
            assert any(r.get('actie') == 'inbox_ophalen' and r.get('opnieuw') is True for r in regels)
        finally:
            self._clean()

    def test_terugzetten_van_de_lijst_geeft_de_waterlijn_vrij(self, app, monkeypatch):
        # De lijst gaat uit een backup terug naar een eerdere stand; berichten die er sindsdien
        # in kwamen liggen achter de waterlijn en zouden nooit meer binnenkomen.
        eerste = _raw(onderwerp='Eerste', bijlagen=[('1.pdf', _pdf(b'1'))])
        tweede = _raw(onderwerp='Tweede', bijlagen=[('2.pdf', _pdf(b'2'))])
        berichten = {1: eerste}
        self._postvak(monkeypatch, berichten)
        self._seed()
        try:
            assert srv._inbox_tick(force=True)['nieuw'] == 1
            datum = req(app, 'POST', '/api/backups/trigger', body={})[1]['date']
            berichten[2] = tweede
            assert srv._inbox_tick(force=True)['nieuw'] == 1
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == 2
            status, body, _ = req(app, 'POST', '/api/backups/restore', body={'date': datum, 'key': 'inkoop_inbox'})
            assert status == 200 and body['count'] == 1
            st = srv._read_json('inkoop_inbox_status')
            assert st['laatste_uid'] is None and st['mailbox'] == 'INBOX' and st['uidvalidity'] == 1000
            # De eerstvolgende ronde bekijkt de berichten opnieuw; wat er nog staat komt niet dubbel.
            uitkomst = srv._inbox_tick(force=True)
            assert (uitkomst['berichten'], uitkomst['nieuw'], uitkomst['dubbel']) == (2, 1, 1)
            assert sorted(i['onderwerp'] for i in srv._read_json('inkoop_inbox')) == ['Eerste', 'Tweede']
            # Een andere key terugzetten laat de waterlijn ongemoeid.
            srv._inbox_laatste_poging = 0.0
            waterlijn = srv._read_json('inkoop_inbox_status')['laatste_uid']
            req(app, 'POST', '/api/data/water_addities', body=[{'id': 7}])
            datum2 = req(app, 'POST', '/api/backups/trigger', body={})[1]['date']
            assert req(app, 'POST', '/api/backups/restore', body={'date': datum2, 'key': 'water_addities'})[0] == 200
            assert srv._read_json('inkoop_inbox_status')['laatste_uid'] == waterlijn == 2
        finally:
            self._clean()

    def test_rollen(self, app, monkeypatch):
        self._postvak(monkeypatch, {1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])})
        admin = {'X-Remote-User-Name': 'admin'}
        rollen = {'gebruikers': {'admin': 'beheer', 'kees': 'alleen_lezen', 'piet': 'productie',
                                 'fien': 'boekhouding'}}
        assert req(app, 'POST', '/api/data/gebruikers_rollen', body=rollen, headers=admin)[0] == 200
        try:
            self._seed()
            kop = lambda naam: {'X-Remote-User-Name': naam}  # noqa: E731
            # De verbindingstest en de instellingen zijn beheer-only.
            for naam in ('kees', 'piet', 'fien'):
                assert req(app, 'POST', '/api/inbox/test', body=self.CREDS, headers=kop(naam))[0] == 403, naam
                assert req(app, 'POST', '/api/data/imap_creds', body={}, headers=kop(naam))[0] == 403, naam
                assert req(app, 'POST', '/api/data/inkoop_inbox_status', body={}, headers=kop(naam))[0] == 403, naam
            assert req(app, 'POST', '/api/inbox/test', body=self.CREDS, headers=admin)[0] == 200
            # Nu ophalen en de lijst bijwerken hoort bij de boekhouding.
            for naam in ('kees', 'piet'):
                assert req(app, 'POST', '/api/inbox/ophalen', body={}, headers=kop(naam))[0] == 403, naam
                assert req(app, 'POST', '/api/data/inkoop_inbox', body=[], headers=kop(naam))[0] == 403, naam
            srv._inbox_laatste_poging = 0.0
            status, body, _ = req(app, 'POST', '/api/inbox/ophalen', body={}, headers=kop('fien'))
            assert status == 200 and body['nieuw'] == 1
            assert req(app, 'POST', '/api/data/inkoop_inbox', body=srv._read_json('inkoop_inbox'),
                       headers=kop('fien'))[0] == 200
            # Iedereen mag de lijst en de stand lezen.
            for naam in ('kees', 'piet', 'fien'):
                assert req(app, 'GET', '/api/data/inkoop_inbox', headers=kop(naam))[0] == 200
                assert req(app, 'GET', '/api/data/inkoop_inbox_status', headers=kop(naam))[0] == 200
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={}, headers=admin)[0] == 200
            self._clean()

    def test_sleutels_zijn_geregistreerd(self, app):
        assert srv._KEY_TYPES['inkoop_inbox'] == 'array'
        assert srv._KEY_TYPES['inkoop_inbox_status'] == 'object' and srv._KEY_TYPES['imap_creds'] == 'object'
        assert srv._SECURE_FIELDS['imap_creds'] == ('password',)
        assert 'imap_creds' in srv._SECRET_BESTEMMING and 'inkoop_inbox_status' in srv._NIET_TERUGZETBAAR
        assert req(app, 'POST', '/api/data/inkoop_inbox', body={})[0] == 422
        assert req(app, 'POST', '/api/data/imap_creds', body=[])[0] == 422
        # het wachtwoord gaat nooit terug naar de browser
        try:
            assert req(app, 'POST', '/api/data/imap_creds', body=self.CREDS)[0] == 200
            _, body, _ = req(app, 'GET', '/api/data/imap_creds')
            assert body['password'] == '__SECRET__' and body['host'] == 'imap.example'
            assert req(app, 'POST', '/api/data/imap_creds', body=body)[0] == 200
            assert srv._read_json('imap_creds')['password'] == 'geheim'
            assert req(app, 'POST', '/api/data/imap_creds', body=dict(body, host='evil.example'))[0] == 400
            assert 'geheim' not in json.dumps(req(app, 'GET', '/api/bulk')[1])
        finally:
            self._clean()

    def test_bijlage_van_een_inbox_item_gaat_niet_weg(self, app):
        pdf = _pdf(b'W')
        sha = hashlib.sha256(pdf).hexdigest()
        try:
            naam = srv._inbox_bewaar_pdf(sha, pdf)
            srv._write_json('inkoop_inbox', [{'id': 1, 'status': 'nieuw', 'sha256': sha,
                                              'bijlage': {'naam': 'w.pdf', 'bestand': naam}}])
            status, body, _ = req(app, 'POST', f'/api/delete_upload/{naam}', body={})
            assert status == 409 and body['key'] == 'inkoop_inbox'
            assert (srv.UPLOAD_DIR / naam).exists()
            srv._write_json('inkoop_inbox', [])
            assert req(app, 'POST', f'/api/delete_upload/{naam}', body={})[0] == 200
        finally:
            self._clean()

    def test_wachtwoord_staat_versleuteld_in_de_serverbackup(self, app, tmp_path, monkeypatch):
        offsite = tmp_path / 'backup' / 'brewadmin'
        offsite.mkdir(parents=True)
        monkeypatch.setattr(srv, 'OFFSITE_BACKUP_DIR', offsite)
        self._seed(creds={'password': 'IMAP_GEHEIM_4711'})
        srv._write_json('inkoop_inbox', [{'id': 1, 'status': 'nieuw', 'sha256': 'x', 'bijlage': {'naam': 'a.pdf', 'bestand': 'inbox_a.pdf'}}])
        try:
            dest = srv.BACKUP_DIR / srv._run_backup()
            geheim = b'IMAP_GEHEIM_4711'
            assert geheim not in (dest / 'imap_creds.json').read_bytes()
            assert geheim not in (dest / srv.DB_NAAM).read_bytes()
            assert srv._is_versleuteld(json.loads((dest / 'imap_creds.json').read_text()))
            # De wachtrij zelf hoort er wél in: dat is administratie, geen geheim.
            assert json.loads((dest / 'inkoop_inbox.json').read_text())[0]['id'] == 1
        finally:
            self._clean()

    def test_health_toont_de_controle(self, app):
        srv._inbox_laatste_check = 1_757_500_000.0
        srv._inbox_laatste_fout = 'login'
        try:
            status, body, _ = req(app, 'GET', '/api/health')
            assert status == 200
            assert body['inkoop_inbox']['laatste_fout'] == 'login'
            assert body['inkoop_inbox']['laatste_check'].startswith('2025-09-10')
        finally:
            self._clean()


class _MiniImapServer:
    """Een piepkleine echte IMAP-server (alleen wat de ophaler gebruikt) op een
    efemere poort, zodat `imaplib` zelf de antwoorden leest en de aannames
    over zijn API kloppen. Houdt bij welke commando's binnenkwamen."""

    def __init__(self, berichten, gebruiker='facturen@brouwerij.nl', wachtwoord='geheim',
                 uidvalidity=1234, mappen=('INBOX',), banner=b'* OK IMAP4rev1 klaar\r\n'):
        self.berichten = berichten
        self.commandos = []
        self.gekozen_mappen = []   # de SELECT/EXAMINE-argumenten zoals de server ze ontving
        buiten = self

        class Handler(socketserver.StreamRequestHandler):
            def handle(self):
                self.wfile.write(banner)
                for regel in self.rfile:
                    tag, _, rest = regel.rstrip(b'\r\n').decode('utf-8', 'replace').partition(' ')
                    cmd, _, arg = rest.partition(' ')
                    cmd = cmd.upper()
                    sub, _, arg2 = arg.partition(' ')
                    buiten.commandos.append(f'{cmd} {sub.upper()}' if cmd == 'UID' else cmd)
                    if cmd == 'CAPABILITY':
                        self.wfile.write(b'* CAPABILITY IMAP4rev1\r\n' + tag.encode() + b' OK klaar\r\n')
                    elif cmd == 'LOGIN':
                        # Twee IMAP-strings (gequote of kaal); \\ en \" zijn escapes.
                        delen = [re.sub(r'\\(.)', r'\1', q if q or not k else k)
                                 for q, k in re.findall(r'"((?:[^"\\]|\\.)*)"|(\S+)', arg)]
                        if len(delen) == 2 and delen[0] == gebruiker and delen[1] == wachtwoord:
                            self.wfile.write(tag.encode() + b' OK ingelogd\r\n')
                        else:
                            self.wfile.write(tag.encode() + b' NO [AUTHENTICATIONFAILED] Invalid credentials\r\n')
                    elif cmd in ('SELECT', 'EXAMINE'):
                        buiten.gekozen_mappen.append(arg)
                        if arg.strip('"') in mappen:
                            self.wfile.write(
                                b'* %d EXISTS\r\n* OK [UIDVALIDITY %d] UIDs geldig\r\n' % (len(berichten), uidvalidity)
                                + tag.encode() + b' OK [READ-ONLY] klaar\r\n')
                        else:
                            self.wfile.write(tag.encode() + b' NO bestaat niet\r\n')
                    elif cmd == 'UID' and sub.upper() == 'SEARCH':
                        alle = sorted(berichten)
                        if arg2 == 'ALL':
                            uids = alle
                        else:  # 'UID n:*' — geeft altijd minstens het laatste bericht
                            laagste = int(arg2.split()[1].split(':')[0])
                            uids = [u for u in alle if u >= laagste] or alle[-1:]
                        self.wfile.write(b'* SEARCH ' + b' '.join(str(u).encode() for u in uids)
                                         + b'\r\n' + tag.encode() + b' OK klaar\r\n')
                    elif cmd == 'UID' and sub.upper() == 'FETCH':
                        nr, _, wat = arg2.partition(' ')
                        raw = berichten.get(int(nr))
                        if raw is None:
                            self.wfile.write(tag.encode() + b' OK klaar\r\n')
                        elif 'RFC822.SIZE' in wat:
                            self.wfile.write(b'* 1 FETCH (UID %s RFC822.SIZE %d)\r\n' % (nr.encode(), len(raw))
                                             + tag.encode() + b' OK klaar\r\n')
                        else:
                            if 'HEADER.FIELDS' in wat:
                                raw = raw.split(b'\r\n\r\n', 1)[0] + b'\r\n\r\n'
                            deel = re.search(r'<0\.(\d+)>', wat)
                            label = b'BODY[]'
                            if deel:
                                raw = raw[:int(deel.group(1))]
                                label = b'BODY[]<0>'
                            self.wfile.write(b'* 1 FETCH (UID %s %s {%d}\r\n' % (nr.encode(), label, len(raw))
                                             + raw + b')\r\n' + tag.encode() + b' OK klaar\r\n')
                    elif cmd == 'LOGOUT':
                        self.wfile.write(b'* BYE tot ziens\r\n' + tag.encode() + b' OK klaar\r\n')
                        return
                    else:
                        self.wfile.write(tag.encode() + b' BAD onbekend commando\r\n')

        class Server(socketserver.ThreadingTCPServer):
            allow_reuse_address = True
            daemon_threads = True

        self._server = Server(('127.0.0.1', 0), Handler)
        self.port = self._server.server_address[1]

    def __enter__(self):
        threading.Thread(target=self._server.serve_forever, daemon=True).start()
        return self

    def __exit__(self, *exc):
        self._server.shutdown()
        self._server.server_close()


class TestInkoopInboxEchteImap(_InboxBasis):
    """Dezelfde ophaler, nu tegen een echte (mini-)IMAP-server met de echte
    imaplib: vangt aannames over de API van imaplib die een nepclient verbergt."""

    @classmethod
    def _adres(cls, server, **extra):
        return dict(cls.CREDS, host='127.0.0.1', port=server.port, security='none', **extra)

    def test_ronde_tegen_een_echte_server(self, app):
        pdf = _pdf(b'echt')
        berichten = {7: _raw(onderwerp='Factuur echt', bijlagen=[('echt.pdf', pdf)]), 8: _raw(onderwerp='Praat')}
        with _MiniImapServer(berichten, uidvalidity=99) as server:
            self._seed(creds=self._adres(server))
            try:
                uitkomst = srv._inbox_tick(force=True)
                assert uitkomst == {'ok': True, 'fout': None, 'berichten': 2, 'nieuw': 1, 'dubbel': 0,
                                    'overgeslagen': 1}
                item = srv._read_json('inkoop_inbox')[0]
                assert item['onderwerp'] == 'Factuur echt' and item['van'] == 'jan@brouwerij.nl'
                assert (srv.UPLOAD_DIR / item['bijlage']['bestand']).read_bytes() == pdf
                st = srv._read_json('inkoop_inbox_status')
                assert (st['laatste_uid'], st['uidvalidity'], st['mailbox']) == (8, 99, 'INBOX')
                # Tweede ronde: `UID 9:*` geeft het laatste bericht terug, de waterlijn houdt het eruit.
                assert srv._inbox_tick(force=True)['berichten'] == 0
                berichten[9] = _raw(onderwerp='Nog een', bijlagen=[('nog.pdf', _pdf(b'nog'))])
                assert srv._inbox_tick(force=True)['nieuw'] == 1
                # Alleen lezen: geen SELECT, STORE, COPY of EXPUNGE — en netjes uitgelogd.
                assert set(server.commandos) <= {'CAPABILITY', 'LOGIN', 'EXAMINE', 'UID SEARCH',
                                                 'UID FETCH', 'LOGOUT'}
                assert server.commandos.count('LOGOUT') == 3
            finally:
                self._clean()

    def test_gebruikersnaam_met_spatie_backslash_en_aanhalingsteken(self, app):
        # imaplib quote alleen het wachtwoord; de gebruikersnaam quoten we zelf (`DOMEIN\\jan`).
        naam = 'DOMEIN\\jan "x"'
        with _MiniImapServer({1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])}, gebruiker=naam) as server:
            try:
                self._seed(creds=self._adres(server, username=naam))
                uitkomst = srv._inbox_tick(force=True)
                assert uitkomst['ok'] is True and uitkomst['nieuw'] == 1
                self._seed(creds=self._adres(server, username='DOMEIN\\ander'))
                assert srv._inbox_tick(force=True)['fout'] == {'code': 'login'}
            finally:
                self._clean()

    def test_mapnaam_met_niet_ascii_en_haken_tegen_een_echte_server(self, app):
        mappen = ('Facturen &AOs-', '[Gmail]/Alle berichten')
        with _MiniImapServer({3: _raw(onderwerp='In de map', bijlagen=[('a.pdf', _pdf(b'a'))])},
                             mappen=mappen) as server:
            try:
                self._seed(creds=self._adres(server, mailbox='Facturen ë'))
                assert srv._inbox_tick(force=True)['nieuw'] == 1
                assert server.gekozen_mappen[-1] == '"Facturen &AOs-"'
                self._seed(creds=self._adres(server, mailbox='[Gmail]/Alle berichten'))
                assert srv._inbox_tick(force=True)['ok'] is True
                assert server.gekozen_mappen[-1] == '"[Gmail]/Alle berichten"'
                # Zo staat hij ook in de status: een andere map begint met een eigen waterlijn.
                assert srv._read_json('inkoop_inbox_status')['mailbox'] == '[Gmail]/Alle berichten'
                # De verbindingstest spreekt dezelfde taal.
                assert req(app, 'POST', '/api/inbox/test', body=self._adres(server, mailbox='Facturen ë')
                           )[1] == {'ok': True, 'berichten': 1, 'mailbox': 'Facturen ë'}
            finally:
                self._clean()

    def test_gedeeltelijke_fetch_bij_een_te_groot_bericht_tegen_een_echte_server(self, app, monkeypatch):
        # De server meldt geen bruikbare grootte (de helper geeft None): imaplib leest dan
        # hooguit het plafond + 1 byte van het bericht, dat als te groot wordt overgeslagen.
        monkeypatch.setattr(srv, 'INBOX_MAX_MAIL_BYTES', 1500)
        monkeypatch.setattr(srv, '_inbox_grootte', lambda client, uid: None)
        berichten = {1: _raw(onderwerp='Klein', bijlagen=[('k.pdf', _pdf(b'klein'))]),
                     2: _raw(onderwerp='Enorm', bijlagen=[('e.pdf', _pdf(b'x' * 50000))])}
        with _MiniImapServer(berichten) as server:
            try:
                self._seed(creds=self._adres(server))
                uitkomst = srv._inbox_tick(force=True)
                assert uitkomst['ok'] is True and uitkomst['nieuw'] == 1 and uitkomst['overgeslagen'] == 1
                assert [i['onderwerp'] for i in srv._read_json('inkoop_inbox')] == ['Klein']
                assert srv._read_json('inkoop_inbox_status')['overgeslagen'][0]['reden'] == 'te_groot'
            finally:
                self._clean()

    def test_fouten_tegen_een_echte_server(self, app):
        with _MiniImapServer({1: _raw(bijlagen=[('a.pdf', _pdf(b'a'))])}) as server:
            try:
                self._seed(creds=self._adres(server, password='verkeerd'))
                assert srv._inbox_tick(force=True)['fout'] == {'code': 'login'}
                self._seed(creds=self._adres(server, mailbox='Bestaat niet'))
                assert srv._inbox_tick(force=True)['fout'] == {'code': 'map'}
                assert srv._read_json('inkoop_inbox') is None
                # De verbindingstest zegt hetzelfde, zonder iets op te slaan.
                assert req(app, 'POST', '/api/inbox/test', body=self._adres(server, password='verkeerd')
                           )[1] == {'ok': False, 'fout': {'code': 'login'}}
                assert req(app, 'POST', '/api/inbox/test', body=self._adres(server, password='geheim')
                           )[1] == {'ok': True, 'berichten': 1, 'mailbox': 'INBOX'}
            finally:
                self._clean()

    def test_geen_imap_server_of_niets_op_die_poort(self, app):
        with _MiniImapServer({}, banner=b'220 smtp.example ESMTP klaar\r\n') as server:
            try:
                self._seed(creds=self._adres(server))
                assert srv._inbox_tick(force=True)['fout'] == {'code': 'protocol'}   # verkeerde poort
            finally:
                self._clean()
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            dicht = s.getsockname()[1]
        try:
            self._seed(creds={'host': '127.0.0.1', 'port': dicht, 'security': 'none'})
            assert srv._inbox_tick(force=True)['fout'] == {'code': 'verbinding', 'oorzaak': 'geweigerd'}
        finally:
            self._clean()


class TestLoginHuisstijl:
    def test_standaard_en_leesbare_knoptekst(self):
        assert srv._LOGIN_ACCENT_STANDAARD == '#b45309'
        assert srv._LOGIN_ACHTERGROND_STANDAARD == '#1c1917'
        # Inkt op amber (wit zou 2:1 zijn), wit op een donker accent.
        assert srv._tekst_op_kleur('#eba640') == '#151311'
        assert srv._tekst_op_kleur('#b45309') == '#ffffff'
        assert srv._tekst_op_kleur('#336699') == '#ffffff'
        assert srv._tekst_op_kleur('kapot') == '#ffffff'

    def test_pagina_gebruikt_de_knoptekstkleur(self, monkeypatch):
        monkeypatch.setattr(srv, '_read_json', lambda key, default=None: {} if key == 'login_instellingen' else default)
        pagina = srv._login_pagina().decode('utf-8')
        assert 'background:#b45309;color:#ffffff' in pagina
        # Een licht accent (Craftery-amber) krijgt inkt op de knop.
        monkeypatch.setattr(srv, '_read_json', lambda key, default=None: {'accent': '#eba640'} if key == 'login_instellingen' else default)
        assert 'background:#eba640;color:#151311' in srv._login_pagina().decode('utf-8')
        assert '__KNOPTEKST__' not in pagina



# ── Brewfather-doorgang ──────────────────────────────────────────────────────

class _NepBrewfather(http.server.BaseHTTPRequestHandler):
    """Een mini-Brewfather: legt elk verzoek vast en antwoordt volgens
    `antwoord` (status, body, extra koppen)."""
    verzoeken: list = []
    antwoord = (200, b'{}', {})

    def _behandel(self):
        lengte = int(self.headers.get('Content-Length') or 0)
        body = self.rfile.read(lengte) if lengte else b''
        type(self).verzoeken.append((self.command, self.path, body))
        status, data, koppen = type(self).antwoord
        self.send_response(status)
        for k, v in koppen.items():
            self.send_header(k, v)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_PATCH = _behandel

    def log_message(self, *_):
        pass


class TestBrewfatherDoorgang:
    """De PATCH-doorgang liet elk subpad door voor elke schrijvende rol, en
    elke fout van Brewfather werd een lege `{}` zonder Retry-After (ERP S4)."""

    @pytest.fixture()
    def nep(self, app, monkeypatch):
        httpd = http.server.HTTPServer(('127.0.0.1', 0), _NepBrewfather)
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        _NepBrewfather.verzoeken = []
        _NepBrewfather.antwoord = (200, b'{"ok": true}', {})
        monkeypatch.setattr(srv, 'BF_API_BASE', f'http://127.0.0.1:{httpd.server_address[1]}/v2')
        monkeypatch.setattr(srv, '_load_bf_creds', lambda: ('uid', 'sleutel'))
        # Alles wat kan aan; de tests van de richting zetten hun eigen keuze.
        _NepBrewfather.richting = {'recepten': 'lezen', 'ingredienten': 'lezen', 'voorraad': 'schrijven',
                                   'batch_status': 'schrijven', 'batch_metingen': 'schrijven'}
        monkeypatch.setattr(srv, '_load_bf_richting', lambda: dict(_NepBrewfather.richting))
        yield _NepBrewfather
        httpd.shutdown()

    # pure helpers
    def test_alleen_voorraad_van_een_ingredient(self):
        ok = srv._bf_patch_toegestaan
        assert ok('inventory/hops/abc123', {'inventory': 12.5})
        assert ok('inventory/fermentables/A-b_9', {'inventory_adjust': -4})
        assert ok('inventory/miscs/x', {'inventory': 0})
        assert ok('inventory/yeasts/x', {'inventory': 2, 'inventory_adjust': 1})
        assert not ok('recipes/abc', {'inventory': 1})
        assert not ok('inventory/hops', {'inventory': 1})
        assert not ok('inventory/hops/abc?x=1', {'inventory': 1})
        assert not ok('inventory/hops/../batches/abc', {'inventory': 1})
        assert not ok('inventory/water/abc', {'inventory': 1})
        assert not ok('inventory/hops/abc', {'inventory': 1, 'name': 'x'})
        assert not ok('inventory/hops/abc', {})
        assert not ok('inventory/hops/abc', [])
        assert not ok('inventory/hops/abc', {'inventory': '12'})
        assert not ok('inventory/hops/abc', {'inventory': True})
        assert not ok('inventory/hops/abc', {'inventory': None})

    def test_batch_alleen_status_en_meetwaarden(self):
        ok = srv._bf_patch_toegestaan
        assert ok('batches/abc', {'status': 'Fermenting'})
        assert ok('batches/abc', {'status': 'Completed', 'measuredOg': 1.05, 'measuredFg': 1.01,
                                  'measuredBatchSize': 400, 'measuredBottlingSize': 360.5, 'measuredMashPh': 5.4})
        assert not ok('batches/abc', {'status': 'Klaar'})
        assert not ok('batches/abc', {'measuredOg': None})        # null wist in Brewfather
        assert not ok('batches/abc', {'measuredOg': '1.05'})
        assert not ok('batches/abc', {'notes': 'x'})
        assert not ok('batches/abc', {'recipe': {'name': 'x'}})
        assert not ok('batches/abc/readings', {'status': 'Fermenting'})
        assert not ok('batches', {'status': 'Fermenting'})
        assert not ok('batches/abc', {})

    def test_typescript_kent_dezelfde_batchvelden(self):
        ts = (Path(__file__).resolve().parent.parent / 'src' / 'utils' / 'bfTerugschrijven.ts').read_text()
        velden = re.findall(r"\{ bf: '([A-Za-z]+)'", ts)
        assert tuple(velden) == srv._BF_BATCH_VELDEN
        statussen = re.search(r"BF_STATUSSEN: readonly string\[\] = \[([^\]]+)\]", ts).group(1)
        assert tuple(re.findall(r"'([A-Za-z]+)'", statussen)) == srv._BF_BATCH_STATUSSEN

    # per onderdeel uit / lezen / schrijven (utils/bfRichting.ts)
    def test_richting_standaard_en_ongeldig(self):
        assert srv._bf_richting(None) == srv._BF_RICHTING_STANDAARD
        assert srv._bf_richting({'richting': 'schrijven'}) == srv._BF_RICHTING_STANDAARD
        r = srv._bf_richting({'richting': {'batch_status': 'schrijven', 'recepten': 'schrijven',
                                           'voorraad': 'lezen', 'batch_metingen': 'uit', 'x': 'lezen'}})
        assert r == {'recepten': 'lezen', 'ingredienten': 'lezen', 'voorraad': 'schrijven',
                     'batch_status': 'schrijven', 'batch_metingen': 'uit'}
        for onderdeel, keuzes in srv._BF_RICHTING_KEUZES.items():
            assert srv._BF_RICHTING_STANDAARD[onderdeel] in keuzes

    def test_richting_fout_per_onderdeel(self):
        fout = srv._bf_richting_fout
        alles_uit = {k: 'uit' for k in srv._BF_RICHTING_KEUZES}
        std = dict(srv._BF_RICHTING_STANDAARD)
        assert fout('recipes?complete=true', 'GET', None, std) is None
        assert fout('recipes/abc/versions', 'GET', None, alles_uit) == 'recepten'
        assert fout('inventory/hops?limit=50', 'GET', None, alles_uit) == 'ingredienten'
        assert fout('batches?status=Planning', 'GET', None, alles_uit) == 'batch_status'
        # Koppelen haalt de lijst op: batches lezen mag zodra één kant niet uit staat.
        assert fout('batches?status=Planning', 'GET', None, {**alles_uit, 'batch_metingen': 'schrijven'}) is None
        assert fout('inventory/hops/abc', 'PATCH', {'inventory': 1}, std) is None
        assert fout('inventory/hops/abc', 'PATCH', {'inventory': 1}, alles_uit) == 'voorraad'
        # Standaard lezen = niet schrijven.
        assert fout('batches/b1', 'PATCH', {'status': 'Fermenting'}, std) == 'batch_status'
        assert fout('batches/b1', 'PATCH', {'measuredOg': 1.05}, std) == 'batch_metingen'
        gemengd = {**std, 'batch_status': 'lezen', 'batch_metingen': 'schrijven'}
        assert fout('batches/b1', 'PATCH', {'measuredOg': 1.05}, gemengd) is None
        assert fout('batches/b1', 'PATCH', {'status': 'Fermenting', 'measuredOg': 1.05}, gemengd) == 'batch_status'

    def test_typescript_kent_dezelfde_richtingen(self):
        ts = (Path(__file__).resolve().parent.parent / 'src' / 'utils' / 'bfRichting.ts').read_text()
        keuzes = re.search(r'BF_RICHTING_KEUZES[^=]*= \{(.*?)\n\}', ts, re.S).group(1)
        ts_keuzes = {k: tuple(re.findall(r"'([a-z]+)'", v))
                     for k, v in re.findall(r"(\w+): \[([^\]]*)\]", keuzes)}
        assert ts_keuzes == srv._BF_RICHTING_KEUZES
        standaard = re.search(r'BF_RICHTING_STANDAARD[^=]*= \{(.*?)\n\}', ts, re.S).group(1)
        assert dict(re.findall(r"(\w+): '([a-z]+)'", standaard)) == srv._BF_RICHTING_STANDAARD

    def test_retry_after_alleen_redelijke_seconden(self):
        assert srv._bf_retry_after('30') == '30'
        assert srv._bf_retry_after(' 0 ') == '0'
        assert srv._bf_retry_after('3601') is None
        assert srv._bf_retry_after('Wed, 21 Oct 2026 07:28:00 GMT') is None
        assert srv._bf_retry_after(None) is None
        assert srv._bf_retry_after('-5') is None

    def test_foutmelding_ingekort_en_schoon(self):
        d = json.loads(srv._bf_foutmelding(429, b'{"message": "Too many\\nrequests"}'))
        assert d == {'error': 'brewfather', 'status': 429, 'message': 'Too many requests'}
        d = json.loads(srv._bf_foutmelding(401, b'Unauthorized'))
        assert d['message'] == 'Unauthorized'
        assert json.loads(srv._bf_foutmelding(502, b'<html><body>Bad gateway</body></html>'))['message'] == ''
        assert len(json.loads(srv._bf_foutmelding(400, b'x' * 5000))['message']) == srv._BF_FOUT_MAX
        assert json.loads(srv._bf_foutmelding(500, b''))['message'] == ''

    # via de server
    def test_patch_buiten_de_lijst_gaat_niet_naar_brewfather(self, app, nep):
        for pad, body in (('batches/abc', {'notes': 'x'}),
                          ('recipes/abc', {'name': 'x'}),
                          ('inventory/hops/abc', {'inventory': 1, 'notes': 'x'})):
            status, antwoord, _ = req(app, 'POST', f'/api/brewfather/patch/{pad}', body=body)
            assert status == 403
            assert antwoord == {'error': 'brewfather_niet_toegestaan'}
        assert nep.verzoeken == []

    def test_patch_voorraad_gaat_door(self, app, nep):
        status, antwoord, _ = req(app, 'POST', '/api/brewfather/patch/inventory/hops/abc',
                                  body={'inventory': 7})
        assert status == 200 and antwoord == {'ok': True}
        assert nep.verzoeken == [('PATCH', '/v2/inventory/hops/abc', b'{"inventory": 7}')]

    def test_patch_batch_gaat_door(self, app, nep):
        status, _, _ = req(app, 'POST', '/api/brewfather/patch/batches/b12',
                           body={'status': 'Fermenting', 'measuredOg': 1.05})
        assert status == 200
        methode, pad, body = nep.verzoeken[-1]
        assert (methode, pad) == ('PATCH', '/v2/batches/b12')
        assert json.loads(body) == {'status': 'Fermenting', 'measuredOg': 1.05}

    def test_uit_of_lezen_gaat_niet_naar_brewfather(self, app, nep):
        nep.richting = dict(srv._BF_RICHTING_STANDAARD)   # batches lezen
        status, antwoord, _ = req(app, 'POST', '/api/brewfather/patch/batches/b12',
                                  body={'status': 'Fermenting'})
        assert status == 403 and antwoord == {'error': 'brewfather_uit', 'onderdeel': 'batch_status'}
        nep.richting = {**nep.richting, 'batch_status': 'schrijven'}
        status, antwoord, _ = req(app, 'POST', '/api/brewfather/patch/batches/b12',
                                  body={'status': 'Fermenting', 'measuredOg': 1.05})
        assert status == 403 and antwoord['onderdeel'] == 'batch_metingen'
        nep.richting = {**nep.richting, 'recepten': 'uit', 'voorraad': 'uit'}
        status, antwoord, _ = req(app, 'GET', '/api/brewfather/recipes?complete=true&limit=50')
        assert status == 403 and antwoord == {'error': 'brewfather_uit', 'onderdeel': 'recepten'}
        status, _, _ = req(app, 'POST', '/api/brewfather/patch/inventory/hops/abc', body={'inventory': 7})
        assert status == 403
        assert nep.verzoeken == []
        # Wat wel aan staat gaat gewoon door.
        status, _, _ = req(app, 'POST', '/api/brewfather/patch/batches/b12', body={'status': 'Fermenting'})
        assert status == 200
        assert nep.verzoeken[-1][:2] == ('PATCH', '/v2/batches/b12')

    def test_richting_uit_de_opgeslagen_creds(self, app, monkeypatch):
        monkeypatch.setattr(srv, '_read_json', lambda key: {
            'userId': 'u', 'apiKey': 'k', 'richting': {'batch_metingen': 'schrijven'}} if key == 'brewfather_creds' else None)
        assert srv._load_bf_richting()['batch_metingen'] == 'schrijven'
        assert srv._load_bf_richting()['batch_status'] == 'lezen'

    def test_patch_weigert_nan(self, app, nep):
        status, _, _ = req(app, 'POST', '/api/brewfather/patch/inventory/hops/abc',
                           body=b'{"inventory": NaN}')
        assert status == 400
        assert nep.verzoeken == []

    def test_alleen_lezen_mag_niet_patchen(self, app, nep):
        conf = {'gebruikers': {'admin': 'beheer', 'lezer': 'alleen_lezen'}, 'standaard_rol': 'beheer'}
        admin = {'X-Remote-User-Name': 'admin'}
        assert req(app, 'POST', '/api/data/gebruikers_rollen', body=conf, headers=admin)[0] == 200
        try:
            status, _, _ = req(app, 'POST', '/api/brewfather/patch/inventory/hops/abc',
                               body={'inventory': 7}, headers={'X-Remote-User-Name': 'lezer'})
            assert status == 403
            assert nep.verzoeken == []
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={}, headers=admin)[0] == 200

    def test_fout_en_retry_after_komen_door(self, app, nep):
        nep.antwoord = (429, b'{"message": "Rate limit exceeded"}', {'Retry-After': '42'})
        status, antwoord, koppen = req(app, 'GET', '/api/brewfather/batches?limit=1')
        assert status == 429
        assert antwoord == {'error': 'brewfather', 'status': 429, 'message': 'Rate limit exceeded'}
        assert koppen.get('Retry-After') == '42'

    def test_onbereikbaar_is_502(self, app, monkeypatch):
        with socket.socket() as s:
            s.bind(('127.0.0.1', 0))
            dicht = s.getsockname()[1]
        monkeypatch.setattr(srv, 'BF_API_BASE', f'http://127.0.0.1:{dicht}/v2')
        monkeypatch.setattr(srv, '_load_bf_creds', lambda: ('uid', 'sleutel'))
        status, antwoord, koppen = req(app, 'GET', '/api/brewfather/batches?limit=1')
        assert status == 502
        assert antwoord == {'error': 'brewfather_onbereikbaar'}
        assert 'Retry-After' not in koppen


class TestNaAankoopMails:
    """Na-aankoopmails (utils/naAankoopMail.ts): de instellingen zijn een
    beheer-key, de afmeldlijst mag elke schrijvende rol bijwerken, en de
    afmeldlink gaat alleen in een veilige vorm als `List-Unsubscribe`-kop mee."""

    ADMIN = {'X-Remote-User-Name': 'admin'}
    CONFIG = {'gebruikers': {'admin': 'beheer', 'piet': 'productie', 'lees': 'alleen_lezen'}}
    CREDS = {'fromEmail': 'info@dekade.nl', 'fromName': 'De Kade'}
    PAYLOAD = {'to': ['klant@example.com'], 'subject': 'Hoe smaakte het?', 'text': 'Hoi'}

    def test_keys_en_rollen(self):
        assert srv._KEY_TYPES['na_aankoop_mails'] == 'object'
        assert srv._KEY_TYPES['mail_afmeldingen'] == 'array'
        assert 'na_aankoop_mails' in srv._BEHEER_KEYS
        assert 'mail_afmeldingen' not in srv._BEHEER_KEYS
        assert 'mail_afmeldingen' not in srv._FINANCIELE_KEYS
        assert srv._rol_mag_key('productie', 'mail_afmeldingen')
        assert not srv._rol_mag_key('productie', 'na_aankoop_mails')
        assert not srv._rol_mag_key('alleen_lezen', 'mail_afmeldingen')

    def test_productie_legt_een_afmelding_vast_maar_zet_de_mails_niet_aan(self, app):
        assert req(app, 'POST', '/api/data/gebruikers_rollen', body=self.CONFIG, headers=self.ADMIN)[0] == 200
        try:
            piet = {'X-Remote-User-Name': 'piet'}
            afmelding = [{'id': 1, 'email': 'klant@example.com', 'datum': '2026-11-03', 'bron': 'mail'}]
            assert req(app, 'POST', '/api/data/mail_afmeldingen', body=afmelding, headers=piet)[0] == 200
            status, body, _ = req(app, 'POST', '/api/data/na_aankoop_mails', body={'modus': 'aan'}, headers=piet)
            assert status == 403 and body['reden'] == 'rol'
            status, _, _ = req(app, 'POST', '/api/data/mail_afmeldingen', body=[],
                               headers={'X-Remote-User-Name': 'lees'})
            assert status == 403
            assert req(app, 'POST', '/api/data/mail_afmeldingen', body={'email': 'x'}, headers=self.ADMIN)[0] == 422
        finally:
            assert req(app, 'POST', '/api/data/gebruikers_rollen', body={}, headers=self.ADMIN)[0] == 200
            assert req(app, 'POST', '/api/data/mail_afmeldingen', body=[])[0] == 200

    def test_list_unsubscribe_alleen_mailto_of_https(self):
        assert srv._list_unsubscribe('mailto:info@dekade.nl?subject=Afmelden%20De%20Kade') == \
            '<mailto:info@dekade.nl?subject=Afmelden%20De%20Kade>'
        assert srv._list_unsubscribe('https://dekade.nl/?afmelden=3301&sleutel=wc_order_x') == \
            '<https://dekade.nl/?afmelden=3301&sleutel=wc_order_x>'
        for fout in ('http://dekade.nl/', 'javascript:alert(1)', 'mailto:geen-adres', '', None, 42,
                     'https://dekade.nl/>\r\nBcc: x@y.nl', 'https://dekade.nl/ spatie', 'https://' + 'a' * 600 + '.nl'):
            assert srv._list_unsubscribe(fout) is None, fout

    def test_build_email_zet_de_kop(self):
        msg, ontvangers = srv._build_email(self.CREDS, {**self.PAYLOAD, 'listUnsubscribe': 'mailto:info@dekade.nl?subject=Afmelden'})
        assert ontvangers == ['klant@example.com']
        assert msg['List-Unsubscribe'] == '<mailto:info@dekade.nl?subject=Afmelden>'
        # Zonder veld geen kop; een ongeldige waarde weigert de hele mail (400).
        msg, _ = srv._build_email(self.CREDS, dict(self.PAYLOAD))
        assert msg['List-Unsubscribe'] is None
        assert srv._build_email(self.CREDS, {**self.PAYLOAD, 'listUnsubscribe': 'https://x.nl/\nBcc: y@z.nl'}) is None

    def test_one_click_alleen_bij_https(self):
        https = 'https://dekade.nl/?afmelden=3301&sleutel=wc_order_x'
        msg, _ = srv._build_email(self.CREDS, {**self.PAYLOAD, 'listUnsubscribe': https, 'listUnsubscribePost': True})
        assert msg['List-Unsubscribe'] == f'<{https}>'
        assert msg['List-Unsubscribe-Post'] == 'List-Unsubscribe=One-Click'
        # Zonder het veld geen one-click-kop.
        msg, _ = srv._build_email(self.CREDS, {**self.PAYLOAD, 'listUnsubscribe': https})
        assert msg['List-Unsubscribe-Post'] is None
        # Bij een mailto, zonder link of met een andere waarde dan true: geweigerd.
        assert srv._build_email(self.CREDS, {**self.PAYLOAD, 'listUnsubscribe': 'mailto:info@dekade.nl',
                                             'listUnsubscribePost': True}) is None
        assert srv._build_email(self.CREDS, {**self.PAYLOAD, 'listUnsubscribePost': True}) is None
        assert srv._build_email(self.CREDS, {**self.PAYLOAD, 'listUnsubscribe': https,
                                             'listUnsubscribePost': 'ja'}) is None


class TestBijlageExtensies:
    def test_client_en_server_kennen_dezelfde_extensies(self):
        """`bijlageNaamGeldig` (apiPad.ts) bepaalt of een bijlage een adres
        krijgt. Kent de client een extensie niet die de server wel uitgaf,
        dan is die bijlage niet meer te openen of te verwijderen."""
        bron = (Path(srv.__file__).parent / 'src' / 'utils' / 'apiPad.ts').read_text(encoding='utf-8')
        m = re.search(r'BIJLAGE_EXTENSIES[^=]*=\s*\[([^\]]*)\]', bron)
        assert m, 'BIJLAGE_EXTENSIES niet gevonden in apiPad.ts'
        assert set(re.findall(r"'([a-z0-9]+)'", m.group(1))) == srv._ALLOWED_EXTENSIONS

    def test_gelijktijdige_uploads_overschrijven_elkaar_niet(self, app):
        """Twee uploads onder dezelfde naam: allebei bewaard, onder een eigen naam."""
        import base64 as b64
        uitkomsten = []

        def stuur(inhoud):
            status, body, _ = req(app, 'POST', '/api/upload/inkoop_gelijk.pdf',
                                  body={'data': b64.b64encode(inhoud).decode()})
            uitkomsten.append((status, body.get('bestand'), inhoud))

        draden = [threading.Thread(target=stuur, args=(b'%PDF-' + bytes([65 + i]) * 2000,)) for i in range(8)]
        for d in draden: d.start()
        for d in draden: d.join()
        assert all(st == 200 for st, _, _ in uitkomsten)
        namen = [naam for _, naam, _ in uitkomsten]
        assert len(set(namen)) == 8                       # elk een eigen naam
        for _, naam, inhoud in uitkomsten:
            assert (srv.UPLOAD_DIR / naam).read_bytes() == inhoud


class TestProxyPad:
    """Een proxy-subpad mocht `.` en `/` bevatten en dus ook `..`: daarmee
    verliet een verzoek de WooCommerce- of Brewfather-route."""

    def test_gewone_paden_blijven_geldig(self):
        for pad in ('orders?per_page=100&page=2&status=processing,completed', 'products/123',
                    'orders/9001/notes', 'products?sku=KB-33', 'settings/advanced',
                    'orders?after=2026-01-01T00:00:00&before=2026-12-31T23:59:59',
                    'orders?include=1,2,3&status=any', 'products/categories?per_page=100'):
            assert srv._valid_wc_path(pad), pad
        for pad in ('recipes?complete=true&limit=50', 'batches/abc123', 'inventory/hops?limit=50',
                    'recipes/abc/versions?complete=true'):
            assert srv._valid_bf_path(pad), pad

    def test_traversal_wordt_geweigerd(self):
        for pad in ('orders/../../../wp/v2/users', '../wp/v2/users', 'orders/..', './orders', 'a/./b',
                    'orders/%2e%2e/%2e%2e/wp/v2/users', 'orders/..%2f..%2fwp', 'orders/%2E%2E',
                    '/orders', ''):
            assert not srv._valid_wc_path(pad), pad
        for pad in ('batches/../recipes', '../v1/x', 'batches/..', '/batches'):
            assert not srv._valid_bf_path(pad), pad
        # In de query mag het: dat verandert de route niet.
        assert srv._valid_wc_path('products?search=a/../b')

    def test_proxy_weigert_traversal(self, app):
        req(app, 'POST', '/api/data/woocommerce_creds', body={
            'storeUrl': 'https://winkel.example', 'consumerKey': 'ck_x', 'consumerSecret': 'cs_x', 'enabled': True})
        try:
            status, body, _ = req(app, 'GET', '/api/woocommerce/orders/%2e%2e/%2e%2e/wp/v2/users')
            assert status == 400 and body['error'] == 'invalid path'
            status, body, _ = req(app, 'POST', '/api/woocommerce/put/products/%2e%2e/%2e%2e/%2e%2e/wp/v2/settings', body={'title': 'x'})
            assert status == 400 and body['error'] == 'invalid path'
        finally:
            req(app, 'POST', '/api/data/woocommerce_creds', body={})


class TestRedirectZonderGeheimen:
    """urllib stuurde de Authorization-kop mee naar het adres waarnaar een
    winkel doorverwees. Naar dezelfde host mag dat; naar een andere gaat er
    helemaal geen verzoek."""

    def _server(self, handler):
        httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        return httpd

    def test_andere_host_krijgt_de_sleutel_niet(self):
        gezien = {}

        class Doel(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                gezien[self.path] = self.headers.get('Authorization')
                self.send_response(200); self.send_header('Content-Length', '2'); self.end_headers()
                self.wfile.write(b'ok')
            def log_message(self, *a): pass

        doel = self._server(Doel)
        doel_poort = doel.server_address[1]

        class Bron(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path == '/elders':
                    # `localhost` is een andere host dan `127.0.0.1`.
                    self.send_response(302); self.send_header('Location', f'http://localhost:{doel_poort}/buit')
                elif self.path == '/zelfde':
                    self.send_response(302); self.send_header('Location', '/hier')
                else:
                    gezien['bron' + self.path] = self.headers.get('Authorization')
                    self.send_response(200); self.send_header('Content-Length', '2'); self.end_headers()
                    self.wfile.write(b'ok'); return
                self.send_header('Content-Length', '0'); self.end_headers()
            def log_message(self, *a): pass

        bron = self._server(Bron)
        basis = f'http://127.0.0.1:{bron.server_address[1]}'
        try:
            def haal(pad):
                r = urllib.request.Request(basis + pad, headers={'Authorization': 'Basic geheim'})
                with urllib.request.urlopen(r, timeout=5) as resp:
                    return resp.status
            with pytest.raises(urllib.error.HTTPError) as fout:
                haal('/elders')
            assert fout.value.code == 302
            assert '/buit' not in gezien                    # andere host: niet gevolgd
            assert haal('/zelfde') == 200
            assert gezien['bron/hier'] == 'Basic geheim'    # zelfde host: gewoon mee
        finally:
            bron.shutdown(); doel.shutdown()


class TestRedirectNaarIntern:
    """Een dienst op internet mag de server niet naar een intern adres sturen,
    en een sleutel gaat nooit naar een andere host of poort."""

    def _verwijs(self, van, naar):
        req_ = urllib.request.Request(van, headers={'Authorization': 'Basic geheim'})
        return srv._VeiligeDoorverwijzing().redirect_request(req_, None, 302, 'Found', {}, naar)

    @pytest.mark.parametrize('naar', [
        'http://supervisor/core/api/states', 'https://192.168.1.10/', 'https://elders.example/x',
        'https://winkel.example:8443/x', 'http://winkel.example/x', 'ftp://winkel.example/x',
        'https://winkel.example:99999/x',
    ])
    def test_ander_adres_wordt_geweigerd(self, naar):
        assert self._verwijs('https://winkel.example/wp-json/wc/v3/orders', naar) is None

    def test_winkel_op_het_eigen_netwerk_blijft_werken(self):
        nieuw = self._verwijs('https://winkel.lan/wp-json/wc/v3/orders', 'https://www.winkel.lan/wp-json/wc/v3/orders')
        assert nieuw is not None and nieuw.headers.get('Authorization') == 'Basic geheim'
        assert self._verwijs('http://winkel.lan/x', 'https://winkel.lan/x') is not None
        assert self._verwijs('http://winkel.lan:8080/x', 'http://winkel.lan:8080/y') is not None

    def test_zelfde_host_houdt_de_sleutel(self):
        nieuw = self._verwijs('https://winkel.example/x', 'https://winkel.example/y')
        assert nieuw.headers.get('Authorization') == 'Basic geheim'


class TestSchrijfroutesAlleenJson:
    """Een adres waarin `..` de route verlegde maakte van "bijlage
    verwijderen" (body `{}`, text/plain) een POST naar
    /api/data/gebruikers_rollen: de rollen leeg, iedereen beheer. De
    schrijfroutes nemen alleen nog een echt JSON-verzoek aan."""

    def _post(self, app, pad, body, soort):
        r = urllib.request.Request(app + pad, data=body, method='POST',
                                   headers={'Content-Type': soort} if soort else {})
        try:
            with urllib.request.urlopen(r) as resp:
                return resp.status
        except urllib.error.HTTPError as e:
            return e.code

    def test_geen_json_wordt_geweigerd(self, app):
        req(app, 'POST', '/api/data/onderdelen', body=[{'id': 1}])
        try:
            for soort in ('text/plain;charset=UTF-8', 'application/x-www-form-urlencoded',
                          'multipart/form-data; boundary=x', None):
                assert self._post(app, '/api/data/onderdelen', b'{}', soort) == 415
                assert self._post(app, '/api/commit', b'{"data":{"onderdelen":[]}}', soort) == 415
                assert self._post(app, '/api/delta/onderdelen', b'{"upsert":[],"delete":[]}', soort) == 415
            assert req(app, 'GET', '/api/data/onderdelen')[1] == [{'id': 1}]
            assert self._post(app, '/api/data/onderdelen', b'[]', 'application/json; charset=utf-8') == 200
        finally:
            req(app, 'POST', '/api/data/onderdelen', body=[])


class TestStilleVerbinding:
    """Een verbinding die niets stuurt hield voor altijd een thread vast."""

    def test_stille_verbinding_wordt_gesloten(self, app):
        assert srv.BrouwerijHandler.timeout and srv.BrouwerijHandler.timeout <= 300
        oud = srv.BrouwerijHandler.timeout
        srv.BrouwerijHandler.timeout = 0.3
        try:
            host, poort = app.replace('http://', '').split(':')
            with socket.create_connection((host, int(poort)), timeout=5) as c:
                c.settimeout(5)
                assert c.recv(1) == b''          # door de server gesloten
        finally:
            srv.BrouwerijHandler.timeout = oud
        assert req(app, 'GET', '/api/health')[0] == 200


class TestMailAdresLengte:
    """De adresregex liep op `a@.....@` kwadratisch terug en hield de hele
    server vast: één verzoek aan /api/mail/send, of een From-kop in een mail
    aan het factuurpostvak. Nu eerst een lengtegrens."""

    def test_lang_adres_is_meteen_ongeldig(self):
        import time as _time
        kwaad = 'a@' + '.' * 200_000 + '@'
        t0 = _time.perf_counter()
        assert srv.MAIL_EMAIL_RE.match(kwaad) is None
        assert _time.perf_counter() - t0 < 0.5
        assert srv.MAIL_EMAIL_RE.match('a' * 250 + '@b.nl') is None      # > 254 tekens
        assert srv.MAIL_EMAIL_RE.match(None) is None

    def test_gewone_adressen_blijven_geldig(self):
        for goed in ('info@brouwerij.nl', 'jan.de-vries+bier@sub.voorbeeld.co.uk'):
            assert srv.MAIL_EMAIL_RE.match(goed)
        for fout in ('geen-apenstaart', 'a@b', 'a b@c.nl', 'a@b.nl,c@d.nl', ''):
            assert not srv.MAIL_EMAIL_RE.match(fout)

    def test_inbox_kop_met_lange_afzender(self):
        import email as _email, time as _time
        rauw = (b'From: =?utf-8?q?a=40' + b'.' * 100_000 + b'=40x?=\r\n'
                b'Subject: Factuur\r\n\r\nx')
        t0 = _time.perf_counter()
        kop = srv._inbox_kop(_email.message_from_bytes(rauw))
        assert _time.perf_counter() - t0 < 2
        assert kop.get('van', '') == ''


class TestMailAfbeeldingen:
    """Ingesloten afbeeldingen (`inlineImages`): het brouwerijlogo en het
    WhatsApp-logo van de uitnodiging. Ze horen allemaal als broertjes van de
    HTML in één multipart/related te staan. Stond een tweede afbeelding in een
    related ín een related, dan vond Apple Mail hem niet (een vraagteken)."""

    CREDS = {'fromEmail': 'info@dekade.nl', 'fromName': 'De Kade'}
    # Een geldige PNG van 1×1 pixel; de inhoud doet er hier niet toe.
    PNG = base64.b64encode(
        b'\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89'
        b'\x00\x00\x00\rIDATx\x9cc\xf8\x0f\x00\x00\x01\x01\x00\x05\x18\xd8N\x00\x00\x00\x00IEND\xaeB`\x82'
    ).decode()

    def _payload(self, cids):
        return {
            'to': ['klant@example.com'], 'subject': 'Je bestelling', 'text': 'Hoi',
            'html': '<p>Hoi</p>' + ''.join(f'<img src="cid:{c}">' for c in cids),
            'inlineImages': [{'filename': f'{c}.png', 'contentBase64': self.PNG,
                              'mimeType': 'image/png', 'contentId': c} for c in cids],
        }

    @staticmethod
    def _related(msg):
        return [p for p in msg.walk() if p.get_content_type() == 'multipart/related']

    def test_twee_afbeeldingen_in_een_related_naast_de_html(self):
        msg, _ = srv._build_email(self.CREDS, self._payload(['brewadmin-logo', 'whatsapp-logo']))
        related = self._related(msg)
        assert len(related) == 1, 'geen related in een related'
        delen = list(related[0].iter_parts())
        assert [d.get_content_type() for d in delen] == ['text/html', 'image/png', 'image/png']
        assert [d['Content-ID'] for d in delen[1:]] == ['<brewadmin-logo>', '<whatsapp-logo>']
        assert all(d.get_content_disposition() == 'inline' for d in delen[1:])
        # De HTML is het hoofddeel van de related: daar zoekt een mailprogramma de cid's.
        assert msg.get_body(preferencelist=('html',)) is delen[0]

    def test_een_afbeelding_en_geen_afbeelding(self):
        msg, _ = srv._build_email(self.CREDS, self._payload(['whatsapp-logo']))
        delen = list(self._related(msg)[0].iter_parts())
        assert [d.get_content_type() for d in delen] == ['text/html', 'image/png']
        msg, _ = srv._build_email(self.CREDS, self._payload([]))
        assert self._related(msg) == []

    def test_afbeelding_zonder_html_blijft_geweigerd(self):
        payload = {**self._payload(['whatsapp-logo']), 'html': ''}
        assert srv._build_email(self.CREDS, payload) is None


class TestHaGeschiedenis:
    """De retoursensor bij reinigen (1.13.56): de geschiedenis van één sensor
    over het tijdvak van een reiniging — alleen lezen, begrensd."""

    def test_venster_moet_kloppen(self):
        assert srv._ha_history_venster('2026-11-24T10:00:00+01:00', '2026-11-24T12:00:00+01:00') == (
            '2026-11-24T09:00:00+00:00', '2026-11-24T11:00:00+00:00')
        assert srv._ha_history_venster('2026-11-24T10:00:00Z', '2026-11-24T10:30:00Z') is not None
        # Zonder tijdzone, omgekeerd, te lang of onzin: geweigerd.
        assert srv._ha_history_venster('2026-11-24T10:00:00', '2026-11-24T12:00:00') is None
        assert srv._ha_history_venster('2026-11-24T12:00:00Z', '2026-11-24T10:00:00Z') is None
        assert srv._ha_history_venster('2026-11-24T10:00:00Z', '2026-11-25T10:00:01Z') is None
        assert srv._ha_history_venster('gisteren', 'vandaag') is None

    def test_reeks_alleen_eindige_getallen_op_tijd(self):
        raw = [[
            {'entity_id': 'sensor.retour', 'state': '83.1', 'last_changed': '2026-11-24T10:05:00+00:00'},
            {'state': 'unavailable', 'last_changed': '2026-11-24T10:03:00+00:00'},
            {'state': 'nan', 'last_changed': '2026-11-24T10:04:00+00:00'},
            {'state': '79', 'last_changed': '2026-11-24T10:00:00+00:00'},
            'kapot',
        ]]
        assert srv._ha_history_punten(raw) == [
            {'ts': '2026-11-24T10:00:00+00:00', 'waarde': 79.0},
            {'ts': '2026-11-24T10:05:00+00:00', 'waarde': 83.1},
        ]
        assert srv._ha_history_punten([]) == []
        assert srv._ha_history_punten({'x': 1}) == []

    def test_route_weigert_ongeldige_invoer_zonder_ha_te_vragen(self, app):
        pad = '/api/homeassistant/_history/sensor.retour?start=gisteren&end=vandaag'
        status, body, _ = req(app, 'GET', pad)
        assert status == 400 and body['error'] == 'ongeldige_invoer'
        status, _, _ = req(app, 'GET', '/api/homeassistant/_history/Sensor;rm?start=2026-11-24T10:00:00Z&end=2026-11-24T11:00:00Z')
        assert status == 400

    def test_route_vraagt_alleen_die_ene_sensor_over_dat_venster(self, app, monkeypatch):
        echt = srv.urllib.request.urlopen
        gevraagd = []

        def nep(verzoek, *a, **k):
            url = verzoek.full_url if hasattr(verzoek, 'full_url') else str(verzoek)
            if url.startswith(srv.HA_SUPERVISOR_BASE):
                gevraagd.append(url)
                return _NepAntwoord(json.dumps([[{'state': '84', 'last_changed': '2026-11-24T10:10:00+00:00'}]]).encode())
            return echt(verzoek, *a, **k)

        monkeypatch.setenv('SUPERVISOR_TOKEN', 'test')
        monkeypatch.setattr(srv.urllib.request, 'urlopen', nep)
        status, body, _ = req(app, 'GET', '/api/homeassistant/_history/sensor.retour?start=2026-11-24T10:00:00%2B00:00&end=2026-11-24T11:00:00Z')
        assert status == 200
        assert body == {'punten': [{'ts': '2026-11-24T10:10:00+00:00', 'waarde': 84.0}]}
        assert len(gevraagd) == 1
        assert '/history/period/2026-11-24T10%3A00%3A00%2B00%3A00' in gevraagd[0]
        assert 'filter_entity_id=sensor.retour' in gevraagd[0]
        assert 'end_time=2026-11-24T11%3A00%3A00%2B00%3A00' in gevraagd[0]


class TestHardening:
    """Controle van de server op misbruik (audit december 2026): proxypaden,
    doorverwijzingen, stilgevallen verbindingen, onverwachte fouten, de
    scriptregel van de pagina en sessies van vertrokken gebruikers."""

    CREDS = {'url': 'https://winkel.example', 'key': 'ck_x', 'secret': 'cs_y'}

    @pytest.fixture()
    def winkel(self, monkeypatch):
        gestuurd = []

        def fake(creds, method, subpath, body=None, herkansing=True):
            gestuurd.append((method, subpath))
            return 200, b'[]'

        monkeypatch.setattr(srv, '_load_wc_creds', lambda: self.CREDS)
        monkeypatch.setattr(srv, '_wc_request', fake)
        return gestuurd

    # ── proxypaden ─────────────────────────────────────────────────────────
    @pytest.mark.parametrize('subpad', [
        'products/5?_method=DELETE&force=true',   # WordPress: GET wordt DELETE
        'products/5?%5Fmethod=DELETE',
        'products/5?.method=DELETE',              # PHP: punt in een naam wordt _
        'products/5?+_method=DELETE',
        'products/5?force=true&_method=DELETE',
        'products/../../../wp/v2/users',
        'products/%2e%2e/%2e%2e/wp/v2/users',
        'products//5',
        '/products',
        'products/５',                        # geen gewone cijfers
    ])
    def test_leesproxy_weigert_omwegen(self, winkel, subpad):
        assert not srv._valid_wc_path(subpad)

    def test_alleen_lezen_kan_niets_verwijderen_in_de_winkel(self, app, winkel):
        status, _, _ = req(app, 'GET', '/api/woocommerce/products/5?_method=DELETE&force=true')
        assert status == 400 and winkel == []

    @pytest.mark.parametrize('methode,pad', [
        ('GET', '/api/woocommerce/payment_gateways'),   # bevat de sleutels van de betaaldienst
        ('GET', '/api/woocommerce/customers'),
        ('POST', '/api/woocommerce/create/orders/7/refunds'),
        ('POST', '/api/woocommerce/create/webhooks'),
        ('POST', '/api/woocommerce/put/settings/general/woocommerce_currency'),
        ('POST', '/api/woocommerce/create/products/batch'),
    ])
    def test_winkelproxy_kent_alleen_wat_de_app_doet(self, app, winkel, methode, pad):
        status, body, _ = req(app, methode, pad, None if methode == 'GET' else b'{}')
        assert (status, body) == (403, {'error': 'woocommerce_niet_toegestaan'})
        assert winkel == []

    def test_paden_van_de_app_blijven_werken(self):
        lezen = [
            'products?sku=KAD%2033&per_page=1', "products?sku=A(1)~b!'c*&per_page=1",
            'products/categories?per_page=100&orderby=name&order=asc&hide_empty=false',
            'orders?status=processing,on-hold,completed&per_page=100&page=2&after=2026-01-01T00:00:00',
            'orders?include=1,2,3&status=any&per_page=100',
            'orders?per_page=100&page=1&status=any&after=2026-01-01T00:00:00&before=2026-12-31T23:59:59&orderby=date&order=desc',
            'settings/advanced', 'products?per_page=1&_fields=id',
        ]
        for pad in lezen:
            assert srv._valid_wc_path(pad) and srv._wc_toegestaan('GET', pad), pad
        for methode, pad in [('PUT', 'products/12'), ('PUT', 'orders/12'), ('POST', 'products'),
                             ('POST', 'products/categories'), ('POST', 'orders/12/notes')]:
            assert srv._valid_wc_path(pad) and srv._wc_toegestaan(methode, pad), pad

    def test_elke_winkelaanroep_in_de_app_staat_op_de_lijst(self):
        """Een nieuwe `wcPut`/`wcPost` zonder regel in `_WC_TOEGESTAAN` werkt
        alleen in de tests van de app, niet bij de gebruiker."""
        src = Path(__file__).resolve().parent.parent / 'src'
        gevonden = set()
        for f in list(src.rglob('*.ts')) + list(src.rglob('*.tsx')):
            if '__tests__' in f.parts:
                continue
            for naam, _q, pad in re.findall(r"\b(wcGet|wcPut|wcPost|wc\.get|wc\.put)\((['`])([^'`]+)\2", f.read_text(encoding='utf-8')):
                methode = {'get': 'GET', 'put': 'PUT', 'post': 'POST'}[re.sub(r'^wc\.?', '', naam).lower()]
                gevonden.add((methode, re.sub(r'\$\{[^}]*\}', '1', pad)))
        assert len(gevonden) >= 6
        for methode, pad in sorted(gevonden):
            assert srv._wc_toegestaan(methode, pad), (methode, pad)

    @pytest.mark.parametrize('subpad', [
        'batches/../recipes', 'inventory/%2e%2e/recipes', 'x/../recipes?limit=50',
        '/recipes', 'users/me', 'recipes//abc', '',
    ])
    def test_brewfather_omwegen_langs_de_richting(self, subpad):
        assert not srv._valid_bf_path(subpad)

    @pytest.mark.parametrize('subpad', [
        'recipes?complete=true&limit=50&start_after=abc_-1', 'recipes/abc/versions?complete=true',
        'batches?status=Planning&complete=true&limit=50', 'inventory/hops?complete=true&limit=50',
        'batches/abc-1', 'inventory/yeasts/A_b-9',
    ])
    def test_brewfather_paden_van_de_app(self, subpad):
        assert srv._valid_bf_path(subpad)

    # ── doorverwijzingen ───────────────────────────────────────────────────
    def _doorverwijzing(self, methode, van, naar, code=301):
        h = srv._VeiligeDoorverwijzing()
        r = urllib.request.Request(van, method=methode, data=b'{}' if methode != 'GET' else None,
                                   headers={'Authorization': 'Basic x'})
        return h.redirect_request(r, None, code, 'Moved', {}, naar)

    def test_sleutel_gaat_nooit_naar_een_ander_domein(self):
        assert self._doorverwijzing('GET', 'https://winkel.nl/a', 'https://kwaad.nl/a') is None
        assert self._doorverwijzing('GET', 'https://winkel.nl/a', 'https://winkel.nl.kwaad.nl/a') is None
        assert self._doorverwijzing('GET', 'https://winkel.nl/a', 'http://winkel.nl/a') is None

    def test_zelfde_winkel_met_www_mag_bij_lezen(self):
        nieuw = self._doorverwijzing('GET', 'https://winkel.nl/a', 'https://www.winkel.nl/a')
        assert nieuw is not None and nieuw.full_url == 'https://www.winkel.nl/a'

    @pytest.mark.parametrize('code', [301, 302, 303, 307, 308])
    def test_schrijven_volgt_nooit_een_doorverwijzing(self, code):
        # urllib maakte van POST + 301 een GET zonder inhoud: "aangemaakt",
        # terwijl er niets gebeurd was.
        assert self._doorverwijzing('POST', 'https://winkel.nl/a', 'https://www.winkel.nl/a', code) is None

    def test_doorverwijzing_wordt_een_leesbare_oorzaak(self, monkeypatch):
        def fake(r, timeout=None):
            raise urllib.error.HTTPError(r.full_url, 301, 'Moved', {}, io.BytesIO(b''))
        monkeypatch.setattr(srv.urllib.request, 'urlopen', fake)
        status, data = srv._wc_request(self.CREDS, 'POST', 'products', b'{}', herkansing=False)
        assert status == 502 and json.loads(data)['oorzaak'] == 'doorverwijzing'

    def test_urlopen_gebruikt_de_veilige_doorverwijzing(self):
        """Van begin tot eind: de tweede server mag het verzoek nooit zien."""
        gezien = []

        class Doel(http.server.BaseHTTPRequestHandler):
            def do_GET(self):
                gezien.append(self.headers.get('Authorization'))
                self.send_response(200)
                self.end_headers()

            def log_message(self, *a):
                pass

        doel = http.server.HTTPServer(('127.0.0.1', 0), Doel)

        class Bron(Doel):
            def do_GET(self):
                self.send_response(302)
                self.send_header('Location', f'http://localhost:{doel.server_address[1]}/x')
                self.end_headers()

        bron = http.server.HTTPServer(('127.0.0.1', 0), Bron)
        for h in (doel, bron):
            threading.Thread(target=h.serve_forever, daemon=True).start()
        try:
            r = urllib.request.Request(f'http://127.0.0.1:{bron.server_address[1]}/',
                                       headers={'Authorization': 'Basic geheim'})
            with pytest.raises(urllib.error.HTTPError) as e:
                urllib.request.urlopen(r, timeout=5)
            assert e.value.code == 302 and gezien == []
        finally:
            doel.shutdown()
            bron.shutdown()

    # ── Home Assistant ─────────────────────────────────────────────────────
    @pytest.mark.parametrize('extra', [
        {'area_id': 'keuken'}, {'device_id': 'abc'}, {'label_id': 'x'}, {'floor_id': 'bg'},
        {'brightness_pct': {'a': 1}}, {'brightness_pct': True}, {'temperature': 20},
    ])
    def test_ha_dienst_alleen_eigen_velden(self, app, monkeypatch, extra):
        gestuurd = []
        monkeypatch.setattr(srv.urllib.request, 'urlopen', self._ha_nep(gestuurd))
        monkeypatch.setenv('SUPERVISOR_TOKEN', 't')
        status = self._post_kaal(app, '/api/homeassistant/_service/light/turn_on',
                                 {'entity_id': 'light.tank1', **extra})
        assert status == 400 and gestuurd == []

    @pytest.mark.parametrize('pad,body', [
        ('light/turn_on', {'entity_id': 'light.tank1', 'brightness_pct': 40}),
        ('light/turn_off', {'entity_id': 'light.tank1'}),
        ('climate/set_temperature', {'entity_id': 'climate.t1', 'temperature': 18.5}),
        ('climate/set_hvac_mode', {'entity_id': 'climate.t1', 'hvac_mode': 'cool'}),
        ('switch/toggle', {'entity_id': 'switch.p1'}),
    ])
    def test_ha_diensten_van_de_app_blijven_werken(self, app, monkeypatch, pad, body):
        gestuurd = []
        monkeypatch.setattr(srv.urllib.request, 'urlopen', self._ha_nep(gestuurd))
        monkeypatch.setenv('SUPERVISOR_TOKEN', 't')
        assert self._post_kaal(app, f'/api/homeassistant/_service/{pad}', body) == 200
        assert gestuurd == [body]

    @staticmethod
    def _ha_nep(gestuurd):
        def fake(r, timeout=None):
            gestuurd.append(json.loads(r.data))
            return _NepAntwoord(b'[]')
        return fake

    @staticmethod
    def _post_kaal(base, pad, body):
        """Zonder urllib: dat is in deze tests vervangen."""
        host, poort = base[len('http://'):].split(':')
        c = http.client.HTTPConnection(host, int(poort), timeout=10)
        c.request('POST', pad, json.dumps(body), {'Content-Type': 'application/json'})
        status = c.getresponse().status
        c.close()
        return status

    # ── verbindingen en onverwachte fouten ─────────────────────────────────
    def test_stilgevallen_verbinding_wordt_gesloten(self, app, monkeypatch):
        monkeypatch.setattr(srv.BrouwerijHandler, 'timeout', 0.3)
        host, poort = app[len('http://'):].split(':')
        with socket.create_connection((host, int(poort)), timeout=5) as s:
            s.sendall(b'GET /api/health HTTP/1.1\r\nHost: x\r\n')   # nooit afgemaakt
            assert s.recv(10) == b''

    def test_verbinding_heeft_een_grens(self):
        assert 0 < srv.BrouwerijHandler.timeout <= 120

    def test_groot_antwoord_over_een_trage_verbinding_komt_heel_aan(self, app, monkeypatch):
        """De timeout geldt per brok, niet voor het hele antwoord."""
        monkeypatch.setattr(srv.BrouwerijHandler, 'timeout', 0.6)
        waarde = 'x' * 6_000_000
        monkeypatch.setattr(srv, '_lees_key_bytes', lambda key: (json.dumps(waarde).encode(), 'v'))
        host, poort = app[len('http://'):].split(':')
        s = socket.socket()
        s.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, 65536)
        s.settimeout(10)
        s.connect((host, int(poort)))
        s.sendall(b'GET /api/data/app_name HTTP/1.0\r\n\r\n')
        ontvangen, start = 0, time.monotonic()
        while True:
            deel = s.recv(200_000)
            if not deel:
                break
            ontvangen += len(deel)
            time.sleep(0.015)
        s.close()
        assert ontvangen > 6_000_000
        assert time.monotonic() - start > 0.6   # langer dan één timeout

    def test_onverwachte_fout_geeft_een_antwoord(self, app, monkeypatch):
        def stuk(self):
            raise RuntimeError('onverwacht')
        monkeypatch.setattr(srv.BrouwerijHandler, '_handle_health', stuk)
        status, body, _ = req(app, 'GET', '/api/health')
        assert (status, body) == (500, {'error': 'internal error'})

    def test_diep_geneste_json_geeft_een_antwoord(self, app):
        diep = b'[' * 200_000 + b']' * 200_000
        status, _, _ = req(app, 'POST', '/api/data/batches', diep)
        assert status in (400, 500)

    # ── de pagina ──────────────────────────────────────────────────────────
    def test_csp_noemt_het_script_met_zijn_hash(self):
        html = b'<html><head><script type="module" crossorigin>let a = 1\r\nlet b</script></head></html>'
        csp = srv._csp_voor(html)
        verwacht = base64.b64encode(hashlib.sha256(b'let a = 1\nlet b').digest()).decode()
        script = next(d for d in csp.split('; ') if d.startswith('script-src'))
        # Naast de hash alleen het compileren van wasm (de scandecoder van pdf.js).
        assert script == f"script-src 'sha256-{verwacht}' 'wasm-unsafe-eval'"

    def test_csp_zonder_script_valt_terug(self):
        assert "script-src 'unsafe-inline'" in srv._csp_voor(b'<html></html>')

    def test_loginpagina_draait_onder_haar_eigen_csp(self, app_direct):
        with urllib.request.urlopen(app_direct + '/') as r:
            html, csp = r.read(), r.headers['Content-Security-Policy']
        assert csp == srv._csp_voor(html)
        assert 'unsafe-inline' not in csp.split('script-src', 1)[1].split(';', 1)[0]
        # Geen handlers in de HTML: die staan niet in de hash en doen dan niets.
        assert not re.search(rb'<[^>]+\son[a-z]+=', html)

    def test_server_kop_noemt_geen_python_versie(self, app):
        _, _, h = req(app, 'GET', '/api/health')
        assert 'Python' not in h.get('Server', '')

    def test_svg_logo_kan_geen_script_draaien(self, app):
        svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
        with srv._data_lock:
            srv._write_json('app_logo_icoon', {})
            srv._write_json('app_logo', 'data:image/svg+xml;base64,' + base64.b64encode(svg).decode())
        try:
            with urllib.request.urlopen(app + '/api/app_icoon') as r:
                csp = r.headers['Content-Security-Policy']
            assert "default-src 'none'" in csp and 'sandbox' in csp and 'script' not in csp
        finally:
            with srv._data_lock:
                srv._write_json('app_logo', None)

    # ── sessies ────────────────────────────────────────────────────────────
    def _sessies(self, monkeypatch, lijst):
        monkeypatch.setattr(srv, '_ha_gebruikerslijst', lambda: lijst)
        with srv._sessie_lock:
            srv._sessies.clear()
        return srv._sessie_maak('jan', lang=True), srv._sessie_maak('piet', lang=True)

    def test_vertrokken_gebruiker_verliest_zijn_sessie(self, app, monkeypatch):
        jan, piet = self._sessies(monkeypatch, [{'naam': 'Jan', 'gebruikersnaam': 'Jan', 'eigenaar': True}])
        assert srv._sessies_controleer() == 1
        assert srv._sessie_gebruiker(jan) == 'jan'      # hoofdletters doen er niet toe
        assert srv._sessie_gebruiker(piet) is None

    @pytest.mark.parametrize('lijst', [None, [], [{'naam': 'X', 'gebruikersnaam': '', 'eigenaar': False}]])
    def test_onleesbare_gebruikerslijst_logt_niemand_uit(self, app, monkeypatch, lijst):
        jan, piet = self._sessies(monkeypatch, lijst)
        assert srv._sessies_controleer() == 0
        assert srv._sessie_gebruiker(jan) and srv._sessie_gebruiker(piet)


class TestBackupRuimte:
    """Bijlagen kwamen elke dag opnieuw in de backup, en bij een volle schijf werd
    het opruimen overgeslagen (dat stond erna)."""

    @pytest.fixture()
    def mappen(self, app, tmp_path, monkeypatch):
        for naam, attr in (('backups', 'BACKUP_DIR'), ('uploads', 'UPLOAD_DIR'), ('audit', 'AUDIT_DIR')):
            pad = tmp_path / naam
            pad.mkdir()
            monkeypatch.setattr(srv, attr, pad)
        offsite = tmp_path / 'backup' / 'brewadmin'
        offsite.mkdir(parents=True)
        monkeypatch.setattr(srv, 'OFFSITE_BACKUP_DIR', offsite)
        (srv.UPLOAD_DIR / 'factuur.pdf').write_bytes(b'%PDF-1 inhoud')
        return offsite

    def _gisteren(self) -> str:
        """Maak de dagmap van vandaag die van gisteren."""
        vandaag = srv._run_backup()
        gisteren = (datetime.date.fromisoformat(vandaag) - datetime.timedelta(days=1)).isoformat()
        (srv.BACKUP_DIR / vandaag).rename(srv.BACKUP_DIR / gisteren)
        return gisteren

    def test_bijlage_staat_een_keer_op_schijf(self, mappen):
        gisteren = self._gisteren()
        (srv.UPLOAD_DIR / 'nieuw.pdf').write_bytes(b'%PDF-1 nieuw')
        vandaag = srv._run_backup()
        oud = srv.BACKUP_DIR / gisteren / 'uploads'
        nu = srv.BACKUP_DIR / vandaag / 'uploads'
        assert (nu / 'factuur.pdf').stat().st_ino == (oud / 'factuur.pdf').stat().st_ino
        assert (nu / 'factuur.pdf').stat().st_ino != (srv.UPLOAD_DIR / 'factuur.pdf').stat().st_ino
        assert (nu / 'nieuw.pdf').read_bytes() == b'%PDF-1 nieuw'
        # De oude dagmap opruimen laat de nieuwe heel, en andersom.
        shutil.rmtree(srv.BACKUP_DIR / gisteren)
        assert (nu / 'factuur.pdf').read_bytes() == b'%PDF-1 inhoud'

    def test_gewijzigd_bestand_raakt_de_vorige_backup_niet(self, mappen):
        pad = srv.AUDIT_DIR / 'audit_2026-12.jsonl'
        pad.write_text('{"n":1}\n')
        gisteren = self._gisteren()
        srv._run_backup()
        with pad.open('a') as f:
            f.write('{"n":2}\n')
        vandaag = srv._run_backup()
        assert (srv.BACKUP_DIR / gisteren / 'audit' / pad.name).read_text() == '{"n":1}\n'
        assert (srv.BACKUP_DIR / vandaag / 'audit' / pad.name).read_text() == '{"n":1}\n{"n":2}\n'

    def test_offsite_bijlagen_naast_de_zip(self, mappen):
        vandaag = srv._run_backup()
        with zipfile.ZipFile(mappen / f'brewadmin_backup_{vandaag}.zip') as zf:
            namen = zf.namelist()
        assert srv.DB_NAAM in namen and not any('factuur.pdf' in n for n in namen)
        assert (mappen / 'bijlagen' / 'factuur.pdf').read_bytes() == b'%PDF-1 inhoud'
        # Verwijderd in de app: de kopie op het andere volume blijft.
        (srv.UPLOAD_DIR / 'factuur.pdf').unlink()
        srv._run_backup()
        assert (mappen / 'bijlagen' / 'factuur.pdf').exists()

    def test_download_zip_houdt_de_bijlagen(self, mappen):
        vandaag = srv._run_backup()
        with zipfile.ZipFile(io.BytesIO(srv._backup_to_zip(vandaag))) as zf:
            assert zf.read('uploads/factuur.pdf') == b'%PDF-1 inhoud'

    def test_volle_schijf_ruimt_toch_op(self, mappen, monkeypatch):
        gedaan = []

        def vol():
            gedaan.append('backup')
            raise OSError(28, 'No space left on device')
        monkeypatch.setattr(srv, '_run_backup', vol)
        for naam in ('_cleanup_backups', '_cleanup_offsite_backups', '_versleutel_bestaande_backups', '_cleanup_audit'):
            def stap(naam=naam):
                gedaan.append(naam)
            stap.__name__ = naam
            monkeypatch.setattr(srv, naam, stap)
        srv._backup_ronde_alles()
        assert gedaan == ['_cleanup_backups', '_cleanup_offsite_backups', 'backup',
                          '_versleutel_bestaande_backups', '_cleanup_audit']


class TestCommitDelta:
    """`deltas` in /api/commit: alleen de gewijzigde records, met dezelfde
    controles als een hele key (de app gebruikt dit als de pagina sluit)."""

    def _versie(self, app, key):
        return req(app, 'GET', f'/api/data/{key}')[2]['X-Data-Version']

    @pytest.fixture()
    def lijst(self, app):
        status, _, _ = req(app, 'POST', '/api/data/klanten', body=[{'id': 1, 'naam': 'A'}, {'id': 2, 'naam': 'B'}])
        assert status == 200
        return self._versie(app, 'klanten')

    def test_past_toe_samen_met_een_hele_key(self, app, lijst):
        versie_tag = self._versie(app, 'recepten_tag_volgorde')
        status, body, _ = req(app, 'POST', '/api/commit', body={
            'data': {'recepten_tag_volgorde': ['x']},
            'deltas': {'klanten': {'upsert': [{'id': 2, 'naam': 'B2'}, {'id': 3, 'naam': 'C'}], 'delete': [1]}},
            'versions': {'klanten': lijst, 'recepten_tag_volgorde': versie_tag}})
        assert status == 200, body
        assert req(app, 'GET', '/api/data/klanten')[1] == [{'id': 2, 'naam': 'B2'}, {'id': 3, 'naam': 'C'}]
        assert body['versions']['klanten'] == self._versie(app, 'klanten')
        assert req(app, 'GET', '/api/data/recepten_tag_volgorde')[1] == ['x']

    def test_versieconflict_schrijft_niets(self, app, lijst):
        status, body, _ = req(app, 'POST', '/api/commit', body={
            'data': {}, 'deltas': {'klanten': {'upsert': [{'id': 9}], 'delete': []}}, 'versions': {'klanten': 'oud'}})
        assert status == 409 and body['conflicts'] == {'klanten': lijst}
        assert len(req(app, 'GET', '/api/data/klanten')[1]) == 2

    @pytest.mark.parametrize('delta', [
        {'upsert': [{'id': 1}, {'id': 1}], 'delete': []}, {'upsert': [{'id': 1}], 'delete': ['1']},
        {'upsert': [{'id': 1}, {'id': 1.0}], 'delete': []}, {'upsert': [{'id': 1.0}], 'delete': [1]},
        {'upsert': [{}], 'delete': []}, {'upsert': [], 'delete': [None]}, {'upsert': []}, 'x', None])
    def test_kapotte_delta(self, app, lijst, delta):
        status, _, _ = req(app, 'POST', '/api/commit', body={
            'data': {}, 'deltas': {'klanten': delta}, 'versions': {'klanten': lijst}})
        assert status == 400

    def test_kommagetal_is_dezelfde_id(self, app, lijst):
        status, body, _ = req(app, 'POST', '/api/commit', body={
            'data': {}, 'deltas': {'klanten': {'upsert': [{'id': 1.0, 'naam': 'A2'}], 'delete': [2.0]}}, 'versions': {'klanten': lijst}})
        assert status == 200, body
        assert [k['naam'] for k in req(app, 'GET', '/api/data/klanten')[1]] == ['A2']

    def test_zonder_versie_of_voor_credentials_niet(self, app, lijst):
        leeg = {'upsert': [], 'delete': []}
        for key, versies in (('klanten', {}), ('smtp_creds', {'smtp_creds': 'x'})):
            status, _, _ = req(app, 'POST', '/api/commit', body={'data': {}, 'deltas': {key: leeg}, 'versions': versies})
            assert status == 400

    def test_append_only_blijft_append_only(self, app):
        regel = {'id': 77001, 'datum': '2026-12-01', 'regels': []}
        huidig = req(app, 'GET', '/api/data/journaal')[1] or []
        assert req(app, 'POST', '/api/data/journaal', body=[*huidig, regel])[0] == 200
        for delta in ({'upsert': [{**regel, 'datum': '2026-12-02'}], 'delete': []}, {'upsert': [], 'delete': [77001]}):
            status, body, _ = req(app, 'POST', '/api/commit', body={
                'data': {}, 'deltas': {'journaal': delta}, 'versions': {'journaal': self._versie(app, 'journaal')}})
            assert status == 422 and body['error'] == 'append-only'
        status, _, _ = req(app, 'POST', '/api/commit', body={
            'data': {}, 'deltas': {'journaal': {'upsert': [{**regel, 'id': 77002}], 'delete': []}},
            'versions': {'journaal': self._versie(app, 'journaal')}})
        assert status == 200


def test_halve_emoji_is_op_te_slaan(app):
    """Een tekst die middenin een emoji is afgeknipt liet het opslaan van die key
    voorgoed mislukken (UnicodeEncodeError, geen antwoord)."""
    status, _, _ = req(app, 'POST', '/api/data/klanten', body=[{'id': 1, 'naam': 'kap\ud83c'}, {'id': 2, 'naam': 'heel \U0001F37A'}])
    assert status == 200
    assert req(app, 'GET', '/api/data/klanten')[1] == [{'id': 1, 'naam': 'kap\ufffd'}, {'id': 2, 'naam': 'heel \U0001F37A'}]
