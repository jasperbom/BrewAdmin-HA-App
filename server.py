#!/usr/bin/env python3
"""
Brouwerij Admin - backend server
Serves the HTML app and stores all data in a SQLite database at
/data/brewadmin.db (ERP-plan 4.1); legacy /data/<key>.json files are
migrated into the database on first start.

Supports Home Assistant Ingress: requests arrive with a path prefix like
  /api/hassio_ingress/<TOKEN>/api/data/<key>
The server strips any prefix and looks for /api/data/<key> anywhere in the path.
"""
import base64
import datetime
import decimal
import email.message
import email.policy
import email.utils
import functools
import gzip
import hashlib
import hmac
import http.cookies
import http.server
import imaplib
import io
import ipaddress
import json
import logging
import math
import os
import sys
import re
import secrets
import shutil
import smtplib
import socket
import sqlite3
import ssl
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from collections import defaultdict
from pathlib import Path

# Overridebaar via env voor tests/dev zonder schrijfrechten op /data
# (bv. GitHub Actions-runners draaien niet als root). In de addon blijft
# dit gewoon /data.
DATA_DIR = Path(os.environ.get('BREWADMIN_DATA_DIR', '/data'))
STATIC_FILE = Path('/app/static/index.html')
MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10 MB — bescherming tegen DoS via grote requests
UPLOAD_DIR = DATA_DIR / 'inkoop_facturen'

BACKUP_DIR = DATA_DIR / 'backups'
AUDIT_DIR = DATA_DIR / 'server_audit'

DATA_DIR.mkdir(parents=True, exist_ok=True)
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
BACKUP_DIR.mkdir(parents=True, exist_ok=True)
AUDIT_DIR.mkdir(parents=True, exist_ok=True)


# ── Gestructureerde logging (ERP-plan 3.6) ────────────────────────────────
# Eén JSON-regel per gebeurtenis naar stdout (machine-leesbaar in de
# HA-addon-logs), met een vast `bron`-veld per subsysteem. Vervangt de losse
# print()-regels.

class _JsonFormatter(logging.Formatter):
    def format(self, record: logging.LogRecord) -> str:
        regel = {
            'ts': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
            'level': record.levelname.lower(),
            'msg': record.getMessage(),
        }
        velden = getattr(record, 'velden', None)
        if isinstance(velden, dict):
            regel.update(velden)
        return json.dumps(regel, ensure_ascii=False)


def _maak_logger() -> logging.Logger:
    lg = logging.getLogger('brewadmin')
    lg.setLevel(logging.INFO)
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(_JsonFormatter())
    lg.addHandler(handler)
    lg.propagate = False
    return lg


_logger = _maak_logger()


def _log(bron: str, msg: str, level: int = logging.INFO, **velden) -> None:
    _logger.log(level, msg, extra={'velden': {'bron': bron, **velden}})


# Referenties naar de achtergrondthreads, gezet in __main__ zodat /api/health
# hun status kan rapporteren. Leeg wanneer de server niet via __main__ draait
# (bv. onder pytest) — health meldt de threads dan als niet-gestart.
_threads: dict = {}
_start_tijd = time.monotonic()


def _laatste_backup_datum():
    """Datum (YYYY-MM-DD) van de nieuwste lokale backupmap, of None."""
    try:
        datums = sorted(d.name for d in BACKUP_DIR.iterdir() if d.is_dir())
        return datums[-1] if datums else None
    except OSError:
        return None

API_DATA_PREFIX = '/api/data/'
BULK_PATH = '/api/bulk'
APP_ICOON_PATH = '/api/app_icoon'
HEALTH_PATH = '/api/health'
WHOAMI_PATH = '/api/whoami'
HA_GEBRUIKERS_PATH = '/api/ha_gebruikers'
BF_API_BASE = 'https://api.brewfather.app/v2'
BF_PROXY_PREFIX = '/api/brewfather/'
BF_TEST_PATH = '/api/brewfather/test'
BF_PATCH_PREFIX = '/api/brewfather/patch/'

WC_API_PATH    = '/wp-json/wc/v3'
WC_PROXY_PREFIX = '/api/woocommerce/'
WC_PING_PATH    = '/api/woocommerce/ping'
WC_TEST_PATH    = '/api/woocommerce/test'
WC_PUT_PREFIX   = '/api/woocommerce/put/'
# Aanmaken (product, categorie, tag) — bewust een eigen prefix: een POST is
# níét idempotent en mag daarom nooit herhaald worden bij een timeout.
WC_POST_PREFIX  = '/api/woocommerce/create/'
# WooCommerce op gedeelde hosting doet over een product-PUT regelmatig meer dan
# 8 seconden (de oude limiet) — dat leverde een kale 502 op terwijl de winkel
# gewoon traag was. Ruimer wachten + één herkansing bij een tijdelijke storing.
WC_TIMEOUT      = 20
WC_POGINGEN     = 2
WC_RETRY_PAUZE  = 1.0
# Oorzaakscodes die de verbindingstest aan de app doorgeeft (zie _wc_oorzaak;
# de app vertaalt ze via utils/wcFout.ts). Alleen deze — nooit vrije tekst.
_WC_TEST_OORZAKEN = ('timeout', 'certificaat', 'tls', 'dns', 'verbinding', 'netwerk', 'doorverwijzing')

# Website-telemetrie: brouwerijcijfers naar de plugin Craftery Brouwerij op de
# webshop (zie _website_tick). Zelfde sleutel als de WooCommerce-API; de route
# begint met `wc-`, waardoor WooCommerce die sleutel zelf controleert.
WEBSITE_API_PATH      = '/wp-json/wc-craftery/v1'
WEBSITE_SUBPATH       = 'brouwerij'
WEBSITE_VOORBEELD_PATH = '/api/website/voorbeeld'
WEBSITE_TEST_PATH      = '/api/website/test'
WEBSITE_VERSTUUR_PATH  = '/api/website/verstuur'
# Brouwlog: per aangevinkte batch een release note op de webshop (zie
# _brouwlog_tick). Zelfde plugin, sleutel en namespace; een eigen route.
BROUWLOG_SUBPATH        = 'brouwlog'
BROUWLOG_VOORBEELD_PATH = '/api/website/brouwlog/voorbeeld'
BROUWLOG_TEST_PATH      = '/api/website/brouwlog/test'
BROUWLOG_VERSTUUR_PATH  = '/api/website/brouwlog/verstuur'

UPLOAD_PREFIX            = '/api/upload/'
FILE_PREFIX              = '/api/file/'
DELETE_UPLOAD_PREFIX     = '/api/delete_upload/'
DOWNLOAD_BIJLAGEN_PREFIX = '/api/download_bijlagen/'
BACKUPS_PREFIX           = '/api/backups'
BACKUPS_TRIGGER_PATH     = '/api/backups/trigger'
BACKUPS_RESTORE_PATH     = '/api/backups/restore'
CLAUDE_PROXY_PREFIX      = '/api/claude/'
ANTHROPIC_API_BASE       = 'https://api.anthropic.com'
CLAUDE_MAX_CONTENT       = 20 * 1024 * 1024  # 20 MB — PDF + images can be large
# Server-side terugval bij een weigering (`fallbacks: "default"` in het verzoek,
# zie src/utils/claudeScan.ts TERUGVAL_BETA). PDF-invoer heeft geen beta meer nodig.
CLAUDE_BETA              = 'server-side-fallback-2026-07-01'
# Het model denkt eerst na; een factuur van twee pagina's of een stel
# etiketfoto's duurt soms langer dan de oude 90 s.
CLAUDE_TIMEOUT           = 180

# Mollie-betaalproxy (betaallink op verkoopfacturen). Test-keys beginnen met
# 'test_', live-keys met 'live_'. De server voegt de key server-side toe zodat
# de browser hem nooit ziet (net als de Claude-proxy).
#
# De betaallink loopt bewust via de Payment Links API (/payment-links) en niet
# via de Payments API (/payments): een Payments-checkout is kortlevend en leidt
# na het verlopen naar de redirectUrl (de website) — op een factuur wil je juist
# een link die niet verloopt. Een betaallink verloopt standaard niet.
MOLLIE_TEST_PATH         = '/api/mollie/test'
MOLLIE_PAYMENT_PATH      = '/api/mollie/payment'
MOLLIE_API_BASE          = 'https://api.mollie.com/v2'
MOLLIE_PAYMENT_LINKS_URL = f'{MOLLIE_API_BASE}/payment-links'

HA_PROXY_PREFIX          = '/api/homeassistant/'
HA_SUPERVISOR_BASE       = 'http://supervisor/core/api'

MAIL_SEND_PATH           = '/api/mail/send'
MAIL_TEST_PATH           = '/api/mail/test'
# Facturen per e-mail (IMAP): verbindingstest (beheer) en nu ophalen (beheer + boekhouding)
INBOX_TEST_PATH          = '/api/inbox/test'
INBOX_OPHALEN_PATH       = '/api/inbox/ophalen'
NEXTNR_PATH              = '/api/nextnr'
COMMIT_PATH              = '/api/commit'
DELTA_PREFIX             = '/api/delta/'
COMMIT_MAX_KEYS          = 50
MAIL_MAX_CONTENT         = 20 * 1024 * 1024  # 20 MB — mail + attachments
MAIL_SECURITY_VALUES     = {'none', 'starttls', 'ssl'}
MAIL_EMAIL_MAX           = 254  # RFC 5321: langer is geen geldig adres
_MAIL_EMAIL_VORM         = re.compile(r'^[^@\s,;<>"]+@[^@\s,;<>"]+\.[^@\s,;<>"]+$')


class _MailEmailRe:
    """Adrestoets met een lengtegrens ervoor. De regex loopt op een adres als
    `a@.....@` kwadratisch terug en houdt daarbij de hele server vast (GIL):
    48.000 tekens = tientallen seconden, een megabyte = uren. Dat kon met één
    verzoek aan /api/mail/send, en zonder account met een From-kop in een mail
    aan het factuurpostvak."""

    @staticmethod
    def match(adres):
        if not isinstance(adres, str) or len(adres) > MAIL_EMAIL_MAX:
            return None
        return _MAIL_EMAIL_VORM.match(adres)


MAIL_EMAIL_RE            = _MailEmailRe

# Whitelist van toegestane HA service-calls. Houdt de attack-surface klein:
# alleen schrijfacties die de UI expliciet aanbiedt zijn toegestaan. Voeg een
# nieuwe service pas toe als er ook een UI-knop of automatisering voor bestaat.
#
# Per service staat hier ook welke velden mee mogen naast `entity_id`. HA kent
# in de payload ook `area_id`, `device_id`, `floor_id` en `label_id`: daarmee
# schakelde één aanroep voor een tanklamp alle lampen van een hele ruimte.
HA_ALLOWED_SERVICES = {
    ('climate', 'set_temperature'): ('temperature', 'hvac_mode', 'target_temp_low', 'target_temp_high'),
    ('climate', 'set_hvac_mode'):   ('hvac_mode',),
    ('climate', 'set_preset_mode'): ('preset_mode',),
    ('climate', 'turn_on'):         (),
    ('climate', 'turn_off'):        (),
    ('light',   'turn_on'):         ('brightness_pct', 'brightness'),
    ('light',   'turn_off'):        (),
    ('light',   'toggle'):          (),
    ('switch',  'turn_on'):         (),
    ('switch',  'turn_off'):        (),
    ('switch',  'toggle'):          (),
}

# HA-domeinen die via het list-endpoint uit te filteren zijn. Onbekende waarden
# worden afgewezen zodat de frontend niet per ongeluk (of kwaadaardig) een
# heel andere integratie kan opvragen.
HA_ALLOWED_LIST_DOMAINS = {'sensor', 'climate', 'light', 'switch', 'binary_sensor'}

_ALLOWED_EXTENSIONS = {'pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp', 'tiff', 'bmp', 'heic', 'heif'}
_CONTENT_TYPES = {
    'pdf':  'application/pdf',
    'jpg':  'image/jpeg',
    'jpeg': 'image/jpeg',
    'png':  'image/png',
    'gif':  'image/gif',
    'webp': 'image/webp',
    'tiff': 'image/tiff',
    'bmp':  'image/bmp',
    'heic': 'image/heic',
    'heif': 'image/heif',
}

# Rate limiting: max requests per window per IP. Let op: via HA-ingress
# delen álle apparaten hetzelfde gateway-IP (172.30.32.2) — de limiet moet
# dus ruim genoeg zijn voor meerdere gelijktijdige gebruikers. Sinds
# /api/bulk kost een app-start ~5 requests i.p.v. ~100; 600/min is ruim
# voor normaal gebruik en nog steeds een rem op echt misbruik. De login op
# de directe poort heeft zijn eigen, veel strengere limiet.
_RATE_WINDOW = 60   # seconds
_RATE_MAX    = 600  # requests per window
_rate_buckets: dict = defaultdict(list)


def _check_rate(ip: str) -> bool:
    now = time.monotonic()
    bucket = _rate_buckets[ip]
    _rate_buckets[ip] = [t for t in bucket if now - t < _RATE_WINDOW]
    if len(_rate_buckets[ip]) >= _RATE_MAX:
        return False
    _rate_buckets[ip].append(now)
    return True


def _retry_after(ip: str) -> int:
    # Seconden tot de oudste request in het venster vervalt (min. 1s).
    bucket = _rate_buckets.get(ip) or []
    if not bucket:
        return 1
    wait = _RATE_WINDOW - (time.monotonic() - bucket[0])
    return max(1, int(wait) + 1)


# Security headers added to every response
# X-Frame-Options: SAMEORIGIN (niet DENY) — Home Assistant ingress toont de
# addon in een iframe vanaf dezelfde origin; DENY geeft daar een wit scherm.
_SEC_HEADERS = [
    ('X-Content-Type-Options', 'nosniff'),
    ('X-Frame-Options',        'SAMEORIGIN'),
    ('Referrer-Policy',        'strict-origin-when-cross-origin'),
    ('Permissions-Policy',     'geolocation=(), microphone=(), camera=()'),
]

# Extra headers only on the HTML page. De build is volledig single-file
# (alles geïnlined door vite-plugin-singlefile), dus externe CDN's zijn niet
# nodig — alleen het eigen script en blob: voor workers. Elke extra
# whitelisted host zou een XSS toestaan om willekeurige scripts na te laden, dus
# houd deze lijst leeg. Het eigen script staat er met zijn hash in
# (`_csp_voor`): een script of `onerror=` dat via gegevens in de pagina belandt
# (een winkelomschrijving, een eigen factuurlayout) draait dan niet.
# `'wasm-unsafe-eval'` staat alleen het compileren van WebAssembly toe (de JPEG
# 2000-decoder van pdf.js in zijn worker), geen `eval` van JavaScript.
# `img-src` bevat bewust geen `https:`: een externe afbeelding is bij een XSS
# een uitlekkanaal (beacon), terwijl `connect-src` op 'self' staat. Externe
# afbeeldingen (zoals WooCommerce-productfoto's) toont de app daarom niet
# inline, alleen als link (WcProductModal, `veiligeAfbeeldingUrl`).
_CSP = (
    "default-src 'none'; "
    "script-src {script} 'wasm-unsafe-eval'; "
    "style-src 'unsafe-inline'; "
    "worker-src blob:; "
    "connect-src 'self'; "
    "img-src 'self' data: blob:; "
    "frame-src blob: 'self'; "
    "frame-ancestors 'self'; "
    "font-src 'self' data:; "
    "base-uri 'self'; "
    "form-action 'self'"
)
_SCRIPT_RE = re.compile(rb'<script\b[^>]*>(.*?)</script\s*>', re.IGNORECASE | re.DOTALL)


def _csp_voor(html: bytes) -> str:
    """De CSP voor deze pagina, met de hash van elk inline script erin. Zonder
    scripts (een onverwachte build) de oude, ruimere regel: liever een pagina die
    werkt dan een wit scherm."""
    hashes = []
    for m in _SCRIPT_RE.finditer(html):
        # De browser hasht de tekst na het gelijktrekken van de regeleinden.
        inhoud = m.group(1).replace(b'\r\n', b'\n').replace(b'\r', b'\n')
        hashes.append("'sha256-" + base64.b64encode(hashlib.sha256(inhoud).digest()).decode() + "'")
    return _CSP.format(script=' '.join(hashes) or "'unsafe-inline'")


_HTML_EXTRA = [('Cache-Control', 'no-cache, must-revalidate')]


_TRUSTED_ORIGINS = frozenset((
    'http://localhost:5173',   # Vite dev server
    'http://localhost:8099',   # production preview
    'http://127.0.0.1:5173',
    'http://127.0.0.1:8099',
))


def _trusted_origin(origin: str) -> str | None:
    """Return origin if it is a known dev/preview origin, else None."""
    return origin if origin in _TRUSTED_ORIGINS else None


# ── Statische SPA-cache (single-file build, ~6,5 MB) ──────────────────────
# De SPA-fallback in do_GET las dit bestand tot dusver bij élk verzoek
# opnieuw van schijf en stuurde het ongecomprimeerd, zonder validator — dus
# nooit een 304. Deze cache leest/comprimeert/hasht het bestand precies één
# keer per wijziging (mtime) en bewaart body, gzip-variant en een sterke
# ETag in het geheugen. De mtime-check (i.p.v. eenmalig bij import) laat een
# addon-update (nieuwe index.html) meteen doorkomen, zonder herstart-aanname.
#
# Per thema één variant (`themas`): het opgeslagen thema (`nav_theme`) gaat
# al in de <head> mee — zie `_pas_thema_toe`. De ruwe velden `body`/`gzip`/
# `etag` blijven de ongewijzigde build (terugval en tests).
_static_cache: dict = {'mtime': None, 'body': b'', 'gzip': b'', 'etag': '', 'csp': '', 'themas': {}}
_static_cache_lock = threading.Lock()

# Spiegel van NAV_THEMES in src/utils/constants.ts (alleen wat de eerste
# weergave nodig heeft). iOS 26 leest voor de statusbalk van een
# home-screen-app niet meer de `theme-color`-meta maar bemonstert de
# html-/body-achtergrond van de éérste weergave — en werkt die niet bij
# zodra App.tsx het thema via JS zet. Daarom staat het actieve thema al in
# de HTML die de server uitlevert. tests/test_server.py bewaakt dat deze
# tabel en de TypeScript-tabel gelijk blijven; een nieuw thema hoort op
# beide plaatsen.
_NAV_THEMAS: dict[str, dict[str, str]] = {
    'amber':  {'from': '#451a03', 'bg': '#fefdf5', 'accent': '#b45309', 'light': '#fde68a',
               'pale': '#fffbeb', 'text': '#78350f', 'btn': '#b45309', 'btnH': '#92400e', 'btnA': '#78350f'},
    'green':  {'from': '#052e16', 'bg': '#f4fcf7', 'accent': '#15803d', 'light': '#bbf7d0',
               'pale': '#f0fdf4', 'text': '#14532d', 'btn': '#15803d', 'btnH': '#166534', 'btnA': '#14532d'},
    'blue':   {'from': '#172554', 'bg': '#f4f8ff', 'accent': '#2563eb', 'light': '#bfdbfe',
               'pale': '#eff6ff', 'text': '#1e3a8a', 'btn': '#2563eb', 'btnH': '#1d4ed8', 'btnA': '#1e3a8a'},
    'slate':  {'from': '#020617', 'bg': '#f5f7f9', 'accent': '#64748b', 'light': '#cbd5e1',
               'pale': '#f8fafc', 'text': '#1e293b', 'btn': '#64748b', 'btnH': '#475569', 'btnA': '#334155'},
    'red':    {'from': '#450a0a', 'bg': '#fff5f5', 'accent': '#dc2626', 'light': '#fecaca',
               'pale': '#fef2f2', 'text': '#7f1d1d', 'btn': '#dc2626', 'btnH': '#b91c1c', 'btnA': '#991b1b'},
    'purple': {'from': '#2e1065', 'bg': '#f8f5ff', 'accent': '#7c3aed', 'light': '#ddd6fe',
               'pale': '#f5f3ff', 'text': '#4c1d95', 'btn': '#7c3aed', 'btnH': '#6d28d9', 'btnA': '#5b21b6'},
    'sand':   {'from': '#3d3833', 'bg': '#faf8f5', 'accent': '#7d6450', 'light': '#e8e0d5',
               'pale': '#f5f1ea', 'text': '#4a3f36', 'btn': '#7d6450', 'btnH': '#6a5442', 'btnA': '#574536'},
    # Craftery: het nieuwe ontwerp van de Craftery-webshop — inkt, papier, amber.
    'craftery': {'from': '#151311', 'bg': '#f3eee4', 'accent': '#eba640', 'light': '#f8deb4',
                 'pale': '#fffcf3', 'text': '#151311', 'btn': '#eba640', 'btnH': '#f5be62', 'btnA': '#d9a04a'},
}
# Het thema zonder (geldige) keuze; App.tsx gebruikt dezelfde standaard
# (THEMA_STANDAARD).
_THEMA_STANDAARD = 'amber'
_THEMA_STYLE_RE = re.compile(rb'<style id="thema-init"></style>')
_THEMA_COLOR_RE = re.compile(rb'(<meta name="theme-color" content=")[^"]*(")')


def _thema_naam(waarde) -> str:
    """Opgeslagen `nav_theme` → een bekende themanaam (anders de standaard)."""
    return waarde if isinstance(waarde, str) and waarde in _NAV_THEMAS else _THEMA_STANDAARD


def _thema_css(naam: str) -> str:
    """De `--t-*`-variabelen plus de html-/body-achtergrond voor de eerste
    weergave. `html:root` en `html body` winnen van de `:root`-/`body`-regels
    in de ingebouwde stylesheet (die staat later in het document). In
    home-screen-modus (display-mode: standalone) zijn html én body donker,
    zoals App.tsx ze ook zet: dat is de strook achter de klok; de root-div
    van de app houdt de lichte pagina-achtergrond."""
    th = _NAV_THEMAS[naam]
    return (
        'html:root{'
        f"--t-accent:{th['accent']};--t-light:{th['light']};--t-pale:{th['pale']};"
        f"--t-text:{th['text']};--t-btn:{th['btn']};--t-btn-h:{th['btnH']};"
        f"--t-btn-a:{th['btnA']};--t-bg:{th['bg']}}}"
        f"html{{background:{th['bg']}}}"
        f"@media (display-mode: standalone){{html,html body{{background:{th['from']}}}}}"
    )


def _pas_thema_toe(html: bytes, naam: str) -> bytes:
    """Vul de theme-color-meta en de lege `<style id="thema-init">` in
    index.html met het thema. Een build zonder die plaatshouders (of een
    andere HTML) komt ongewijzigd terug."""
    css = _thema_css(naam).encode('utf-8')
    html = _THEMA_STYLE_RE.sub(lambda _m: b'<style id="thema-init">' + css + b'</style>', html, count=1)
    kleur = _NAV_THEMAS[naam]['from'].encode('utf-8')
    return _THEMA_COLOR_RE.sub(lambda m: m.group(1) + kleur + m.group(2), html, count=1)


def _laad_static(thema: str = _THEMA_STANDAARD) -> dict:
    """Geeft de cache-entry voor dit thema terug (kopie: body/gzip/etag) en
    ververst de ruwe build bij een gewijzigde mtime of de eerste aanroep.
    Thread-safe voor de ThreadingHTTPServer. Laat FileNotFoundError
    ongemoeid doorlopen naar de aanroeper, zoals de vorige
    `STATIC_FILE.read_bytes()`."""
    mtime = STATIC_FILE.stat().st_mtime
    naam = _thema_naam(thema)
    with _static_cache_lock:
        if _static_cache['mtime'] != mtime:
            body = STATIC_FILE.read_bytes()
            _static_cache['mtime'] = mtime
            _static_cache['body'] = body
            _static_cache['gzip'] = gzip.compress(body, compresslevel=6)
            _static_cache['etag'] = '"' + hashlib.sha256(body).hexdigest()[:32] + '"'
            # Het thema verandert alleen stijl en meta, nooit het script.
            _static_cache['csp'] = _csp_voor(body)
            _static_cache['themas'] = {}
        entry = _static_cache['themas'].get(naam)
        if entry is None:
            body = _pas_thema_toe(_static_cache['body'], naam)
            if body == _static_cache['body']:
                entry = {k: _static_cache[k] for k in ('body', 'gzip', 'etag')}
            else:
                entry = {'body': body,
                         'gzip': gzip.compress(body, compresslevel=6),
                         'etag': '"' + hashlib.sha256(body).hexdigest()[:32] + '"'}
            _static_cache['themas'][naam] = entry
        return {**entry, 'csp': _static_cache['csp']}


# Wanneer de app als HA-addon draait (SUPERVISOR_TOKEN aanwezig) mag alleen de
# ingress-gateway van Home Assistant requests sturen. Zonder deze check kan
# elke andere addon/container op het interne hassio-netwerk de volledige —
# ongeauthenticeerde — API benaderen (incl. opgeslagen credentials en de
# HA service-call-proxy). Zie de HA-documentatie over ingress:
# "you must only allow connections from 172.30.32.2".
_INGRESS_GATEWAY_IP = '172.30.32.2'


def _client_allowed(ip: str) -> bool:
    """True als dit client-IP requests mag doen. Buiten HA (lokale dev,
    geen SUPERVISOR_TOKEN) is alles toegestaan; als addon alleen de
    ingress-gateway en loopback (container-interne healthchecks)."""
    if not os.environ.get('SUPERVISOR_TOKEN'):
        return True
    if ip == _INGRESS_GATEWAY_IP:
        return True
    try:
        return ipaddress.ip_address(ip).is_loopback
    except ValueError:
        return False


def _is_private_url(url: str) -> bool:
    """Block requests to private/internal IP ranges (SSRF protection)."""
    try:
        host = urllib.parse.urlparse(url).hostname or ''
        for info in socket.getaddrinfo(host, None, socket.AF_UNSPEC, socket.SOCK_STREAM):
            addr = info[4][0]
            ip = ipaddress.ip_address(addr)
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                return True
    except Exception:
        return True  # als DNS niet lukt, blokkeer
    return False


# Namen die nooit een data-key mogen zijn. `brewadmin_sessies` is de naam van
# het sessiebestand van de directe-toegangspoort: stond die naam als key in de
# database, dan maakte de opstartreparatie er echte sessies van — een rol die
# mag schrijven kon zo een sessie voor een beheerder klaarzetten. `options` is
# het bestand van de Supervisor. Geldt voor elke weg (data, commit, delta,
# restore), want ze lopen allemaal langs `_valid_key`.
_GERESERVEERDE_KEYS = frozenset(('brewadmin_sessies', 'options'))


def _valid_key(key: str) -> bool:
    return (bool(key) and all(c.isalnum() or c == '_' for c in key)
            and key not in _GERESERVEERDE_KEYS)


def _valid_upload_filename(name: str) -> bool:
    """Allow only safe characters in upload filenames; extension must be allowed."""
    if not name or len(name) > 200 or name.startswith('.'):
        return False
    if '.' not in name:
        return False
    base, ext = name.rsplit('.', 1)
    ext = ext.lower()
    if ext not in _ALLOWED_EXTENSIONS:
        return False
    return bool(base) and all(c.isalnum() or c in '-_.' for c in name)


def _extract_upload_filename(path: str, prefix: str) -> str | None:
    """Extract and validate filename from an upload/file/delete_upload path."""
    idx = path.find(prefix)
    if idx < 0:
        return None
    filename = path[idx + len(prefix):].strip('/')
    return filename if _valid_upload_filename(filename) else None


# Subpad van een proxyverzoek. Het pad zelf bestaat uit gewone segmenten: geen
# `..`, geen `//`, geen procentcodes en alleen ASCII. Anders klopt de controle
# op het pad (de richting per onderdeel, de toegestane routes) niet meer met wat
# de andere server ervan maakt.
_PROXY_PAD_RE = re.compile(r'[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*')
# Namen in de query: beginnen met een letter, plus `_fields`. Bewust streng:
# WordPress leest `?_method=DELETE` als een andere HTTP-methode, ook bij een GET.
# Daarmee kon een alleen-lezen-gebruiker producten en bestellingen uit de winkel
# verwijderen. PHP maakt van een punt of spatie in een naam een `_`, dus alles
# wat geen gewone naam is valt af.
_PROXY_NAAM_RE = re.compile(r'(?:[a-z][a-z0-9_]*(?:\[[0-9]*\])?|_fields)')


def _proxy_subpad_ok(path: str, tekens: str) -> bool:
    """Is dit een gewoon subpad + query voor een externe API? `tekens` = wat er
    naast letters en cijfers in de query mag staan."""
    pad, _, query = (path or '').partition('?')
    if not _PROXY_PAD_RE.fullmatch(pad):
        return False
    if not all((c.isascii() and c.isalnum()) or c in tekens for c in query):
        return False
    return all(_PROXY_NAAM_RE.fullmatch(urllib.parse.unquote_plus(deel.split('=', 1)[0]))
               for deel in query.split('&') if deel)


def _valid_bf_path(path: str) -> bool:
    """Een Brewfather-subpad + query, en alleen de onderdelen die de app gebruikt."""
    return (_proxy_subpad_ok(path, '-_=&.')
            and re.split(r'[/?]', path, maxsplit=1)[0] in _BF_ONDERDELEN)


def _valid_wc_path(path: str) -> bool:
    """Een WooCommerce-subpad + query."""
    return _proxy_subpad_ok(path, "-_=&.:%+,[]@~!*'()/")


# De onderdelen van de Brewfather-API die de app leest of schrijft.
_BF_ONDERDELEN = frozenset({'recipes', 'inventory', 'batches'})

# Wat de app in de winkel doet, per methode. De API-sleutel van de winkel kan
# veel meer (terugbetalingen, klanten, betaalinstellingen mét hun sleutels);
# via deze proxy kan alleen dit. Nieuwe aanroep in de app = een regel erbij.
_WC_TOEGESTAAN = {
    'GET': (
        r'products', r'products/\d+', r'products/(?:categories|tags|shipping_classes)',
        r'orders', r'orders/\d+', r'settings/advanced',
    ),
    'PUT': (r'products/\d+', r'orders/\d+'),
    'POST': (r'products', r'products/(?:categories|tags)', r'orders/\d+/notes'),
}


def _wc_toegestaan(methode: str, subpad: str) -> bool:
    """Mag deze aanroep via de proxy naar de winkel?"""
    pad = (subpad or '').partition('?')[0]
    return any(re.fullmatch(patroon, pad) for patroon in _WC_TOEGESTAAN.get(methode, ()))


def _ha_veld_ok(v) -> bool:
    """Eén waarde in een HA-service-aanroep: een korte tekst of een eindig getal."""
    if isinstance(v, bool):
        return False
    if isinstance(v, (int, float)):
        return math.isfinite(v)
    return isinstance(v, str) and len(v) <= 64


# ── Doorverwijzingen bij aanroepen met een sleutel ─────────────────────────
# urllib volgt een doorverwijzing vanzelf, stuurt de Authorization-kop dan mee
# naar het nieuwe adres (ook een ander domein) en maakt van een POST een GET
# zonder inhoud. Een verlopen of overgenomen winkeldomein kreeg zo de
# API-sleutels, en "product aanmaken" leek gelukt zonder dat er iets gebeurde.
class _VeiligeDoorverwijzing(urllib.request.HTTPRedirectHandler):
    """Volgt een doorverwijzing alleen bij een GET en binnen dezelfde host
    (met of zonder `www.`, zelfde poort) en nooit van https terug naar http.
    De rest komt terug als 3xx: naar een ander domein gaat geen verzoek en dus
    ook geen sleutel, en een dienst op internet kan de server niet naar een
    intern adres sturen (de Supervisor, een andere addon)."""

    @staticmethod
    def _host(delen) -> str:
        host = (delen.hostname or '').lower()
        return host[4:] if host.startswith('www.') else host

    @classmethod
    def _mag(cls, van: str, naar: str) -> bool:
        a, b = urllib.parse.urlsplit(van), urllib.parse.urlsplit(naar)
        standaard = {'http': 80, 'https': 443}
        if b.scheme not in standaard or (a.scheme == 'https' and b.scheme != 'https'):
            return False
        try:
            poorten = (a.port or standaard.get(a.scheme), b.port or standaard[b.scheme])
        except ValueError:
            return False
        return (cls._host(a) == cls._host(b)
                and (poorten[0] == poorten[1] or poorten == (80, 443)))

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if req.get_method() != 'GET' or not self._mag(req.full_url, newurl):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


# Voor élke `urlopen` in dit proces: er is geen aanroep die naar een ander
# domein doorverwezen hoort te worden.
urllib.request.install_opener(urllib.request.build_opener(_VeiligeDoorverwijzing()))


def _load_wc_creds() -> dict | None:
    """Read stored WooCommerce credentials; returns dict or None."""
    creds = _read_json('woocommerce_creds')
    if not isinstance(creds, dict):
        return None
    try:
        url    = str(creds.get('storeUrl', '')).strip().rstrip('/')
        key    = str(creds.get('consumerKey', '')).strip()
        secret = str(creds.get('consumerSecret', '')).strip()
        if not (url.startswith('https://') and key and secret):
            return None
        return {'url': url, 'key': key, 'secret': secret}
    except Exception:
        return None


def _wc_oorzaak(exc: BaseException) -> str:
    """Vertaal een netwerkfout naar een korte, stabiele oorzaakscode die de
    client naar een vertaalde melding mapt. Zonder deze classificatie ziet de
    gebruiker alleen 'WC 502' en is niet te zien of de winkel traag is, de
    naam niet resolvet of het certificaat stuk is."""
    # urllib verpakt de echte fout in URLError.reason — pak die eerst uit.
    while isinstance(exc, urllib.error.URLError) and isinstance(exc.reason, BaseException):
        exc = exc.reason
    if isinstance(exc, (socket.timeout, TimeoutError)):
        return 'timeout'
    if isinstance(exc, ssl.SSLCertVerificationError):
        return 'certificaat'
    if isinstance(exc, ssl.SSLError):
        return 'tls'
    if isinstance(exc, socket.gaierror):
        return 'dns'
    if isinstance(exc, (ConnectionError, OSError)):
        return 'verbinding'
    return 'netwerk'


def _wc_request(creds: dict, method: str, subpath: str, body: bytes | None = None,
                herkansing: bool = True, api_pad: str = WC_API_PATH) -> tuple[int, bytes]:
    """Make a GET, PUT or POST request to the WooCommerce REST API.

    Netwerkfouten komen terug met een oorzaakscode (`oorzaak`) i.p.v. een kale
    502; een timeout krijgt 504. GET en PUT zijn idempotent (een PUT zet
    `stock_quantity` en de overige velden op een absolute waarde), dus één
    herkansing bij een tijdelijke storing is veilig — WooCommerce op gedeelde
    hosting is regelmatig even traag of weigert kortstondig de verbinding.
    Een POST maakt iets áán: die mag nooit herhaald worden, anders staat er bij
    een trage winkel zomaar twee keer hetzelfde product (`herkansing=False`).

    `api_pad` is het REST-namespace-pad; standaard de WooCommerce-API. De
    website-telemetrie gebruikt dezelfde sleutel op de route van de plugin
    Craftery Brouwerij (`WEBSITE_API_PATH`)."""
    auth = base64.b64encode(f'{creds["key"]}:{creds["secret"]}'.encode()).decode()
    url  = f'{creds["url"]}{api_pad}/{subpath}'
    req  = urllib.request.Request(
        url,
        data=body,
        headers={
            'Authorization': f'Basic {auth}',
            'Accept':        'application/json',
            'Content-Type':  'application/json',
        },
        method=method,
    )
    oorzaak = 'netwerk'
    pogingen = WC_POGINGEN if herkansing else 1
    for poging in range(pogingen):
        try:
            with urllib.request.urlopen(req, timeout=WC_TIMEOUT) as resp:
                return resp.status, resp.read()
        except urllib.error.HTTPError as e:
            # Een doorverwijzing die we niet volgen (`_VeiligeDoorverwijzing`):
            # de aanroep is dus níét uitgevoerd, en dat moet de app zeggen.
            if 300 <= e.code < 400:
                oorzaak = 'doorverwijzing'
                break
            # Een echt antwoord van de winkel (401, 404, 500 …) — doorgeven,
            # niet opnieuw proberen: dat verandert het antwoord niet.
            return e.code, e.read() or b'{}'
        except Exception as e:
            oorzaak = _wc_oorzaak(e)
            if oorzaak in ('certificaat', 'tls', 'dns') or poging == pogingen - 1:
                break
            time.sleep(WC_RETRY_PAUZE)
    _log('woocommerce', f'{method} {subpath.split("?")[0]} mislukt: {oorzaak}')
    status = 504 if oorzaak == 'timeout' else 502
    return status, json.dumps({
        'error':   'upstream request failed',
        'oorzaak': oorzaak,
        'timeout': WC_TIMEOUT,
    }).encode()


def extract_key(path: str) -> str | None:
    """Extract data key from path, supporting ingress path prefixes."""
    path = path.split('?')[0]
    idx = path.find(API_DATA_PREFIX)
    if idx < 0:
        return None
    key = path[idx + len(API_DATA_PREFIX):].strip('/')
    return key if _valid_key(key) else None


def _claude_headers(api_key: str) -> dict:
    """Headers voor een verzoek aan de Messages API (de proxy voegt de sleutel toe)."""
    return {
        'x-api-key': api_key,
        'anthropic-version': '2023-06-01',
        'anthropic-beta': CLAUDE_BETA,
        'content-type': 'application/json',
    }


def _load_claude_creds() -> str | None:
    """Read stored Claude/Anthropic API key; returns the key string or None."""
    creds = _read_json('claude_creds')
    if not isinstance(creds, dict):
        return None
    try:
        key = str(creds.get('apiKey', '')).strip()
        return key if key.startswith('sk-ant-') else None
    except Exception:
        return None


def _load_mollie_creds() -> dict | None:
    """Read stored Mollie credentials; returns {apiKey, enabled, redirectUrl}
    of None. Een key is alleen geldig als hij met 'test_' of 'live_' begint."""
    c = _read_json('mollie_creds')
    if not isinstance(c, dict):
        return None
    key = str(c.get('apiKey', '')).strip()
    if not (key.startswith('test_') or key.startswith('live_')):
        return None
    return {
        'apiKey':      key,
        'enabled':     bool(c.get('enabled')),
        'redirectUrl': str(c.get('redirectUrl', '')).strip(),
    }


def _mollie_amount(cent) -> str | None:
    """Formatteer een bedrag in hele centen naar Mollie's 2-decimalen-string
    (bijv. 1050 → '10.50'). Weigert niet-positieve of onwaarschijnlijk grote
    bedragen (> 1 miljoen euro)."""
    if isinstance(cent, bool):
        return None
    if not isinstance(cent, int):
        try:
            cent = int(cent)
        except (TypeError, ValueError):
            return None
    if cent <= 0 or cent > 100_000_000:
        return None
    return f'{cent // 100}.{cent % 100:02d}'


def _mollie_link_url(resp_data) -> str | None:
    """Haal de deelbare betaal-URL uit een Mollie payment-links-response
    (`_links.paymentLink.href`). Geeft None als het veld ontbreekt of geen
    http(s)-URL is — de caller antwoordt dan met een nette 502."""
    if not isinstance(resp_data, dict):
        return None
    link = ((resp_data.get('_links') or {}).get('paymentLink') or {}).get('href')
    if isinstance(link, str) and link.startswith(('http://', 'https://')):
        return link
    return None


def _load_bf_creds() -> tuple[str, str] | None:
    """Read stored Brewfather credentials; returns (userId, apiKey) or None."""
    creds = _read_json('brewfather_creds')
    if not isinstance(creds, dict):
        return None
    try:
        uid = str(creds.get('userId', '')).strip()
        key = str(creds.get('apiKey', '')).strip()
        return (uid, key) if uid and key else None
    except Exception:
        return None


def _load_bf_richting() -> dict:
    """De keuze per Brewfather-onderdeel (`_bf_richting`)."""
    return _bf_richting(_read_json('brewfather_creds'))


def _load_smtp_creds() -> dict | None:
    """Read stored SMTP credentials; returns a sanitized dict or None.

    Verwacht JSON-vorm:
      {host, port, username, password, fromEmail, fromName, security, enabled}
    `security` is een van 'none', 'starttls', 'ssl'.
    """
    c = _read_json('smtp_creds')
    if not isinstance(c, dict):
        return None
    host = str(c.get('host', '')).strip()
    try:
        port = int(c.get('port', 0))
    except (TypeError, ValueError):
        return None
    if not host or port < 1 or port > 65535:
        return None
    if _is_private_url(f'http://{host}'):
        # Lokale/private SMTP-hosts blokkeren we niet: een interne mailserver
        # is een legitiem scenario voor een HA-addon. Maar we geven hier wel
        # een hint terug via False voor de privacy-check zodat aanroepers
        # kunnen besluiten dit alleen tijdens een test te accepteren. In de
        # praktijk laten we het door — alleen het _send_mail-pad gebruikt deze.
        pass
    security = str(c.get('security', 'starttls')).strip().lower()
    if security not in MAIL_SECURITY_VALUES:
        security = 'starttls'
    from_email = str(c.get('fromEmail', '')).strip()
    if from_email and not MAIL_EMAIL_RE.match(from_email):
        return None
    return {
        'host':      host,
        'port':      port,
        'username':  str(c.get('username', '')),
        'password':  str(c.get('password', '')),
        'fromEmail': from_email,
        'fromName':  str(c.get('fromName', '')).strip(),
        'security':  security,
        'enabled':   bool(c.get('enabled')),
    }


def _smtp_connect(creds: dict, timeout: float = 15.0) -> smtplib.SMTP:
    """Open een SMTP-verbinding volgens de opgegeven beveiligingsmodus.
    De caller is verantwoordelijk voor .quit()."""
    host, port, security = creds['host'], creds['port'], creds['security']
    if security == 'ssl':
        ctx = ssl.create_default_context()
        client: smtplib.SMTP = smtplib.SMTP_SSL(host, port, timeout=timeout, context=ctx)
    else:
        client = smtplib.SMTP(host, port, timeout=timeout)
    client.ehlo()
    if security == 'starttls':
        ctx = ssl.create_default_context()
        client.starttls(context=ctx)
        client.ehlo()
    if creds.get('username'):
        client.login(creds['username'], creds.get('password', ''))
    return client


def _valid_recipient_list(recipients) -> list[str] | None:
    """Valideer een lijst van e-mailadressen; max 50 ontvangers per request."""
    if isinstance(recipients, str):
        recipients = [recipients]
    if not isinstance(recipients, list) or not recipients:
        return None
    if len(recipients) > 50:
        return None
    cleaned: list[str] = []
    for r in recipients:
        if not isinstance(r, str):
            return None
        addr = r.strip()
        if not addr or not MAIL_EMAIL_RE.match(addr):
            return None
        cleaned.append(addr)
    return cleaned


_LIST_UNSUB_MAILTO_RE = re.compile(r'^mailto:[^@?\s]+@[^@?\s]+\.[^@?\s]+(\?.*)?$', re.IGNORECASE)
_LIST_UNSUB_HTTPS_RE  = re.compile(r'^https://[^/\s]+\.[^/\s]+', re.IGNORECASE)


def _list_unsubscribe(waarde) -> str | None:
    """De `List-Unsubscribe`-kop (RFC 2369) voor een afmeldlink: alleen
    `mailto:` met een adres of `https:`, hooguit 500 tekens, zonder spaties,
    hoekhaken, aanhalingstekens of stuurtekens — anders kan er een tweede kop
    in de mail komen. Spiegel van `afmeldUrl` in utils/mailVerzenden.ts.
    Geeft de kopwaarde (`<url>`) of None als de link niet deugt."""
    if not isinstance(waarde, str):
        return None
    url = waarde.strip()
    if not url or len(url) > 500 or re.search(r'[\s<>"\x00-\x1f\x7f]', url):
        return None
    if not (_LIST_UNSUB_MAILTO_RE.match(url) or _LIST_UNSUB_HTTPS_RE.match(url)):
        return None
    return f'<{url}>'


def _build_email(creds: dict, payload: dict) -> tuple[email.message.EmailMessage, list[str]] | None:
    """Bouw een EmailMessage uit de request-payload. Returns (msg, recipients)
    of None bij invalide input."""
    to_list  = _valid_recipient_list(payload.get('to'))
    if not to_list:
        return None
    cc_list  = _valid_recipient_list(payload.get('cc')) if payload.get('cc') else []
    bcc_list = _valid_recipient_list(payload.get('bcc')) if payload.get('bcc') else []
    if payload.get('cc') and cc_list is None:
        return None
    if payload.get('bcc') and bcc_list is None:
        return None

    subject = str(payload.get('subject', '')).strip()
    if not subject or len(subject) > 500:
        return None
    text_body = str(payload.get('text', ''))
    html_body = payload.get('html')
    if html_body is not None and not isinstance(html_body, str):
        return None

    msg = email.message.EmailMessage()
    from_name  = creds.get('fromName', '')
    from_email = creds.get('fromEmail') or creds.get('username', '')
    if not MAIL_EMAIL_RE.match(from_email or ''):
        return None
    msg['From']    = email.utils.formataddr((from_name, from_email)) if from_name else from_email
    msg['To']      = ', '.join(to_list)
    if cc_list:
        msg['Cc']  = ', '.join(cc_list)
    msg['Subject'] = subject
    msg['Date']    = email.utils.formatdate(localtime=True)
    msg['Message-ID'] = email.utils.make_msgid()

    reply_to = str(payload.get('replyTo', '')).strip()
    if reply_to:
        if not MAIL_EMAIL_RE.match(reply_to):
            return None
        msg['Reply-To'] = reply_to

    # Afmeldlink als kop (na-aankoopmails): het mailprogramma toont dan een
    # afmeldknop. Wie hem meestuurt maar een ongeldige waarde geeft, krijgt 400.
    if payload.get('listUnsubscribe') is not None:
        kop = _list_unsubscribe(payload.get('listUnsubscribe'))
        if kop is None:
            return None
        msg['List-Unsubscribe'] = kop
    # Afmelden met één klik (RFC 8058): de mailclient POST zelf
    # `List-Unsubscribe=One-Click` naar de https-link. Alleen bij een
    # https-link; met een mailto of zonder link weigeren we de mail (400).
    if payload.get('listUnsubscribePost') is not None:
        if payload.get('listUnsubscribePost') is not True:
            return None
        if not str(msg['List-Unsubscribe'] or '').startswith('<https://'):
            return None
        msg['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click'

    msg.set_content(text_body or ' ')
    if html_body:
        msg.add_alternative(html_body, subtype='html')

    # Bijlagen: lijst van {filename, contentBase64, mimeType?}
    attachments = payload.get('attachments') or []
    if not isinstance(attachments, list):
        return None
    if len(attachments) > 10:
        return None
    total_size = 0
    for att in attachments:
        if not isinstance(att, dict):
            return None
        fname = str(att.get('filename', '')).strip()
        if not fname or len(fname) > 200:
            return None
        # Voorkom path-componenten in de bijlagenaam — naam mag geen / of \ bevatten.
        if '/' in fname or '\\' in fname or fname.startswith('.'):
            return None
        b64 = att.get('contentBase64', '')
        if not isinstance(b64, str):
            return None
        try:
            content = base64.b64decode(b64, validate=True)
        except Exception:
            return None
        total_size += len(content)
        if total_size > 15 * 1024 * 1024:  # 15 MB totaal aan bijlagen
            return None
        mt = str(att.get('mimeType', 'application/octet-stream'))
        if '/' not in mt:
            mt = 'application/octet-stream'
        maintype, _, subtype = mt.partition('/')
        msg.add_attachment(content, maintype=maintype, subtype=subtype, filename=fname)

    # Inline images: lijst van {filename, contentBase64, mimeType, contentId}.
    # Worden via add_related op de HTML-alternative gekoppeld zodat het de
    # standaard multipart/related-structuur krijgt (Gmail, Outlook, Apple Mail).
    inline_imgs = payload.get('inlineImages') or []
    if not isinstance(inline_imgs, list):
        return None
    if len(inline_imgs) > 10:
        return None
    if inline_imgs and not html_body:
        # Inline images zonder HTML-body hebben geen verwijzingspunt.
        return None
    # Het HTML-deel één keer opzoeken en álle afbeeldingen daaraan hangen:
    # de eerste `add_related` maakt van dit deel een multipart/related, de
    # volgende komen er als broertjes bij. Opnieuw zoeken per afbeelding gaf
    # bij een tweede afbeelding (logo + WhatsApp) een related ín een related,
    # en dan vindt o.a. Apple Mail het plaatje niet: een vraagteken.
    html_part = msg.get_body(preferencelist=('html',)) if inline_imgs else None
    if inline_imgs and html_part is None:
        return None
    for img in inline_imgs:
        if not isinstance(img, dict):
            return None
        cid = str(img.get('contentId', '')).strip()
        # CID moet veilig zijn voor in een header — strikt alfanum + . _ -
        if not cid or not re.match(r'^[A-Za-z0-9._-]{1,80}$', cid):
            return None
        ifname = str(img.get('filename', '')).strip() or f'{cid}.png'
        if len(ifname) > 200 or '/' in ifname or '\\' in ifname or ifname.startswith('.'):
            return None
        ib64 = img.get('contentBase64', '')
        if not isinstance(ib64, str):
            return None
        try:
            icontent = base64.b64decode(ib64, validate=True)
        except Exception:
            return None
        total_size += len(icontent)
        if total_size > 15 * 1024 * 1024:
            return None
        imt = str(img.get('mimeType', 'image/png'))
        if not imt.startswith('image/') or '/' not in imt:
            return None
        imaintype, _, isubtype = imt.partition('/')
        # `disposition='inline'` zorgt dat strikte mailclients het beeld
        # daadwerkelijk in de body renderen i.p.v. als losse download tonen.
        html_part.add_related(icontent, maintype=imaintype, subtype=isubtype,
                              cid=f'<{cid}>', filename=ifname, disposition='inline')

    return msg, to_list + cc_list + bcc_list


# Wat de Brewfather-doorgang mag schrijven. Sinds API 3.1.0 kan een sleutel
# met schrijfrechten ook recepten, batches en voorraaditems wijzigen (ERP-punt
# S4), dus een allowlist: de voorraad van één ingrediënt (alleen het getal) en
# de status + meetwaarden van één batch (BrewAdmin is leidend en schrijft terug,
# utils/bfTerugschrijven.ts). Een nieuwe schrijfactie hoort eerst hier bij te
# komen. Brewfather negeert onbekende velden zonder melding — nog een reden om
# alleen bekende velden door te laten.
_BF_PATCH_PAD_RE = re.compile(r'^inventory/(fermentables|hops|miscs|yeasts)/[A-Za-z0-9_-]{1,64}$')
_BF_PATCH_VELDEN = frozenset({'inventory', 'inventory_adjust'})
_BF_BATCH_PAD_RE = re.compile(r'^batches/[A-Za-z0-9_-]{1,64}$')
# Spiegel van BF_STATUSSEN en BF_MEETVELDEN in src/utils/bfTerugschrijven.ts.
_BF_BATCH_STATUSSEN = ('Planning', 'Brewing', 'Fermenting', 'Conditioning', 'Completed', 'Archived')
_BF_BATCH_VELDEN = (
    'measuredOg', 'measuredFg', 'measuredPreBoilGravity', 'measuredBoilSize',
    'measuredKettleSize', 'measuredBatchSize', 'measuredBottlingSize',
    'measuredMashPh', 'measuredFermentationPh',
)
_BF_FOUT_MAX = 300  # tekens van Brewfathers eigen foutmelding


def _bf_getal_ok(v) -> bool:
    return not isinstance(v, bool) and isinstance(v, (int, float)) and math.isfinite(v)


def _bf_patch_toegestaan(subpad: str, body) -> bool:
    """Mag deze PATCH door naar Brewfather? De voorraad van één ingrediënt
    (een eindig getal), of de status en meetwaarden van één batch. Nooit een
    leeg bericht, nooit `null` (dat wist in Brewfather een gemeten waarde)."""
    if not isinstance(body, dict) or not body:
        return False
    if _BF_PATCH_PAD_RE.match(subpad or ''):
        return set(body) <= _BF_PATCH_VELDEN and all(_bf_getal_ok(v) for v in body.values())
    if _BF_BATCH_PAD_RE.match(subpad or ''):
        for k, v in body.items():
            if k == 'status':
                if v not in _BF_BATCH_STATUSSEN:
                    return False
            elif k not in _BF_BATCH_VELDEN or not _bf_getal_ok(v):
                return False
        return True
    return False


# Wat de app met Brewfather mag, per onderdeel (Instellingen → Koppelingen,
# `brewfather_creds.richting`). Spiegel van BF_RICHTING_KEUZES en
# BF_RICHTING_STANDAARD in src/utils/bfRichting.ts (pytest bewaakt dat ze gelijk
# zijn). Zonder keuze: het gedrag van vóór de instelling.
_BF_RICHTING_KEUZES = {
    'recepten': ('uit', 'lezen'),
    'ingredienten': ('uit', 'lezen'),
    'voorraad': ('uit', 'schrijven'),
    'batch_status': ('uit', 'lezen', 'schrijven'),
    'batch_metingen': ('uit', 'lezen', 'schrijven'),
}
_BF_RICHTING_STANDAARD = {
    'recepten': 'lezen',
    'ingredienten': 'lezen',
    'voorraad': 'schrijven',
    'batch_status': 'lezen',
    'batch_metingen': 'lezen',
}


def _bf_richting(creds) -> dict:
    """De keuze per onderdeel uit de opgeslagen creds; ontbrekend of ongeldig
    wordt de standaard."""
    r = creds.get('richting') if isinstance(creds, dict) else None
    if not isinstance(r, dict):
        r = {}
    uit = dict(_BF_RICHTING_STANDAARD)
    for onderdeel, keuzes in _BF_RICHTING_KEUZES.items():
        v = r.get(onderdeel)
        if isinstance(v, str) and v in keuzes:
            uit[onderdeel] = v
    return uit


def _bf_richting_fout(subpad: str, methode: str, body, richting: dict) -> str | None:
    """Het onderdeel dat deze aanroep nodig heeft maar dat niet zo aan staat;
    None = mag. Lezen: recepten, de ingrediëntenlijst (`inventory/…`) en de
    batches (zodra status of meetwaarden niet uit staan — koppelen haalt de
    lijst op). Schrijven: de voorraad, en per batch alleen de delen die op
    schrijven staan."""
    pad = (subpad or '').split('?', 1)[0].strip('/')
    deel = pad.split('/', 1)[0]
    if methode == 'GET':
        if deel == 'recipes':
            return None if richting.get('recepten') == 'lezen' else 'recepten'
        if deel == 'inventory':
            return None if richting.get('ingredienten') == 'lezen' else 'ingredienten'
        if deel == 'batches':
            koppelbaar = richting.get('batch_status') != 'uit' or richting.get('batch_metingen') != 'uit'
            return None if koppelbaar else 'batch_status'
        return None
    if _BF_PATCH_PAD_RE.match(pad):
        return None if richting.get('voorraad') == 'schrijven' else 'voorraad'
    if _BF_BATCH_PAD_RE.match(pad) and isinstance(body, dict):
        if 'status' in body and richting.get('batch_status') != 'schrijven':
            return 'batch_status'
        if any(k != 'status' for k in body) and richting.get('batch_metingen') != 'schrijven':
            return 'batch_metingen'
        return None
    return None


def _bf_retry_after(waarde) -> str | None:
    """`Retry-After` van Brewfather alleen doorgeven als het een redelijk
    aantal seconden is (0–3600); een datum of rommel laten we vallen."""
    s = str(waarde or '').strip()
    if s.isdigit() and int(s) <= 3600:
        return s
    return None


def _bf_foutmelding(code: int, raw: bytes) -> bytes:
    """Brewfathers eigen foutmelding, ingekort en zonder stuurtekens, als JSON
    voor de app: `{"error": "brewfather", "status": 429, "message": "…"}`.
    Vroeger werd elke fout een lege `{}` en zag de gebruiker alleen een code."""
    tekst = ''
    try:
        d = json.loads(raw.decode('utf-8', 'replace'))
        if isinstance(d, dict):
            tekst = str(d.get('message') or d.get('error') or d.get('msg') or '')
        elif isinstance(d, str):
            tekst = d
    except Exception:
        tekst = raw.decode('utf-8', 'replace')
        # Een HTML-foutpagina (proxy, onderhoud) is geen melding voor de gebruiker.
        if '<' in tekst:
            tekst = ''
    tekst = ''.join(c if c.isprintable() else ' ' for c in tekst)
    tekst = ' '.join(tekst.split())[:_BF_FOUT_MAX]
    return json.dumps({'error': 'brewfather', 'status': code, 'message': tekst},
                      ensure_ascii=False).encode()


def _bf_request(uid: str, api_key: str, url: str, method: str = 'GET',
                data: bytes | None = None) -> tuple[int, bytes, str | None]:
    """Make a request to the Brewfather API; returns (status, body, retry_after).

    Bij een HTTP-fout is de body Brewfathers eigen melding (`_bf_foutmelding`)
    en `retry_after` de wachttijd uit de kop, zodat de app bij een 429 zegt
    waarom en zo lang wacht als Brewfather vraagt."""
    auth = base64.b64encode(f'{uid}:{api_key}'.encode()).decode()
    headers = {'Authorization': f'Basic {auth}', 'Accept': 'application/json'}
    if data is not None:
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(
        url, data=data, headers=headers, method=method,
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, resp.read(), None
    except urllib.error.HTTPError as e:
        try:
            raw = e.read(4096) or b''
        except Exception:
            raw = b''
        retry = _bf_retry_after(e.headers.get('Retry-After') if e.headers else None)
        return e.code, _bf_foutmelding(e.code, raw), retry
    except Exception:
        return 502, json.dumps({'error': 'brewfather_onbereikbaar'}).encode(), None


# ── Backup system (AGP 7-year retention) ──────────────────────────────────

# Off-volume kopie (ERP-plan 0.5): /backup is een ándere HA-map dan /data
# (config.yaml map: backup:rw). Gaat het data-volume verloren, dan zijn de
# ZIP-backups daar nog. Bestaat de map niet (addon zonder mapping, lokale
# dev), dan wordt de off-volume stap stil overgeslagen.
OFFSITE_BACKUP_DIR = Path('/backup/brewadmin')
OFFSITE_BIJLAGEN_MAP = 'bijlagen'


_backup_run_lock = threading.Lock()


def _run_backup() -> str:
    """Exporteer alle data-keys als JSON-bestanden (zelfde vorm als vóór de
    SQLite-migratie — leesbaar en restore-baar zonder tooling) plus een
    consistente kopie van de database zelf naar /data/backups/YYYY-MM-DD/,
    samen met de upload-map met factuurbijlagen, en schrijf dezelfde snapshot
    als ZIP naar de off-volume /backup-map. Returns the backup date string.
    Eén ronde tegelijk: de handmatige knop en de dagelijkse ronde schrijven
    anders in dezelfde dagmap en db-kopie."""
    with _backup_run_lock:
        return _run_backup_ronde()


def _run_backup_ronde() -> str:
    today = datetime.date.today().isoformat()
    dest = BACKUP_DIR / today
    dest.mkdir(parents=True, exist_ok=True)
    # Alleen voor de addon-gebruiker leesbaar: 0700 op de map, 0600 op de
    # bestanden. De credentials gaan er versleuteld in (zie hierboven).
    try:
        os.chmod(dest, 0o700)
    except OSError:
        pass
    # Vóór de lock: de scrypt-afleiding van een backup-wachtwoord kost even.
    bs = _backup_sleutel_voor_versleutelen()
    conn = _db()
    # Onder _data_lock: geen schrijver halverwege de export, zodat de
    # JSON-bestanden en de db-kopie hetzelfde consistente moment vastleggen.
    with _data_lock:
        keys = [r[0] for r in conn.execute('SELECT key FROM versies ORDER BY key')]
        for key in keys:
            gelezen = _lees_key_bytes(key)
            if gelezen is None:
                continue
            inhoud = gelezen[0]
            if key in _SECURE_FIELDS:
                inhoud = _backup_geheim_bytes(key, inhoud, bs)
                if inhoud is None:
                    # Geen sleutel: liever zonder credentials dan leesbaar.
                    (dest / f'{key}.json').unlink(missing_ok=True)
                    continue
            _atomic_write_bytes(dest / f'{key}.json', inhoud)
            try:
                os.chmod(dest / f'{key}.json', 0o600)
            except OSError:
                pass
        # sqlite-backup-API: consistente kopie, ook met een open WAL.
        kopie = sqlite3.connect(str(dest / DB_NAAM))
        try:
            conn.backup(kopie)
        finally:
            kopie.close()
    # Buiten de lock: de kopie is van ons alleen. Altijd VACUUM: de backup-API
    # kopieert ook de vrije pagina's van de live db, en daar kan een eerder
    # overschreven wachtwoord nog in staan.
    _versleutel_db_kopie(dest / DB_NAAM, bs, vacuum=True)
    if bs is None and any(k in keys for k in _SECURE_FIELDS):
        _log('backup', 'geen bruikbare backup-sleutel: credentials niet in de backup',
             level=logging.ERROR)
    # Upload-bijlagen (factuur-PDF's/afbeeldingen) horen bij de administratie
    # en vallen onder dezelfde bewaarplicht — meenemen in de backup.
    vorige = _vorige_dagmap(today)
    if UPLOAD_DIR.is_dir():
        _kopieer_map(UPLOAD_DIR, dest / UPLOAD_DIR.name,
                     vorige / UPLOAD_DIR.name if vorige else None)
    # Server-audit (ERP-plan 1.5) hoort óók bij de administratie.
    if AUDIT_DIR.is_dir():
        _kopieer_map(AUDIT_DIR, dest / AUDIT_DIR.name,
                     vorige / AUDIT_DIR.name if vorige else None)
    _offsite_backup(dest, today)
    return today


def _vorige_dagmap(today: str) -> 'Path | None':
    """De nieuwste dagmap van vóór vandaag, of None."""
    mappen = [m for m in BACKUP_DIR.iterdir()
              if m.is_dir() and re.fullmatch(r'\d{4}-\d{2}-\d{2}', m.name) and m.name < today]
    return max(mappen, key=lambda m: m.name) if mappen else None


def _zelfde_bestand(a: Path, b: Path) -> bool:
    try:
        sa, sb = a.stat(), b.stat()
    except OSError:
        return False
    return sa.st_size == sb.st_size and sa.st_mtime_ns == sb.st_mtime_ns


def _kopieer_map(bron: Path, doel: Path, vorige: 'Path | None') -> None:
    """Kopie van een map in de dagmap. Een bestand dat in de vorige dagmap al zo
    stond wordt een harde link in plaats van een nieuwe kopie: de bijlagen
    veranderen nooit, en elke dag opnieuw kopiëren liet de schijf vollopen (de
    database staat op dezelfde). Elke dagmap blijft op zichzelf compleet, en
    een map opruimen haalt alleen zijn eigen verwijzing weg."""
    for f in sorted(bron.rglob('*')):
        if not f.is_file():
            continue
        rel = f.relative_to(bron)
        naar = doel / rel
        if _zelfde_bestand(f, naar):
            continue
        naar.parent.mkdir(parents=True, exist_ok=True)
        # Nooit in een bestaand bestand schrijven: dat kan een gedeelde link zijn.
        naar.unlink(missing_ok=True)
        if vorige is not None and _zelfde_bestand(f, vorige / rel):
            try:
                os.link(vorige / rel, naar)
                continue
            except OSError:
                pass  # bestandssysteem zonder harde links
        shutil.copy2(f, naar)


def _offsite_backup(dest: Path, today: str) -> None:
    """Schrijf de dag-backup als ZIP naar de HA /backup-map (ander volume).
    Atomair via tmp+rename; fouten alleen loggen zodat de lokale backup
    nooit faalt door een ontbrekende/volle backup-map.

    De bijlagen (factuur-PDF's, foto's) staan niet in elke ZIP maar één keer in
    `bijlagen/` ernaast: ze veranderen nooit, en alle ZIP's samen werden anders
    vele malen zo groot als de administratie zelf. Uit die map verdwijnt niets
    vanzelf (bewaarplicht)."""
    if not OFFSITE_BACKUP_DIR.parent.is_dir():
        return
    tmp = OFFSITE_BACKUP_DIR / f'.brewadmin_backup_{today}.zip.tmp'
    try:
        OFFSITE_BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        bijlagen = dest / UPLOAD_DIR.name
        if bijlagen.is_dir():
            apart = OFFSITE_BACKUP_DIR / OFFSITE_BIJLAGEN_MAP
            apart.mkdir(mode=0o700, exist_ok=True)
            _kopieer_map(bijlagen, apart, None)
        with zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zf:
            for f in sorted(dest.rglob('*')):
                if f.is_file() and bijlagen not in f.parents:
                    zf.write(f, str(f.relative_to(dest)))
            # De credentials in de dagmap zijn al versleuteld; het commentaar
            # zegt dat tegen _versleutel_bestaande_backups.
            zf.comment = _OFFSITE_ZIP_COMMENTAAR
        # Volledige snapshot — alleen de addon-gebruiker.
        os.chmod(tmp, 0o600)
        os.replace(tmp, OFFSITE_BACKUP_DIR / f'brewadmin_backup_{today}.zip')
    except OSError as exc:
        # Een halve ZIP op een volle schijf neemt alleen plaats in.
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
        _log('backup', f'offsite backup failed: {exc}', level=logging.ERROR)


def _cleanup_offsite_backups() -> None:
    """Zelfde retentiebeleid als de lokale backups, toegepast op de
    off-volume ZIP's."""
    if not OFFSITE_BACKUP_DIR.is_dir():
        return
    today = datetime.date.today()
    bestanden = []
    for f in sorted(OFFSITE_BACKUP_DIR.glob('brewadmin_backup_*.zip')):
        datum = f.name[len('brewadmin_backup_'):-len('.zip')]
        try:
            bestanden.append((datetime.date.fromisoformat(datum), f))
        except ValueError:
            continue
    # Zelfde ondergrens als lokaal: de nieuwste N blijven hoe dan ook staan.
    te_beoordelen = bestanden[:-_MIN_BACKUPS_BEWAREN] if _MIN_BACKUPS_BEWAREN else bestanden
    for backup_date, f in te_beoordelen:
        if not _should_keep_backup(backup_date, today):
            try:
                f.unlink()
            except OSError:
                pass


# ── Versleutelde credentials in de serverbackup (ERP-plan 5.8) ─────────────
# De snapshot moet volledig herstelbaar blijven, maar de wachtwoorden en
# API-sleutels (_SECURE_FIELDS) horen er niet leesbaar in — zeker niet in de
# offsite-ZIP op /backup, die andere addons (Samba e.d.) kunnen lezen. Elke
# creds-waarde gaat daarom als versleutelde envelop de backup in: als
# `<key>.json` én in de kv-tabel van de db-kopie (daarna VACUUM, zodat er
# geen oude leesbare pagina achterblijft).
#
# Sleutel: met de addon-optie `backup_password` een scrypt-afleiding van dat
# wachtwoord (de salt staat in de envelop) — dan zijn de credentials ook na
# verlies van het data-volume terug te halen. Zonder die optie een
# willekeurige sleutel in /data/brewadmin_backup.sleutel (0600), die zelf
# nooit in een backup komt: gaat /data verloren, dan vul je de credentials
# na het terugzetten opnieuw in; de rest van de administratie is gewoon
# herstelbaar.
#
# Alleen de standaardbibliotheek (geen AES): HMAC-SHA256 als PRF in
# tellermodus voor de sleutelstroom, encrypt-then-MAC met HMAC-SHA256 over
# kop + nonce + versleutelde tekst. Aparte deelsleutels voor versleutelen
# en authenticeren, afgeleid met HMAC.

BACKUP_SLEUTEL_NAAM = 'brewadmin_backup.sleutel'
_ENVELOP_MARKER = '__brewadmin_versleuteld__'
_ENVELOP_VERSIE = 1
_SCRYPT_PARAMS = {'n': 2 ** 15, 'r': 8, 'p': 1}
_PBKDF2_ITERATIES = 600_000
# ZIP-commentaar op een offsite-ZIP waarvan de credentials versleuteld zijn:
# de eenmalige omzetting van oude ZIP's hoeft daarna alleen dit te lezen.
_OFFSITE_ZIP_COMMENTAAR = b'brewadmin-backup; credentials versleuteld v1'
_backup_sleutel_lock = threading.Lock()
_wachtwoord_sleutel_cache: dict[tuple[str, str], bytes] = {}


class BackupOntsleutelFout(ValueError):
    """Een envelop is niet te ontsleutelen. `reden`: geen_wachtwoord,
    geen_sleutel, andere_sleutel, beschadigd."""

    def __init__(self, reden: str):
        super().__init__(reden)
        self.reden = reden


def _backup_sleutel_bestand() -> Path:
    return DATA_DIR / BACKUP_SLEUTEL_NAAM


def _backup_wachtwoord() -> str:
    """Het backup-wachtwoord uit de addon-opties (leeg = sleutelbestand)."""
    return str(_addon_opties().get('backup_password') or '')


def _sleutelbestand_sleutel(maak: bool) -> bytes | None:
    """De sleutel uit /data/brewadmin_backup.sleutel. Ontbreekt het bestand
    en is `maak` True, dan wordt er één gemaakt (0600, atomair). Een bestaand
    maar onleesbaar bestand wordt NOOIT overschreven: dan zouden alle eerdere
    backups onontsleutelbaar worden — None, de aanroeper faalt dicht."""
    pad = _backup_sleutel_bestand()
    with _backup_sleutel_lock:
        if pad.exists():
            try:
                sleutel = bytes.fromhex(pad.read_text(encoding='ascii').strip())
            except (OSError, ValueError):
                sleutel = b''
            if len(sleutel) == 32:
                return sleutel
            _log('backup', f'{BACKUP_SLEUTEL_NAAM} is onleesbaar — niet overschreven; '
                           f'credentials blijven buiten de backup', level=logging.ERROR)
            return None
        if not maak:
            return None
        sleutel = secrets.token_bytes(32)
        tmp = pad.with_name(pad.name + '.tmp')
        fd = os.open(str(tmp), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        try:
            os.write(fd, sleutel.hex().encode('ascii'))
            os.fsync(fd)
        finally:
            os.close(fd)
        os.replace(tmp, pad)
        try:
            os.chmod(pad, 0o600)
        except OSError:
            pass
        _log('backup', f'nieuwe backup-sleutel aangemaakt ({BACKUP_SLEUTEL_NAAM})')
        return sleutel


def _kdf_nieuw() -> dict:
    """KDF-parameters met een verse salt voor het backup-wachtwoord."""
    salt = base64.b64encode(secrets.token_bytes(16)).decode('ascii')
    if hasattr(hashlib, 'scrypt'):
        return {'naam': 'scrypt', **_SCRYPT_PARAMS, 'salt': salt}
    return {'naam': 'pbkdf2_sha256', 'iteraties': _PBKDF2_ITERATIES, 'salt': salt}


def _wachtwoord_sleutel(wachtwoord: str, kdf: dict) -> bytes:
    """32-byte sleutel uit het backup-wachtwoord. Parameters uit een envelop
    worden begrensd: een gemanipuleerde envelop mag de server niet laten
    vastlopen op een absurde kostenfactor."""
    if not isinstance(kdf, dict):
        raise BackupOntsleutelFout('beschadigd')
    salt_b64 = str(kdf.get('salt') or '')
    cache_key = (wachtwoord, json.dumps(kdf, sort_keys=True))
    if cache_key in _wachtwoord_sleutel_cache:
        return _wachtwoord_sleutel_cache[cache_key]
    try:
        salt = base64.b64decode(salt_b64, validate=True)
        if kdf.get('naam') == 'scrypt':
            n, r, p = int(kdf['n']), int(kdf['r']), int(kdf['p'])
            if not (2 ** 10 <= n <= 2 ** 20 and 1 <= r <= 16 and 1 <= p <= 4) or n & (n - 1):
                raise ValueError('scrypt-parameters buiten bereik')
            sleutel = hashlib.scrypt(wachtwoord.encode('utf-8'), salt=salt, n=n, r=r, p=p,
                                     maxmem=256 * 1024 * 1024, dklen=32)
        elif kdf.get('naam') == 'pbkdf2_sha256':
            iteraties = int(kdf['iteraties'])
            if not 100_000 <= iteraties <= 5_000_000:
                raise ValueError('pbkdf2-iteraties buiten bereik')
            sleutel = hashlib.pbkdf2_hmac('sha256', wachtwoord.encode('utf-8'), salt, iteraties, 32)
        else:
            raise ValueError('onbekende kdf')
    except (KeyError, TypeError, ValueError) as exc:
        raise BackupOntsleutelFout('beschadigd') from exc
    if len(_wachtwoord_sleutel_cache) > 64:
        _wachtwoord_sleutel_cache.clear()
    _wachtwoord_sleutel_cache[cache_key] = sleutel
    return sleutel


def _sleutel_id(sleutel: bytes) -> str:
    """Herkenning van de sleutel in een envelop (geen geheim: een PRF-uitvoer)."""
    return hmac.new(sleutel, b'brewadmin-backup-sleutel-id', hashlib.sha256).hexdigest()[:16]


def _deelsleutels(sleutel: bytes) -> tuple[bytes, bytes]:
    return (hmac.new(sleutel, b'brewadmin-backup-versleutelen', hashlib.sha256).digest(),
            hmac.new(sleutel, b'brewadmin-backup-authenticeren', hashlib.sha256).digest())


def _sleutelstroom(sleutel_enc: bytes, nonce: bytes, lengte: int) -> bytes:
    """HMAC-SHA256(sleutel, nonce ‖ teller) achter elkaar: een PRF in
    tellermodus. Met een verse nonce per envelop nooit hergebruikt."""
    blokken = []
    for teller in range((lengte + 31) // 32):
        blokken.append(hmac.new(sleutel_enc, nonce + teller.to_bytes(8, 'big'),
                                hashlib.sha256).digest())
    return b''.join(blokken)[:lengte]


def _envelop_kop_bytes(envelop: dict) -> bytes:
    """De geauthenticeerde kop: alles behalve nonce/data/mac, canoniek."""
    kop = {k: v for k, v in envelop.items() if k not in ('nonce', 'data', 'mac')}
    return json.dumps(kop, sort_keys=True, separators=(',', ':'), ensure_ascii=True).encode('ascii')


class _BackupSleutel:
    """De sleutel waarmee een backupronde versleutelt (één afleiding per ronde)."""

    def __init__(self, methode: str, sleutel: bytes, kdf: dict | None):
        self.methode = methode
        self.sleutel = sleutel
        self.kdf = kdf
        self.sleutel_id = _sleutel_id(sleutel)


def _backup_sleutel_voor_versleutelen() -> '_BackupSleutel | None':
    """Backup-wachtwoord uit de addon-opties, anders het sleutelbestand.
    None = geen bruikbare sleutel: dan blijven de credentials buiten de
    backup (dicht falen — nooit leesbaar wegschrijven)."""
    wachtwoord = _backup_wachtwoord()
    if wachtwoord:
        kdf = _kdf_nieuw()
        try:
            return _BackupSleutel('wachtwoord', _wachtwoord_sleutel(wachtwoord, kdf), kdf)
        except BackupOntsleutelFout:
            _log('backup', 'backup-wachtwoord: sleutelafleiding mislukt', level=logging.ERROR)
            return None
    sleutel = _sleutelbestand_sleutel(maak=True)
    return _BackupSleutel('sleutelbestand', sleutel, None) if sleutel else None


def _is_versleuteld(waarde) -> bool:
    return isinstance(waarde, dict) and waarde.get(_ENVELOP_MARKER) == _ENVELOP_VERSIE


def _versleutel_waarde(waarde, bs: '_BackupSleutel') -> dict:
    """Versleutel een (creds-)waarde tot een envelop."""
    klaar = _json_compact(waarde).encode('utf-8')
    nonce = secrets.token_bytes(16)
    enc, mac = _deelsleutels(bs.sleutel)
    geheim = bytes(a ^ b for a, b in zip(klaar, _sleutelstroom(enc, nonce, len(klaar))))
    envelop = {_ENVELOP_MARKER: _ENVELOP_VERSIE, 'methode': bs.methode, 'sleutel_id': bs.sleutel_id}
    if bs.kdf is not None:
        envelop['kdf'] = bs.kdf
    tag = hmac.new(mac, _envelop_kop_bytes(envelop) + nonce + geheim, hashlib.sha256).digest()
    envelop.update({
        'nonce': base64.b64encode(nonce).decode('ascii'),
        'data': base64.b64encode(geheim).decode('ascii'),
        'mac': base64.b64encode(tag).decode('ascii'),
    })
    return envelop


def _ontsleutel_waarde(envelop: dict):
    """Ontsleutel een envelop met het huidige backup-wachtwoord of
    sleutelbestand (wat de envelop aangeeft). Raises BackupOntsleutelFout."""
    if not _is_versleuteld(envelop):
        raise BackupOntsleutelFout('beschadigd')
    methode = envelop.get('methode')
    if methode == 'wachtwoord':
        wachtwoord = _backup_wachtwoord()
        if not wachtwoord:
            raise BackupOntsleutelFout('geen_wachtwoord')
        sleutel = _wachtwoord_sleutel(wachtwoord, envelop.get('kdf'))
    elif methode == 'sleutelbestand':
        sleutel = _sleutelbestand_sleutel(maak=False)
        if sleutel is None:
            raise BackupOntsleutelFout('geen_sleutel')
    else:
        raise BackupOntsleutelFout('beschadigd')
    if not hmac.compare_digest(_sleutel_id(sleutel), str(envelop.get('sleutel_id') or '')):
        raise BackupOntsleutelFout('andere_sleutel')
    try:
        nonce = base64.b64decode(str(envelop['nonce']), validate=True)
        geheim = base64.b64decode(str(envelop['data']), validate=True)
        tag = base64.b64decode(str(envelop['mac']), validate=True)
    except (KeyError, ValueError) as exc:
        raise BackupOntsleutelFout('beschadigd') from exc
    enc, mac = _deelsleutels(sleutel)
    verwacht = hmac.new(mac, _envelop_kop_bytes(envelop) + nonce + geheim, hashlib.sha256).digest()
    if len(nonce) != 16 or not hmac.compare_digest(verwacht, tag):
        raise BackupOntsleutelFout('beschadigd')
    klaar = bytes(a ^ b for a, b in zip(geheim, _sleutelstroom(enc, nonce, len(geheim))))
    try:
        return json.loads(klaar.decode('utf-8'))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise BackupOntsleutelFout('beschadigd') from exc


def _backup_geheim_bytes(key: str, ruw: bytes, bs: '_BackupSleutel | None') -> bytes | None:
    """Wat er van een creds-key in de backup komt: de versleutelde envelop,
    of None (overslaan) als er geen sleutel is. Een waarde die al een envelop
    is (een teruggezette db die nog niet te ontsleutelen was) gaat ongewijzigd
    mee."""
    try:
        waarde = json.loads(ruw)
    except (ValueError, UnicodeDecodeError):
        return None
    if _is_versleuteld(waarde):
        return ruw
    if bs is None:
        return None
    return _json_compact(_versleutel_waarde(waarde, bs)).encode('utf-8')


def _versleutel_db_kopie(pad: Path, bs: '_BackupSleutel | None', vacuum: bool = False) -> bool:
    """Vervang in een db-kopie elke leesbare creds-waarde door een envelop
    (zonder sleutel: haal hem eruit) en herschrijf het bestand met VACUUM,
    zodat vrije pagina's met de oude tekst verdwijnen. True = gewijzigd.
    `vacuum` forceert de herschrijving ook zonder wijziging."""
    keys = sorted(_SECURE_FIELDS)
    conn = sqlite3.connect(str(pad), timeout=30)
    try:
        # Een op zichzelf staand bestand: geen WAL-sidecars naast de kopie.
        conn.execute('PRAGMA journal_mode=DELETE')
        conn.execute('PRAGMA secure_delete=ON')
        rijen = conn.execute(
            f'SELECT key, data FROM kv WHERE key IN ({",".join("?" * len(keys))})', keys).fetchall()
        gewijzigd = False
        with conn:
            for key, data in rijen:
                nieuw = _backup_geheim_bytes(key, data.encode('utf-8'), bs)
                if nieuw is not None and nieuw.decode('utf-8') == data:
                    continue
                if nieuw is None:
                    conn.execute('DELETE FROM kv WHERE key=?', (key,))
                    conn.execute('DELETE FROM versies WHERE key=?', (key,))
                else:
                    conn.execute('UPDATE kv SET data=? WHERE key=?', (nieuw.decode('utf-8'), key))
                gewijzigd = True
        if gewijzigd or vacuum:
            conn.execute('VACUUM')
        return gewijzigd
    finally:
        conn.close()
        try:
            os.chmod(pad, 0o600)
        except OSError:
            pass


def _map_heeft_leesbare_geheimen(map_: Path) -> bool:
    """Staat er in deze dagmap nog een creds-JSON zonder envelop? (De db-kopie
    wordt vóór de JSON's omgezet, dus een omgezette JSON betekent: klaar.)"""
    for key in _SECURE_FIELDS:
        f = map_ / f'{key}.json'
        if not f.is_file():
            continue
        try:
            if not _is_versleuteld(json.loads(f.read_bytes())):
                return True
        except (OSError, ValueError):
            return True
    return False


def _versleutel_dagmap(map_: Path, bs: '_BackupSleutel') -> bool:
    """Zet een bestaande dagmap om: eerst de db-kopie, dan de JSON's."""
    if (map_ / DB_NAAM).is_file():
        _versleutel_db_kopie(map_ / DB_NAAM, bs)
    for key in _SECURE_FIELDS:
        f = map_ / f'{key}.json'
        if not f.is_file():
            continue
        nieuw = _backup_geheim_bytes(key, f.read_bytes(), bs)
        if nieuw is None:
            f.unlink()
        else:
            _atomic_write_bytes(f, nieuw)
            try:
                os.chmod(f, 0o600)
            except OSError:
                pass
    return True


def _versleutel_offsite_zip(zip_pad: Path, bs: '_BackupSleutel') -> None:
    """Herschrijf een oude offsite-ZIP met versleutelde credentials (ook in
    de db-kopie erin) en zet het ZIP-commentaar. Atomair via tmp+rename; de
    db-kopie wordt tijdelijk in /data uitgepakt, nooit op /backup."""
    geheime_namen = {f'{k}.json': k for k in _SECURE_FIELDS}
    tmp = zip_pad.with_name('.' + zip_pad.name + '.tmp')
    tmp_db = None
    try:
        with zipfile.ZipFile(zip_pad) as zin, zipfile.ZipFile(tmp, 'w', zipfile.ZIP_DEFLATED) as zout:
            for info in zin.infolist():
                if info.is_dir():
                    continue
                if info.filename in geheime_namen:
                    nieuw = _backup_geheim_bytes(geheime_namen[info.filename], zin.read(info), bs)
                    if nieuw is not None:
                        zout.writestr(zipfile.ZipInfo(info.filename, info.date_time), nieuw,
                                      compress_type=zipfile.ZIP_DEFLATED)
                    continue
                if info.filename == DB_NAAM:
                    fd, naam = tempfile.mkstemp(prefix='.backup_db_', dir=str(DATA_DIR))
                    tmp_db = Path(naam)
                    with os.fdopen(fd, 'wb') as fo, zin.open(info) as fi:
                        shutil.copyfileobj(fi, fo)
                    _versleutel_db_kopie(tmp_db, bs)
                    zout.write(tmp_db, DB_NAAM)
                    continue
                doel = zipfile.ZipInfo(info.filename, info.date_time)
                doel.compress_type = zipfile.ZIP_DEFLATED
                with zin.open(info) as fi, zout.open(doel, 'w') as fo:
                    shutil.copyfileobj(fi, fo, 1024 * 1024)
            zout.comment = _OFFSITE_ZIP_COMMENTAAR
        os.chmod(tmp, 0o600)
        os.replace(tmp, zip_pad)
    finally:
        for pad in (tmp, tmp_db):
            if pad is not None and pad.exists():
                try:
                    pad.unlink()
                except OSError:
                    pass
        if tmp_db is not None:
            for sidecar in ('-journal', '-wal', '-shm'):
                p = tmp_db.with_name(tmp_db.name + sidecar)
                if p.exists():
                    try:
                        p.unlink()
                    except OSError:
                        pass


def _versleutel_bestaande_backups() -> int:
    """Eenmalige omzetting (idempotent, draait elke backupronde mee): oude
    dagmappen en offsite-ZIP's met leesbare credentials krijgen alsnog
    enveloppen. Geeft het aantal omgezette mappen + ZIP's terug."""
    with _backup_run_lock:
        return _versleutel_bestaande_backups_ronde()


def _versleutel_bestaande_backups_ronde() -> int:
    bs = None
    omgezet = 0
    if BACKUP_DIR.is_dir():
        for map_ in sorted(BACKUP_DIR.iterdir()):
            if not map_.is_dir() or not _map_heeft_leesbare_geheimen(map_):
                continue
            bs = bs or _backup_sleutel_voor_versleutelen()
            if bs is None:
                return omgezet
            try:
                _versleutel_dagmap(map_, bs)
                omgezet += 1
            except (OSError, sqlite3.Error) as exc:
                _log('backup', f'versleutelen {map_.name} mislukt: {exc}', level=logging.ERROR)
    if OFFSITE_BACKUP_DIR.is_dir():
        for zip_pad in sorted(OFFSITE_BACKUP_DIR.glob('brewadmin_backup_*.zip')):
            try:
                with zipfile.ZipFile(zip_pad) as zf:
                    if zf.comment == _OFFSITE_ZIP_COMMENTAAR:
                        continue
            except (OSError, zipfile.BadZipFile):
                continue
            bs = bs or _backup_sleutel_voor_versleutelen()
            if bs is None:
                return omgezet
            try:
                _versleutel_offsite_zip(zip_pad, bs)
                omgezet += 1
            except (OSError, sqlite3.Error, zipfile.BadZipFile) as exc:
                _log('backup', f'versleutelen {zip_pad.name} mislukt: {exc}', level=logging.ERROR)
    if omgezet:
        _log('backup', f'credentials versleuteld in {omgezet} bestaande backup(s)')
    return omgezet


def _herstel_versleutelde_geheimen() -> None:
    """Bij de start: staat er een envelop in de live opslag (een teruggezette
    db-kopie of backup-JSON), ontsleutel hem dan met het backup-wachtwoord of
    sleutelbestand. Lukt dat niet, dan blijft hij staan (een later ingesteld
    wachtwoord kan hem alsnog openen) en toont de app lege credentials."""
    for key in sorted(_SECURE_FIELDS):
        waarde = _read_json(key)
        if not _is_versleuteld(waarde):
            continue
        try:
            klaar = _ontsleutel_waarde(waarde)
        except BackupOntsleutelFout as exc:
            _log('backup', f'{key}: versleutelde credentials niet te openen ({exc.reden}) — '
                           f'opnieuw invullen of het juiste backup_password instellen',
                 level=logging.WARNING)
            continue
        with _data_lock:
            conn = _db()
            with conn:
                _schrijf_key(conn, key, klaar)
        _audit_write('geheimen_hersteld', key, gebruiker='server')
        _log('backup', f'{key}: credentials uit de backup ontsleuteld en hersteld')


def _backup_versleuteling_status() -> dict:
    """Voor /api/health en de backupkaart: hoe de credentials in de backup
    versleuteld worden."""
    if _backup_wachtwoord():
        return {'methode': 'wachtwoord'}
    return {'methode': 'sleutelbestand',
            'sleutel_aanwezig': _backup_sleutel_bestand().exists()}


def _should_keep_backup(backup_date: datetime.date, today: datetime.date) -> bool:
    """Determine whether a backup should be retained based on AGP policy.
    - Daily backups: keep for 30 days
    - Weekly (Monday) backups: keep for 1 year
    - Monthly (1st of month) backups: keep for 7 years
    """
    age = (today - backup_date).days
    # Monthly backups (1st of month): keep 7 years
    if backup_date.day == 1 and age <= 7 * 365:
        return True
    # Weekly backups (Monday): keep 1 year
    if backup_date.weekday() == 0 and age <= 365:
        return True
    # Daily backups: keep 30 days
    if age <= 30:
        return True
    return False


# Ondergrens op de retentie: hoeveel van de nieuwste backups altijd blijven
# staan, ongeacht wat de datumregel zegt. Het hele beleid hangt aan
# `date.today()`, en springt de klok van de host vooruit (geen RTC, verkeerde
# tijdzone na een restore, NTP-glitch), dan valt elke backup ineens buiten de
# termijn en wist één ronde de lokale mappen, de kopie op het andere volume
# én het auditspoor. Een klok die achterloopt is ongevaarlijk (negatieve
# leeftijd valt binnen elke termijn); alleen vooruit is dodelijk, en juist
# dit is het vangnet dat dan overeind moet blijven.
_MIN_BACKUPS_BEWAREN = 7
_MIN_AUDIT_BEWAREN = 3


def _cleanup_backups() -> None:
    """Remove backup directories that no longer meet the retention policy."""
    if not BACKUP_DIR.is_dir():
        return
    today = datetime.date.today()
    mappen = []
    for entry in sorted(BACKUP_DIR.iterdir()):
        if not entry.is_dir():
            continue
        try:
            datetime.date.fromisoformat(entry.name)
        except ValueError:
            continue
        mappen.append(entry)
    # De nieuwste N blijven altijd staan (mapnamen zijn ISO-datums, dus
    # alfabetisch sorteren is chronologisch sorteren).
    te_beoordelen = mappen[:-_MIN_BACKUPS_BEWAREN] if _MIN_BACKUPS_BEWAREN else mappen
    for entry in te_beoordelen:
        backup_date = datetime.date.fromisoformat(entry.name)
        if not _should_keep_backup(backup_date, today):
            shutil.rmtree(entry, ignore_errors=True)


def _backup_loop(interval: float = 86400.0) -> None:
    """Background loop: run backup + cleanup once per day."""
    while True:
        _backup_ronde_alles()
        time.sleep(interval)


def _delta_vorm_ok(delta) -> bool:
    """Vorm van een delta in een commit: dezelfde eisen als `/api/delta/<key>`."""
    if not isinstance(delta, dict):
        return False
    upserts, deletes = delta.get('upsert'), delta.get('delete')
    if not isinstance(upserts, list) or not isinstance(deletes, list):
        return False
    if any(not isinstance(r, dict) or r.get('id') is None for r in upserts):
        return False
    if any(isinstance(d, (dict, list)) or d is None for d in deletes):
        return False
    ids = [_record_id_tekst(r['id']) for r in upserts]
    return len(set(ids)) == len(ids) and not set(ids) & {_record_id_tekst(d) for d in deletes}


def _pas_delta_toe(huidig, delta: dict) -> 'list | None':
    """De lijst ná de delta; None als de opgeslagen lijst zich er niet voor leent
    (geen lijst, records zonder id of met een dubbele id)."""
    if not isinstance(huidig, list):
        return None
    ids = [_record_id_tekst(r['id']) for r in huidig if isinstance(r, dict) and r.get('id') is not None]
    if len(ids) != len(huidig) or len(set(ids)) != len(ids):
        return None
    nieuw = {_record_id_tekst(r['id']): r for r in delta['upsert']}
    weg = {_record_id_tekst(d) for d in delta['delete']}
    uit = [nieuw.pop(rid, r) for rid, r in zip(ids, huidig) if rid not in weg]
    return uit + list(nieuw.values())


def _backup_ronde_alles() -> None:
    """Opruimen en backup, elke stap los: op een volle schijf mislukt de backup,
    en juist dan moet het opruimen doorgaan (het stond erna en werd overgeslagen,
    elke dag opnieuw). Daarom ook eerst opruimen."""
    for stap in (_cleanup_backups, _cleanup_offsite_backups, _run_backup,
                 _versleutel_bestaande_backups, _cleanup_audit):
        try:
            stap()
        except Exception as exc:
            _log('backup', f'{stap.__name__}: {exc}', level=logging.ERROR)


# ── Automatische gistmetingen ─────────────────────────────────────────────

_data_lock = threading.Lock()


# ── SQLite-opslaglaag (ERP-plan 4.1) ──────────────────────────────────────
# Alle app-data leeft in één SQLite-database (stdlib — past binnen de
# "stdlib only"-constraint) i.p.v. losse JSON-bestanden. De /api/data-API
# blijft ongewijzigd: GET/POST werken nog steeds met complete JSON-payloads
# en dezelfde X-Data-Version-headers. Wat de database toevoegt:
#   - échte transacties: /api/commit is één BEGIN…COMMIT i.p.v. de
#     twee-fasen tempfile+rename-aanpak van plan 1.1;
#   - WAL-concurrency: lezers blokkeren nooit op de (enkele) schrijver;
#   - rij-per-record voor array-keys (tabel `records`) — de fundering voor
#     delta-sync en deelset-query's (plan 4.3).
# Bewuste afwijkingen van het plan: één generieke `records`-tabel i.p.v.
# ~85 losse tabellen (zelfde doel, geen dynamische DDL nodig) en geen
# SQL-foreign-keys — records blijven generieke JSON-documenten, dus
# referentiële integriteit blijft app-side (checkIntegriteit, plan 1.3).
# Bestaande /data/*.json-bestanden worden bij de eerste start automatisch
# geïmporteerd en als veiligheidskopie verplaatst naar /data/json_voor_sqlite/.

DB_NAAM = 'brewadmin.db'
JSON_MIGRATIE_DIRNAAM = 'json_voor_sqlite'

_db_local = threading.local()
_db_init_lock = threading.Lock()
_db_geinitialiseerd: set[str] = set()


def _db_pad() -> Path:
    return DATA_DIR / DB_NAAM


def _chmod_db_bestanden() -> None:
    """0600 op de database en de WAL/SHM-sidecars — zelfde afscherming als
    de vroegere losse creds-bestanden (ERP-plan 0.6), nu voor de hele opslag
    omdat de credentials mee in de database zitten."""
    basis = _db_pad()
    for pad in (basis, Path(f'{basis}-wal'), Path(f'{basis}-shm')):
        if pad.exists():
            try:
                os.chmod(pad, 0o600)
            except OSError:
                pass


def _maak_schema(conn: sqlite3.Connection) -> None:
    conn.executescript('''
        CREATE TABLE IF NOT EXISTS records(
            key       TEXT    NOT NULL,
            seq       INTEGER NOT NULL,
            record_id TEXT,
            data      TEXT    NOT NULL,
            PRIMARY KEY(key, seq)
        );
        CREATE INDEX IF NOT EXISTS idx_records_key_id ON records(key, record_id);
        CREATE TABLE IF NOT EXISTS kv(
            key  TEXT PRIMARY KEY,
            data TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS versies(
            key    TEXT PRIMARY KEY,
            versie TEXT NOT NULL,
            soort  TEXT NOT NULL
        );
    ''')
    conn.commit()


def _zonder_niet_eindig(waarde):
    """Kopie van `waarde` waarin NaN/±Infinity door None vervangen zijn —
    zoals JSON.stringify ze in de browser ook als null schrijft."""
    if isinstance(waarde, float):
        return waarde if math.isfinite(waarde) else None
    if isinstance(waarde, dict):
        return {k: _zonder_niet_eindig(v) for k, v in waarde.items()}
    if isinstance(waarde, (list, tuple)):
        return [_zonder_niet_eindig(v) for v in waarde]
    return waarde


def _json_compact(waarde) -> str:
    """Compacte, deterministische JSON-serialisatie (zelfde vorm als
    JSON.stringify in de frontend).

    Nooit NaN/Infinity in de opslag: Python schrijft die als letterlijke
    `NaN`, wat geen JSON is — JSON.parse in de browser faalt dan op de hele
    key (en op /api/bulk). Inkomende data wordt al geweigerd
    (_json_laden_strikt) en HA-waarden gefilterd (_eindig_of_none); dit is
    het vangnet voor een servertick die er toch één aanlevert: die waarde
    wordt null, net als bij JSON.stringify, in plaats van een schrijffout."""
    try:
        tekst = json.dumps(waarde, ensure_ascii=False, separators=(',', ':'),
                           allow_nan=False)
    except ValueError:
        tekst = json.dumps(_zonder_niet_eindig(waarde), ensure_ascii=False,
                           separators=(',', ':'), allow_nan=False)
    return _zonder_los_surrogaat(tekst)


def _zonder_los_surrogaat(tekst: str) -> str:
    """Een halve emoji (een tekst die middenin is afgeknipt) is geen geldige
    UTF-8: het opslaan liep daarop stuk en de app bleef het eindeloos opnieuw
    proberen. Zo'n half teken wordt het vervangteken."""
    if tekst.isascii():
        return tekst
    try:
        tekst.encode('utf-8')
        return tekst
    except UnicodeEncodeError:
        return tekst.encode('utf-16', 'surrogatepass').decode('utf-16', 'replace')


def _weiger_niet_eindig(token: str):
    raise ValueError(f'niet-eindig getal in JSON: {token}')


def _eindige_float(tekst: str) -> float:
    waarde = float(tekst)
    if not math.isfinite(waarde):  # 1e999 loopt over naar inf
        raise ValueError(f'niet-eindig getal in JSON: {tekst}')
    return waarde


def _json_laden_strikt(body):
    """json.loads voor data die de opslag in gaat: weigert NaN, Infinity,
    -Infinity en een getal dat overloopt naar oneindig met een ValueError
    (de aanroeper antwoordt 400). JSON.stringify maakt zulke waarden nooit;
    alleen een zelfgebouwd verzoek kan ze sturen."""
    return json.loads(body, parse_constant=_weiger_niet_eindig,
                      parse_float=_eindige_float)


def _herstel_niet_eindige_getallen(conn: sqlite3.Connection) -> None:
    """Eenmalige opschoning bij de start: een key die van vóór de NaN-filter
    een letterlijke NaN/Infinity bevat (een HA-sensor die 'nan' meldde) was
    voor de app onleesbaar. Zulke waarden worden null en de key wordt
    herschreven — daarna is hij weer geldige JSON. Geldt voor elke key, ook
    een append-only key: een NaN had geen betekenis en was nergens leesbaar;
    null is precies wat JSON.stringify ervan maakt. Elke herstelde key komt in
    de server-audit. Draait op `conn` zelf (vanuit _db(), vóór de verbinding
    thread-lokaal klaarstaat)."""
    patroon = "(data GLOB '*NaN*' OR data GLOB '*Infinity*')"
    verdacht = [r[0] for r in conn.execute(
        f'SELECT DISTINCT key FROM records WHERE {patroon} '
        f'UNION SELECT key FROM kv WHERE {patroon}')]
    hersteld = 0
    for key in verdacht:
        rij = conn.execute('SELECT soort, versie FROM versies WHERE key=?',
                           (key,)).fetchone()
        if rij is None:
            continue
        if rij[0] == 'array':
            delen = [r[0] for r in conn.execute(
                'SELECT data FROM records WHERE key=? ORDER BY seq', (key,))]
            tekst = '[' + ','.join(delen) + ']'
        else:
            kv = conn.execute('SELECT data FROM kv WHERE key=?', (key,)).fetchone()
            if kv is None:
                continue
            tekst = kv[0]
        try:
            _json_laden_strikt(tekst)
            continue  # 'NaN' stond alleen in een tekst — niets mis
        except ValueError:
            pass
        try:
            waarde = json.loads(tekst)
        except ValueError:
            continue
        with conn:
            versie, nbytes = _schrijf_key(conn, key, waarde)  # _json_compact maakt er null van
        _audit_write('nan_herstel', key, bytes=nbytes, versie_van=rij[1],
                     versie_naar=versie)
        hersteld += 1
    if hersteld:
        _log('sqlite', f'{hersteld} key(s) met NaN/Infinity hersteld naar null',
             level=logging.WARNING)


def _schrijf_key(conn: sqlite3.Connection, key: str, waarde) -> tuple[str, int]:
    """Schrijf één key binnen de lopende transactie van `conn`. Arrays worden
    rij-per-record opgeslagen (tabel `records`), al het andere als één
    JSON-document (tabel `kv`). Retourneert (versie, payload_bytes).
    De versie is de hash over exact de bytes die _lees_key_bytes later weer
    samenstelt, zodat de optimistic-locking-headers blijven kloppen."""
    payload = _json_compact(waarde).encode('utf-8')
    versie = hashlib.sha256(payload).hexdigest()[:16]
    conn.execute('DELETE FROM records WHERE key=?', (key,))
    conn.execute('DELETE FROM kv WHERE key=?', (key,))
    if isinstance(waarde, list):
        rows = []
        for seq, el in enumerate(waarde):
            rid = None
            if isinstance(el, dict) and el.get('id') is not None:
                rid = _record_id_tekst(el['id'])
            rows.append((key, seq, rid, _json_compact(el)))
        conn.executemany(
            'INSERT INTO records(key, seq, record_id, data) VALUES(?,?,?,?)', rows)
        soort = 'array'
    else:
        conn.execute('INSERT INTO kv(key, data) VALUES(?,?)',
                     (key, payload.decode('utf-8')))
        soort = 'kv'
    conn.execute(
        'INSERT INTO versies(key, versie, soort) VALUES(?,?,?) '
        'ON CONFLICT(key) DO UPDATE SET versie=excluded.versie, soort=excluded.soort',
        (key, versie, soort))
    return versie, len(payload)


def _migreer_json_bestanden(conn: sqlite3.Connection) -> None:
    """Eenmalige migratie: importeer bestaande /data/<key>.json-bestanden in
    de database en verplaats ze daarna als veiligheidskopie naar
    json_voor_sqlite/ (buiten de data-API en de reguliere backups om).
    Idempotent: een key die al in de database staat wordt niet opnieuw
    geïmporteerd; onleesbare bestanden blijven staan en worden gelogd."""
    # Twee bestanden in /data zijn géén app-data en mogen dus nooit
    # gemigreerd of verplaatst worden:
    #   - options.json: van de Supervisor (addon-opties);
    #   - brewadmin_sessies.json: de sessie-opslag van de directe-toegangs-
    #     poort. Dat bestand wordt bij élke login opnieuw geschreven, dus de
    #     migratie is voor hem niet eenmalig: zonder deze uitzondering
    #     verhuisde iedere herstart de sessies naar json_voor_sqlite/ (en
    #     kwamen de sessietokens in de database terecht), waardoor iedereen
    #     na een addon-update of HA-herstart opnieuw moest inloggen.
    negeer = {'options', Path(SESSIE_BESTAND_NAAM).stem}
    bestanden = [f for f in sorted(DATA_DIR.glob('*.json'))
                 if f.is_file() and _valid_key(f.stem) and f.stem not in negeer]
    if not bestanden:
        return
    doel = DATA_DIR / JSON_MIGRATIE_DIRNAAM
    geimporteerd = verplaatst = 0
    for f in bestanden:
        key = f.stem
        try:
            waarde = json.loads(f.read_text(encoding='utf-8'))
        except (OSError, json.JSONDecodeError) as exc:
            _log('sqlite', f'migratie: {f.name} onleesbaar, blijft staan: {exc}',
                 level=logging.ERROR)
            continue
        if conn.execute('SELECT 1 FROM versies WHERE key=?', (key,)).fetchone() is None:
            with conn:
                _schrijf_key(conn, key, waarde)
            geimporteerd += 1
        doel.mkdir(exist_ok=True)
        bestemming = doel / f.name
        if bestemming.exists():
            bestemming = doel / f'{f.stem}.{int(time.time())}.json'
        shutil.move(str(f), str(bestemming))
        try:
            # De veiligheidskopieën kunnen credentials bevatten — zelfde
            # 0600-afscherming als de database zelf.
            os.chmod(bestemming, 0o600)
        except OSError:
            pass
        verplaatst += 1
    _log('sqlite', f'JSON-migratie: {geimporteerd} key(s) geïmporteerd, '
                   f'{verplaatst} bestand(en) verplaatst naar {doel.name}/')


def _db() -> sqlite3.Connection:
    """Thread-lokale verbinding met de database van de huidige DATA_DIR.
    De eerste verbinding per database maakt het schema aan en draait de
    JSON-migratie. Schrijvers serialiseren via _data_lock (zoals voorheen);
    dankzij WAL wachten lezers daar nooit op."""
    pad = str(_db_pad())
    conn = getattr(_db_local, 'conn', None)
    if conn is not None and getattr(_db_local, 'pad', None) == pad:
        return conn
    if conn is not None:
        try:
            conn.close()
        except sqlite3.Error:
            pass
    with _db_init_lock:
        eerste = pad not in _db_geinitialiseerd
        conn = sqlite3.connect(pad, timeout=30)
        conn.execute('PRAGMA journal_mode=WAL')
        # FULL: elke commit fsynct de WAL — financiële data mag ook bij
        # stroomuitval geen bevestigde commit verliezen.
        conn.execute('PRAGMA synchronous=FULL')
        if eerste:
            _maak_schema(conn)
            _migreer_json_bestanden(conn)
            try:
                _herstel_niet_eindige_getallen(conn)
            except sqlite3.Error as exc:
                _log('sqlite', f'NaN-opschoning mislukt: {exc}', level=logging.ERROR)
            _chmod_db_bestanden()
            _db_geinitialiseerd.add(pad)
    _db_local.conn = conn
    _db_local.pad = pad
    return conn


def _lees_key_bytes(key: str) -> tuple[bytes, str] | None:
    """Lees één key als (JSON-bytes, versie), of None wanneer de key niet
    bestaat. De array-vorm wordt uit de record-rijen samengesteld en is
    byte-identiek aan wat _schrijf_key hashte — de versie-header klopt dus
    altijd met de geserveerde inhoud."""
    conn = _db()
    rij = conn.execute('SELECT versie, soort FROM versies WHERE key=?', (key,)).fetchone()
    if rij is None:
        return None
    versie, soort = rij
    if soort == 'array':
        delen = [r[0] for r in conn.execute(
            'SELECT data FROM records WHERE key=? ORDER BY seq', (key,))]
        return ('[' + ','.join(delen) + ']').encode('utf-8'), versie
    kv = conn.execute('SELECT data FROM kv WHERE key=?', (key,)).fetchone()
    return (kv[0] if kv else 'null').encode('utf-8'), versie


def _read_json(key: str, default=None):
    """Lees een data-key uit de SQLite-opslag. Geeft default terug als de key niet bestaat."""
    gelezen = _lees_key_bytes(key)
    if gelezen is None:
        return default
    try:
        return json.loads(gelezen[0])
    except json.JSONDecodeError:
        return default


# ── Append-only server-audit (ERP-plan 1.5) ──────────────────────────────
# De client-side audit_log is via de gewone data-API herschrijfbaar en dus
# niet bewijskrachtig. De server logt daarom élke mutatie (data-POST,
# commit, nummeruitgifte) naar maandelijkse JSONL-bestanden in
# /data/server_audit/. Die map is bewust NIET bereikbaar via de data-API
# (keys kennen geen pad-scheidingstekens) — alleen te lezen op de host en
# via de backup. Audit-schrijffouten blokkeren nooit de eigenlijke write.

_audit_lock = threading.Lock()


def _audit_write(actie: str, key: str, **velden) -> None:
    entry = {
        'ts': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
        'actie': actie,
        'key': key,
        **velden,
    }
    bestand = AUDIT_DIR / f'audit_{datetime.date.today().strftime("%Y-%m")}.jsonl'
    try:
        with _audit_lock, open(bestand, 'a', encoding='utf-8') as f:
            f.write(json.dumps(entry, ensure_ascii=False) + '\n')
    except OSError:
        pass


def _cleanup_audit() -> None:
    """Verwijder audit-maandbestanden ouder dan 7 jaar (zelfde AGP-horizon
    als de backups)."""
    grens = datetime.date.today() - datetime.timedelta(days=7 * 365)
    maanden = []
    for f in sorted(AUDIT_DIR.glob('audit_*.jsonl')):
        try:
            maanden.append((datetime.datetime.strptime(
                f.name[len('audit_'):-len('.jsonl')], '%Y-%m').date(), f))
        except ValueError:
            continue
    # Zelfde ondergrens: de nieuwste maanden blijven altijd staan.
    te_beoordelen = maanden[:-_MIN_AUDIT_BEWAREN] if _MIN_AUDIT_BEWAREN else maanden
    for maand, f in te_beoordelen:
        if maand < grens.replace(day=1):
            try:
                f.unlink()
            except OSError:
                pass


# ── Lichte schemavalidatie (ERP-plan 1.4) ────────────────────────────────
# De server accepteerde elke geldige JSON onder elke key; één verkeerd
# POST-je (bv. een object waar een array hoort) maakte de app-data kapot.
# Per bekende key wordt nu minimaal het containertype afgedwongen (422 bij
# afwijking). Onbekende keys blijven vrij (voorwaartse compatibiliteit).

_KEY_TYPES = {
    # arrays (records)
    **{k: 'array' for k in (
        'ingredienten', 'lots', 'batches', 'batch_ingredienten', 'afvullingen',
        'uitslagen', 'uitleveringen', 'accijns', 'verpakkingen', 'onderdelen',
        'voorraad_log', 'voorraad_archief', 'voorraad_gesloten_bieren',
        'recepten', 'recepten_verborgen', 'recepten_gearchiveerde_tags',
        'recepten_tag_volgorde', 'recepten_gesloten_groepen', 'tanks',
        'tank_reinigingslog', 'artikelen', 'merch_artikelen',
        'merch_voorraad_log',
        'hygiene_items', 'hygiene_groups',
        'brouwdag_checklist', 'botteldag_checklist', 'batch_taken_items',
        'batch_taken_groepen', 'inkoop_facturen', 'scan_correcties',
        'inkoop_inbox', 'verkoop_facturen', 'bestellingen', 'bestelling_picks', 'afboekingen',
        'klanten', 'gist_metingen', 'carbonatie_sessies', 'verlies_registraties',
        'brouwdag_stappen', 'water_addities', 'water_profielen',
        'water_doelprofielen', 'hop_addities', 'dry_hops', 'koel_logs',
        'batch_notities', 'kapitaal_boekingen', 'kas_boekingen', 'inkoop_bestellingen', 'alt_rekeningen',
        'bank_transacties', 'bank_afschriften',
        'inventarisaties', 'audit_log', 'accijns_aangiftes', 'btw_aangiftes',
        'journaal', 'jaarafsluitingen',
        'producten', 'product_artikelen', 'haccp_schoonmaak_taken',
        'haccp_schoonmaak_log', 'haccp_ccp_definities', 'haccp_ccp_metingen',
        'haccp_capa', 'haccp_waterkwaliteit', 'haccp_ongedierte',
        'haccp_opleidingen',
        'haccp_vrijgaven', 'afvul_sessies', 'haccp_sluitcontroles',
        'haccp_etiketcontroles', 'haccp_afwijkingen', 'haccp_trace_oefeningen',
        'haccp_verkoopvrijgaven', 'haccp_incidenten', 'reinigingsmiddelen',
        'haccp_meetmiddelen',
        'locaties', 'verplaatsingen', 'btw_tarieven', 'tank_alarmen',
        'tank_setpoints',
        'ing_types', 'kosten_soorten', 'gn_codes',
        'mail_afmeldingen',
    )},
    # objecten (instellingen/koppeltabellen)
    **{k: 'object' for k in (
        'accijns_instellingen', 'btw_instellingen', 'ing_type_btw',
        'brewery_details', 'mail_templates', 'factuur_counter',
        'nummer_reeksen', 'ha_instellingen', 'notificatie_instellingen',
        'wc_import_status', 'website_telemetrie', 'website_telemetrie_status',
        'website_brouwlog', 'website_brouwlog_status',
        'inkoop_inbox_status', 'ruimteklimaat_status', 'na_aankoop_mails',
        'coldcrash_instellingen', 'planning_instellingen',
        'brouwproces_instellingen', 'bank_koppelingen', 'bank_saldi',
        'haccp_instellingen',
        'tank_statussen', 'gebruikers_rollen', 'login_instellingen',
        'app_logo_icoon',
        'brewfather_creds', 'woocommerce_creds', 'claude_creds', 'smtp_creds',
        'imap_creds', 'mollie_creds',
    )},
    # scalars
    'app_name':     'string',
    'nav_theme':    'string',
    'app_logo':     'string_or_null',
    'factuur_logo': 'string_or_null',
}


def _payload_geldig(key: str, parsed) -> bool:
    """True wanneer de payload het verwachte containertype heeft (of de key
    onbekend is)."""
    verwacht = _KEY_TYPES.get(key)
    if verwacht is None:
        return True
    if verwacht == 'array':
        return isinstance(parsed, list)
    if verwacht == 'object':
        return isinstance(parsed, dict)
    if verwacht == 'string':
        return isinstance(parsed, str)
    if verwacht == 'string_or_null':
        return parsed is None or isinstance(parsed, str)
    return True


# ── Append-only keys (ERP-plan 2.1) ──────────────────────────────────────
# Het journaal is de onveranderlijke financiële vastlegging: bestaande regels
# mogen nooit gewijzigd of verwijderd worden, alleen aangevuld (correcties
# gaan via storno-regels). De server dwingt dat af: een POST/commit die een
# bestaande regel mist of wijzigt wordt met 422 geweigerd. Aanroepen onder
# _data_lock (leest de huidige inhoud uit de database).
#
# Dezelfde eis geldt voor de HACCP-registraties van de drie kritische
# beheerspunten (handboek bijlage A.1): een opgeslagen CCP-registratie is
# bewijs richting de NVWA en mag nooit overschreven worden. Een correctie is
# een nieuwe registratie die via `vervangt_id` naar de oude verwijst.
# `afvul_sessies` staat er bewust NIET bij: een sessie wordt na het starten
# afgesloten (eindtijd + status), dus die muteert per definitie.
#
# `haccp_trace_oefeningen` valt onder dezelfde regel (handboek hoofdstuk 11):
# een vastgelegde traceeroefening toont aan dát er geoefend is en met welke
# uitkomst. Een oefening die tegenviel mag nooit achteraf worden bijgesteld —
# een correctie is een nieuwe registratie met `vervangt_id`.

_APPEND_ONLY = (
    'journaal',
    'haccp_vrijgaven', 'haccp_sluitcontroles', 'haccp_etiketcontroles',
    'haccp_afwijkingen', 'haccp_trace_oefeningen',
    # De houdtest en de vrijgave voor verkoop (1.13.52): bewijs dat het bier
    # pas na de houdtest de deur uit ging.
    'haccp_verkoopvrijgaven',
)


def _record_id_tekst(rid):
    """De id zoals de app hem ziet. `1`, `1.0` en `1e0` zijn in Python drie
    verschillende teksten, maar in de browser één en hetzelfde getal: zonder
    deze stap kwam er een tweede record met "id 1" naast het origineel, en zat
    de key daarna op slot (de app stuurt beide als `1` terug)."""
    if rid is None:
        return None
    if isinstance(rid, bool):
        return str(rid)
    if isinstance(rid, float) and rid == rid and rid not in (float('inf'), float('-inf')) \
            and rid == int(rid):
        return str(int(rid))
    return str(rid)


def _append_only_groepen(regels) -> tuple[dict, list]:
    """Regels per id (zelfde normalisatie als `record_id` in _schrijf_key:
    None of str(id)) als lijst van canonieke JSON-vormen, plus de canonieke
    vormen van elementen die geen object zijn."""
    per_id: dict = {}
    los: list = []
    for r in regels:
        canon = json.dumps(r, sort_keys=True)
        if isinstance(r, dict):
            per_id.setdefault(_record_id_tekst(r.get('id')), []).append(canon)
        else:
            los.append(canon)
    return per_id, los


def _append_only_ok(key: str, parsed) -> bool:
    """True wanneer de nieuwe payload alle bestaande regels ongewijzigd bevat
    en alleen nieuwe regels toevoegt met een eigen, unieke id. Alleen relevant
    voor keys in _APPEND_ONLY.

    Vergelijkt per id als multiset, niet via een dict: met een dict hield een
    dubbele id alleen de laatste over, zodat `[vervalsing_X, origineel_X]`
    door de controle kwam en beide records werden opgeslagen — waarna geen
    enkele payload meer kon voldoen en de key voorgoed op slot zat (422 op
    elke write, 400 op elke delta). Nu:
    - elke bestaande id moet met precies dezelfde varianten terugkomen (niets
      weglaten, wijzigen of er een variant naast zetten);
    - een nieuwe regel heeft een id die nog niet bestaat en één keer voorkomt;
    - een nieuwe regel zonder id, of een nieuw element dat geen object is,
      wordt geweigerd.
    Een key die van vóór deze controle al dubbelen bevat blijft beschrijfbaar
    zolang beide varianten ongewijzigd meekomen (de client stuurt de
    GET-stand terug) — de dubbel zelf blijft, zoals append-only hoort."""
    if key not in _APPEND_ONLY or not isinstance(parsed, list):
        return True
    huidig = _read_json(key)
    if not isinstance(huidig, list):
        huidig = []  # ook de allereerste write valt onder de controle
    oud, oud_los = _append_only_groepen(huidig)
    nieuw, nieuw_los = _append_only_groepen(parsed)
    for rid, varianten in oud.items():
        if sorted(nieuw.get(rid, [])) != sorted(varianten):
            return False
    for rid, varianten in nieuw.items():
        if rid in oud:
            continue
        if rid is None or len(varianten) > 1:
            return False
    # Elementen die geen object zijn: alleen wat er al stond mag terugkomen.
    resterend = list(oud_los)
    for canon in nieuw_los:
        if canon not in resterend:
            return False
        resterend.remove(canon)
    return True


# ── Unieke lotcodes van afvulsessies (HACCP-handboek §11.1) ─────────────
# Eén lotcode hoort bij precies één afvulsessie: een recall op L2431-B1 mag
# niet ook de flessen van een andere sessie raken. De app nummert de sessies
# zelf, maar een tweede apparaat met een oudere stand kiest dan hetzelfde
# nummer — en de conflict-samenvoeging van de client (merge.ts) neemt twee
# nieuwe records met verschillende id's gewoon allebei over. Daarom bewaakt de
# server het, onder _data_lock, in elke schrijfweg: een schrijfactie die een
# lotcode vaker laat voorkomen dan hij al stond wordt geweigerd (422). Een
# dubbele code van vóór deze controle blokkeert latere wijzigingen aan andere
# sessies niet — een sessie afsluiten moet altijd kunnen.

_LOTCODE_KEYS = ('afvul_sessies',)


def _lotcode_telling(sessies) -> dict:
    """Aantal sessies per (genormaliseerde) lotcode; lege codes tellen niet."""
    teller: dict = {}
    for s in sessies if isinstance(sessies, list) else []:
        if not isinstance(s, dict):
            continue
        code = str(s.get('lotcode') or '').strip().upper()
        if code:
            teller[code] = teller.get(code, 0) + 1
    return teller


def _lotcode_dubbel(huidig, nieuw) -> list:
    """De lotcodes die in `nieuw` dubbel voorkomen én vaker dan in `huidig`."""
    oud = _lotcode_telling(huidig)
    return sorted(code for code, n in _lotcode_telling(nieuw).items()
                  if n > 1 and n > oud.get(code, 0))


def _lotcode_guard_fout(key: str, nieuw, huidig=None) -> dict | None:
    """None = in orde, anders het 422-antwoord. Aanroepen onder _data_lock;
    zonder `huidig` wordt de opgeslagen stand gelezen."""
    if key not in _LOTCODE_KEYS or not isinstance(nieuw, list):
        return None
    if huidig is None:
        huidig = _read_json(key)
    dubbel = _lotcode_dubbel(huidig, nieuw)
    if dubbel:
        return {'error': 'lotcode_dubbel', 'reden': 'lotcode_dubbel',
                'key': key, 'lotcodes': dubbel}
    return None


# ── Secrets afschermen (ERP-plan 0.6) ────────────────────────────────────
# Credentials staan als JSON in /data, maar de gevoelige velden mogen nooit
# plaintext terug naar de browser. GET maskeert ze met een sentinel; POST
# vervangt de sentinel weer door de opgeslagen waarde (zodat de UI kan
# opslaan zonder het geheim ooit te kennen). Bestanden krijgen mode 0600.

_SECRET_SENTINEL = '__SECRET__'
_SECURE_FIELDS = {
    'brewfather_creds':  ('apiKey',),
    'woocommerce_creds': ('consumerKey', 'consumerSecret'),
    'claude_creds':      ('apiKey',),
    'smtp_creds':        ('password',),
    'imap_creds':        ('password',),
    'mollie_creds':      ('apiKey',),
}


def _mask_secrets(key: str, data):
    """Vervang gevoelige velden door de sentinel vóór verzending naar de client."""
    velden = _SECURE_FIELDS.get(key)
    if not velden or not isinstance(data, dict):
        return data
    if _is_versleuteld(data):
        # Een teruggezette backup-envelop die (nog) niet te openen was: de
        # app ziet lege credentials en vult ze opnieuw in.
        return {}
    masked = dict(data)
    for veld in velden:
        if masked.get(veld):
            masked[veld] = _SECRET_SENTINEL
    return masked


# Velden die bepalen wáár een geheim naartoe gaat (ERP-plan 5.1). Wijzigt er
# één, dan vult de server de sentinel niet meer in: anders gaat het opgeslagen
# geheim mee naar een nieuw — misschien verkeerd getypt — adres. Brewfather,
# Claude en Mollie hebben een vaste upstream en staan hier dus niet in.
# `security` hoort erbij: 'none' stuurt het wachtwoord onversleuteld.
_SECRET_BESTEMMING = {
    'woocommerce_creds': ('storeUrl',),
    'smtp_creds':        ('host', 'port', 'username', 'security'),
    'imap_creds':        ('host', 'port', 'username', 'security'),
}


class SecretBestemmingGewijzigd(ValueError):
    """Sentinel bij een gewijzigde bestemming: het geheim moet opnieuw
    ingevoerd worden (400 `secret_opnieuw_invoeren`)."""

    def __init__(self, key: str):
        super().__init__(key)
        self.key = key


def _bestemming_normaal(veld: str, waarde) -> str:
    """Vergelijkingsvorm van een bestemmingsveld, zoals de server het gebruikt
    (_load_wc_creds/_load_smtp_creds): schrijfverschillen tellen niet."""
    if veld == 'storeUrl':
        return str(waarde or '').strip().rstrip('/').lower()
    if veld == 'host':
        return str(waarde or '').strip().lower()
    if veld == 'port':
        try:
            return str(int(waarde))
        except (TypeError, ValueError):
            return ''
    if veld == 'security':
        s = str(waarde or 'starttls').strip().lower()
        return s if s in MAIL_SECURITY_VALUES else 'starttls'
    return str(waarde or '').strip()


def _unmask_secrets(key: str, data):
    """Vervang sentinel-waarden door de eerder opgeslagen geheimen (bij POST).
    Raises SecretBestemmingGewijzigd wanneer er een echt geheim ingevuld zou
    worden terwijl de bestemming (host/poort/gebruiker/beveiliging resp.
    storeUrl) afwijkt van de opgeslagen stand."""
    velden = _SECURE_FIELDS.get(key)
    if not velden or not isinstance(data, dict):
        return data
    if not any(data.get(v) == _SECRET_SENTINEL for v in velden):
        return data
    stored = _read_json(key, {})
    if not isinstance(stored, dict):
        stored = {}
    vult_geheim_in = any(data.get(v) == _SECRET_SENTINEL and stored.get(v)
                         for v in velden)
    if vult_geheim_in and any(
            _bestemming_normaal(veld, data.get(veld)) != _bestemming_normaal(veld, stored.get(veld))
            for veld in _SECRET_BESTEMMING.get(key, ())):
        raise SecretBestemmingGewijzigd(key)
    result = dict(data)
    for veld in velden:
        if result.get(veld) == _SECRET_SENTINEL:
            result[veld] = stored.get(veld, '')
    return result


def _harden_secure_files() -> None:
    """Zet bestandsrechten 0600 op de database (bevat o.a. de credentials) en
    op eventueel nog aanwezige legacy creds-JSON-bestanden (eenmalig bij start)."""
    _chmod_db_bestanden()
    for key in _SECURE_FIELDS:
        f = DATA_DIR / f'{key}.json'
        if f.exists():
            try:
                os.chmod(f, 0o600)
            except OSError:
                pass
    # De sleutel van de backupversleuteling — zelfde 0600-behandeling.
    if _backup_sleutel_bestand().exists():
        try:
            os.chmod(_backup_sleutel_bestand(), 0o600)
        except OSError:
            pass
    # Persistente sessies (bevatten sessietokens) — zelfde 0600-behandeling.
    if _sessie_bestand().exists():
        try:
            os.chmod(_sessie_bestand(), 0o600)
        except OSError:
            pass


# ── Directe toegang met HA-login (tweede poort) ──────────────────────────
# Naast de HA-ingress (poort 8099, alleen bereikbaar via de ingress-gateway)
# luistert de server op een tweede poort voor directe toegang, bv. vanaf een
# tablet in de brouwerij zonder HA-frontend. Die poort is standaard NIET
# gepubliceerd (config.yaml `ports: 8098/tcp: null`) — de gebruiker zet hem
# bewust aan in de addon-netwerkconfig. Beveiliging:
#   - login met het échte HA-account: de Supervisor valideert
#     gebruikersnaam/wachtwoord via POST http://supervisor/auth
#     (config.yaml `auth_api: true`);
#   - na login een HttpOnly/SameSite=Strict sessiecookie; standaard 24 u
#     glijdend, of 30 dagen met 'onthoud mij'. Sessies worden 0600 op schijf
#     bewaard (brewadmin_sessies.json) en bij herstart hersteld, zodat een
#     addon-update niet uitlogt;
#   - X-Remote-User-headers worden op deze poort volledig genegeerd
#     (die zijn daar spoofbaar) — de sessiegebruiker telt als gebruiker
#     voor het rollenmodel (4.2) en de audit;
#   - strenge login-rate-limit per IP tegen brute force, pogingen worden
#     geauditeerd (zonder wachtwoord).
# Buiten HA (geen SUPERVISOR_TOKEN) antwoordt login met 503 — de directe
# poort is dan onbruikbaar (lokale dev gebruikt gewoon de hoofdpoort).

DIRECT_PORT = int(os.environ.get('BREWADMIN_DIRECT_PORT', 8098))
# HA-conventie: certificaten (Let's Encrypt-/DuckDNS-addon) staan in /ssl.
SSL_DIR = Path(os.environ.get('BREWADMIN_SSL_DIR', '/ssl'))
LOGIN_PATH = '/api/login'
LOGOUT_PATH = '/api/logout'
SESSIE_COOKIE = 'brewadmin_sessie'
SESSIE_DUUR = 24 * 3600           # 24 uur, glijdend verlengd bij gebruik
SESSIE_DUUR_LANG = 30 * 24 * 3600  # 30 dagen — 'onthoud mij' bij het inloggen
# De cookie krijgt bij gebruik hoogstens eens per dag een verse Max-Age, zodat
# de browsercookie de glijdende sessie volgt (zie _sessie_cookie_vernieuwing).
SESSIE_COOKIE_VERVERS = 24 * 3600
# Sessies overleven een addon-herstart: ze staan naast de in-memory dict ook in
# een 0600-bestand in DATA_DIR (bevat sessietokens — zelfde gevoeligheid als de
# db met credentials, dus nooit via de data-API bereikbaar en nooit in backups).
SESSIE_BESTAND_NAAM = 'brewadmin_sessies.json'

_LOGIN_RATE_WINDOW = 300  # 5 minuten
_LOGIN_RATE_MAX = 5       # max mislukte pogingen per IP per venster
_login_pogingen: dict = defaultdict(list)
_login_lock = threading.Lock()

_sessies: dict = {}
_sessie_lock = threading.Lock()
_sessies_laatst_bewaard = 0.0  # monotone tijd van de laatste schrijfronde


def _login_poging_reserveer(ip: str) -> float | None:
    """Reserveer atomair een loginpoging voor dit IP, vóór de (trage)
    wachtwoordcontrole. Een lopende poging telt zo meteen mee: gelijktijdige
    verzoeken kunnen niet allemaal langs de limiet voordat er één mislukking
    geteld is. None = limiet bereikt; anders de stempel voor
    _login_poging_vrijgeven."""
    with _login_lock:
        now = time.monotonic()
        pogingen = [t for t in _login_pogingen.get(ip, ())
                    if now - t < _LOGIN_RATE_WINDOW]
        if len(pogingen) >= _LOGIN_RATE_MAX:
            _login_pogingen[ip] = pogingen
            return None
        pogingen.append(now)
        _login_pogingen[ip] = pogingen
        return now


def _login_poging_vrijgeven(ip: str, stempel: float) -> None:
    """Geef een reservering terug: alleen een échte verkeerde combinatie
    blijft meetellen (geen geslaagde login, geen backend-fout)."""
    with _login_lock:
        pogingen = _login_pogingen.get(ip)
        if not pogingen:
            return
        try:
            pogingen.remove(stempel)
        except ValueError:
            pass
        if not pogingen:
            _login_pogingen.pop(ip, None)


def _sessie_bestand() -> Path:
    """Pad naar het sessie-bestand (DATA_DIR wordt bij runtime gelezen zodat de
    testsuite met een tijdelijke DATA_DIR blijft werken)."""
    return DATA_DIR / SESSIE_BESTAND_NAAM


def _sessies_bewaar(force: bool = False) -> None:
    """Schrijf de actieve sessies atomair (0600) naar schijf. Glijdende
    verlengingen worden hooguit eens per 5 minuten weggeschreven (throttle) om
    schrijf-churn te vermijden; aanmaken/verwijderen forceert een schrijfronde."""
    global _sessies_laatst_bewaard
    now = time.monotonic()
    if not force and now - _sessies_laatst_bewaard < 300:
        return
    _sessies_laatst_bewaard = now
    with _sessie_lock:
        snapshot = {tok: dict(s) for tok, s in _sessies.items()}
    try:
        pad = _sessie_bestand()
        tmp = pad.with_suffix('.tmp')
        tmp.write_text(json.dumps(snapshot), encoding='utf-8')
        os.chmod(tmp, 0o600)
        os.replace(tmp, pad)
    except OSError as exc:
        _log('sessie', f'kon sessies niet bewaren: {exc}', level=logging.ERROR)


def _sessies_migratiekopieen_op() -> None:
    """Verwijder sessiekopieën die een oudere versie in json_voor_sqlite/ zette.
    Het zijn pure sessietokens (geen data om te bewaren) en ze horen niet als
    veiligheidskopie te blijven rondslingeren."""
    map_ = DATA_DIR / JSON_MIGRATIE_DIRNAAM
    if not map_.is_dir():
        return
    for f in map_.glob(f'{Path(SESSIE_BESTAND_NAAM).stem}*.json'):
        try:
            f.unlink()
        except OSError:
            pass


def _sessies_repareer_migratie() -> None:
    """Opruimen voor installaties die door de oude migratiebug zijn geraakt:
    daar slokte de JSON→SQLite-migratie het sessiebestand op als data-key.
    De tokens gaan uit de database en uit de migratiekopieën.

    Ze worden bewust NIET teruggezet als sessies. Wat in de database staat kan
    via de data-API geschreven zijn; er sessies van maken liet een rol met
    schrijfrecht een sessie voor een beheerder klaarzetten (zelfgekozen token,
    geldig na de eerstvolgende herstart). Wie door de oude bug was uitgelogd,
    logt één keer opnieuw in."""
    stem = Path(SESSIE_BESTAND_NAAM).stem
    try:
        gelezen = _lees_key_bytes(stem)
    except sqlite3.Error as exc:
        _log('sessie', f'kon migratie-reparatie niet uitvoeren: {exc}',
             level=logging.ERROR)
        return
    if gelezen is None:
        _sessies_migratiekopieen_op()
        return
    try:
        with _data_lock:
            conn = _db()
            with conn:
                conn.execute('DELETE FROM records WHERE key=?', (stem,))
                conn.execute('DELETE FROM kv WHERE key=?', (stem,))
                conn.execute('DELETE FROM versies WHERE key=?', (stem,))
    except sqlite3.Error as exc:
        _log('sessie', f'kon sessietokens niet uit de database halen: {exc}',
             level=logging.ERROR)
        return
    _log('sessie', 'sessietokens uit de database verwijderd (niet hersteld)',
         level=logging.WARNING)
    _sessies_migratiekopieen_op()


def _sessies_laad() -> None:
    """Herstel sessies uit het bestand bij het opstarten; verlopen sessies (op
    wandkloktijd) worden meteen weggelaten. Corrupte inhoud wordt genegeerd."""
    _sessies_repareer_migratie()
    pad = _sessie_bestand()
    try:
        if not pad.exists():
            return
        rauw = json.loads(pad.read_text(encoding='utf-8'))
    except (OSError, ValueError) as exc:
        _log('sessie', f'kon sessies niet laden: {exc}', level=logging.ERROR)
        return
    if not isinstance(rauw, dict):
        return
    now = time.time()
    geldig: dict = {}
    for tok, s in rauw.items():
        if not isinstance(s, dict):
            continue
        verloopt = s.get('verloopt')
        gebruiker = s.get('gebruiker')
        if not isinstance(verloopt, (int, float)) or not gebruiker or verloopt < now:
            continue
        duur = s.get('duur')
        if not isinstance(duur, (int, float)) or duur <= 0:
            duur = SESSIE_DUUR
        cookie = s.get('cookie')
        if not isinstance(cookie, (int, float)):
            cookie = 0.0
        geldig[tok] = {'gebruiker': gebruiker, 'verloopt': float(verloopt),
                       'duur': float(duur), 'cookie': float(cookie)}
    with _sessie_lock:
        _sessies.clear()
        _sessies.update(geldig)
    if geldig:
        _log('sessie', f'{len(geldig)} sessie(s) hersteld uit opslag')


def _sessie_maak(gebruiker: str, lang: bool = False) -> str:
    """Maak een sessie. `lang` = 'onthoud mij' (30 dagen i.p.v. 24 uur). De duur
    wordt op de sessie bewaard zodat de glijdende verlenging hem aanhoudt."""
    token = secrets.token_urlsafe(32)
    duur = SESSIE_DUUR_LANG if lang else SESSIE_DUUR
    with _sessie_lock:
        _sessies[token] = {'gebruiker': gebruiker,
                           'verloopt': time.time() + duur,
                           'duur': duur,
                           # wandkloktijd van de laatst uitgegeven cookie
                           'cookie': time.time()}
    _sessies_bewaar(force=True)
    return token


def _sessie_cookie_header(token: str, duur: float, secure: bool) -> str:
    """Set-Cookie-waarde voor een sessie. Secure zodra de poort HTTPS draait: de
    browser stuurt de cookie dan nooit over onversleuteld verkeer mee."""
    return (f'{SESSIE_COOKIE}={token}; Path=/; HttpOnly; SameSite=Strict; '
            f'Max-Age={int(duur)}' + ('; Secure' if secure else ''))


def _sessie_cookie_vernieuwing(token: str) -> float | None:
    """Geef de duur terug wanneer de browsercookie een verse Max-Age verdient,
    anders None. De sessie schuift server-side glijdend mee, maar de cookie zélf
    verliep op inlogtijd + duur: zonder deze verversing werd je na 24 uur (of 30
    dagen met 'onthoud mij') tóch uitgelogd, hoe actief je de app ook gebruikte.
    Hooguit eens per dag, zodat niet elk antwoord een Set-Cookie meesleept."""
    now = time.time()
    with _sessie_lock:
        sessie = _sessies.get(token)
        if sessie is None:
            return None
        if now - sessie.get('cookie', 0.0) < SESSIE_COOKIE_VERVERS:
            return None
        sessie['cookie'] = now
        duur = sessie.get('duur', SESSIE_DUUR)
    _sessies_bewaar(force=True)
    return duur


def _sessie_gebruiker(token: str) -> str | None:
    """Gebruiker bij dit sessietoken, of None. Geldige sessies worden glijdend
    verlengd (met de eigen duur van de sessie); verlopen sessies worden
    opgeruimd. Wandkloktijd zodat verlopen ook over een herstart heen klopt."""
    if not token:
        return None
    now = time.time()
    verwijderd = False
    with _sessie_lock:
        sessie = _sessies.get(token)
        if sessie is None:
            return None
        if sessie['verloopt'] < now:
            del _sessies[token]
            verwijderd = True
            gebruiker = None
        else:
            sessie['verloopt'] = now + sessie.get('duur', SESSIE_DUUR)
            gebruiker = sessie['gebruiker']
    # Buiten de lock persisteren (_sessies_bewaar pakt de lock zelf).
    if verwijderd:
        _sessies_bewaar(force=True)
        return None
    _sessies_bewaar()  # glijdende verlenging, throttled
    return gebruiker


def _sessie_verwijder(token: str) -> None:
    with _sessie_lock:
        bestond = _sessies.pop(token, None) is not None
    if bestond:
        _sessies_bewaar(force=True)


# ── HA-gebruikerslijst via de core-websocket ─────────────────────────────
# De REST-API van HA kent geen gebruikerslijst; die zit alleen achter het
# websocket-commando `config/auth/list`. De Supervisor proxiet
# ws://supervisor/core/websocket voor addons met homeassistant_api-recht
# (handshake: auth_required → {access_token} → auth_ok, daarna 1-op-1
# relay). Python-stdlib heeft geen websocket-client, dus hieronder een
# minimale RFC6455-implementatie voor dit ene request/response-verkeer:
# kleine tekstframes, client→server gemaskeerd, ping/pong afgehandeld.

_CORE_WS_HOST = 'supervisor'
_CORE_WS_POORT = 80
_CORE_WS_PAD = '/core/websocket'


def _ws_frame(payload: bytes) -> bytes:
    """Bouw één gemaskeerd client→server tekstframe (FIN=1)."""
    kop = 0x81  # FIN + text
    lengte = len(payload)
    if lengte < 126:
        header = bytes([kop, 0x80 | lengte])
    elif lengte < 65536:
        header = bytes([kop, 0x80 | 126]) + lengte.to_bytes(2, 'big')
    else:
        header = bytes([kop, 0x80 | 127]) + lengte.to_bytes(8, 'big')
    masker = secrets.token_bytes(4)
    gemaskeerd = bytes(b ^ masker[i % 4] for i, b in enumerate(payload))
    return header + masker + gemaskeerd


class _WsVerbinding:
    """Minimale websocket-client voor één command/response-uitwisseling."""

    def __init__(self, host: str, poort: int, pad: str, timeout: float = 10.0):
        self._sock = socket.create_connection((host, poort), timeout=timeout)
        self._rest = b''
        sleutel = base64.b64encode(secrets.token_bytes(16)).decode()
        verzoek = (f'GET {pad} HTTP/1.1\r\nHost: {host}\r\n'
                   f'Upgrade: websocket\r\nConnection: Upgrade\r\n'
                   f'Sec-WebSocket-Key: {sleutel}\r\n'
                   f'Sec-WebSocket-Version: 13\r\n\r\n')
        self._sock.sendall(verzoek.encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            chunk = self._sock.recv(4096)
            if not chunk or len(buf) > 65536:
                raise OSError('websocket-handshake mislukt')
            buf += chunk
        statusregel = buf.split(b'\r\n', 1)[0]
        if b' 101 ' not in statusregel:
            raise OSError(f'websocket-upgrade geweigerd: {statusregel[:80]!r}')
        # Bytes ná de headers horen al bij het eerste frame — bewaren.
        self._rest = buf.split(b'\r\n\r\n', 1)[1]

    def _lees(self, n: int) -> bytes:
        data = self._rest[:n]
        self._rest = self._rest[n:]
        while len(data) < n:
            chunk = self._sock.recv(n - len(data))
            if not chunk:
                raise OSError('websocket onverwacht gesloten')
            data += chunk
        return data

    def stuur_json(self, obj) -> None:
        self._sock.sendall(_ws_frame(_json_compact(obj).encode('utf-8')))

    def lees_json(self) -> dict:
        """Lees frames tot een tekstframe; beantwoord pings, negeer pongs."""
        for _ in range(50):
            b1, b2 = self._lees(2)
            opcode = b1 & 0x0F
            lengte = b2 & 0x7F
            if lengte == 126:
                lengte = int.from_bytes(self._lees(2), 'big')
            elif lengte == 127:
                lengte = int.from_bytes(self._lees(8), 'big')
            masker = self._lees(4) if b2 & 0x80 else b''
            payload = self._lees(lengte) if lengte else b''
            if masker:
                payload = bytes(b ^ masker[i % 4] for i, b in enumerate(payload))
            if opcode == 0x8:  # close
                raise OSError('websocket gesloten door server')
            if opcode == 0x9:  # ping → pong (met zelfde payload, gemaskeerd)
                pong = _ws_frame(payload)
                self._sock.sendall(bytes([0x8A]) + pong[1:])
                continue
            if opcode == 0xA:  # pong
                continue
            data = json.loads(payload)
            if not isinstance(data, dict):
                continue
            return data
        raise OSError('websocket: geen bruikbaar frame ontvangen')

    def sluit(self) -> None:
        try:
            self._sock.close()
        except OSError:
            pass


def _core_ws_call(commando: dict, timeout: float = 10.0) -> dict | None:
    """Voer één core-websocket-commando uit via de Supervisor-proxy.
    Retourneert het result-bericht, of None bij elke fout (gelogd)."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token:
        return None
    try:
        ws = _WsVerbinding(_CORE_WS_HOST, _CORE_WS_POORT, _CORE_WS_PAD, timeout)
    except OSError as exc:
        _log('core-ws', f'verbinden mislukt: {exc}', level=logging.ERROR)
        return None
    try:
        bericht = ws.lees_json()  # auth_required
        if bericht.get('type') != 'auth_required':
            _log('core-ws', f"onverwachte start: {bericht.get('type')}", level=logging.ERROR)
            return None
        ws.stuur_json({'type': 'auth', 'access_token': token})
        bericht = ws.lees_json()
        if bericht.get('type') != 'auth_ok':
            _log('core-ws', f"auth geweigerd: {bericht.get('type')}", level=logging.ERROR)
            return None
        ws.stuur_json({'id': 1, **commando})
        for _ in range(20):
            bericht = ws.lees_json()
            if bericht.get('id') == 1 and bericht.get('type') == 'result':
                return bericht
        _log('core-ws', 'geen result-bericht ontvangen', level=logging.ERROR)
        return None
    except (OSError, json.JSONDecodeError, UnicodeDecodeError) as exc:
        _log('core-ws', f'fout: {exc}', level=logging.ERROR)
        return None
    finally:
        ws.sluit()


def _ha_gebruikerslijst() -> list[dict] | None:
    """Alle actieve, niet-systeem-gebruikers uit HA (config/auth/list):
    [{naam, gebruikersnaam, eigenaar}]. None bij fout."""
    resultaat = _core_ws_call({'type': 'config/auth/list'})
    if not resultaat or not resultaat.get('success'):
        return None
    gebruikers = []
    for u in resultaat.get('result') or []:
        if not isinstance(u, dict) or u.get('system_generated'):
            continue
        if u.get('is_active') is False:
            continue
        gebruikers.append({
            'naam': str(u.get('name') or ''),
            'gebruikersnaam': str(u.get('username') or ''),
            'eigenaar': bool(u.get('is_owner')),
        })
    return gebruikers


def _sessies_controleer() -> int:
    """Beëindig de sessies van gebruikers die in HA verwijderd of uitgezet zijn.
    Een sessie schuift bij gebruik vanzelf door; zonder deze controle hield een
    vertrokken medewerker met 'onthoud mij' toegang zolang hij de app maar
    opende. Is de gebruikerslijst niet te lezen, dan blijft alles staan.
    Geeft het aantal beëindigde sessies."""
    with _sessie_lock:
        if not _sessies:
            return 0
    lijst = _ha_gebruikerslijst()
    actief = {_normaliseer_gebruiker(g['gebruikersnaam']) for g in lijst or () if g['gebruikersnaam']}
    if not actief:
        return 0
    with _sessie_lock:
        weg = [(tok, s['gebruiker']) for tok, s in _sessies.items()
               if _normaliseer_gebruiker(s['gebruiker']) not in actief]
        for tok, _ in weg:
            del _sessies[tok]
    if weg:
        _sessies_bewaar(force=True)
        for gebruiker in sorted({g for _, g in weg}):
            _audit_write('sessie_ingetrokken', '-', gebruiker=gebruiker)
        _log('sessie', f'{len(weg)} sessie(s) beëindigd: gebruiker bestaat niet meer in HA of staat uit')
    return len(weg)


def _sessie_controle_loop(interval: float = 900.0) -> None:
    while True:
        time.sleep(interval)
        try:
            _sessies_controleer()
        except Exception as exc:
            _log('sessie', f'sessiecontrole mislukt: {exc}', level=logging.ERROR)


def _addon_opties() -> dict:
    """Addon-opties zoals de Supervisor die in /data/options.json zet
    (ssl/certfile/keyfile). Leeg dict buiten HA of bij leesfouten."""
    try:
        opties = json.loads((DATA_DIR / 'options.json').read_text(encoding='utf-8'))
        return opties if isinstance(opties, dict) else {}
    except (OSError, json.JSONDecodeError):
        return {}


def _valid_certnaam(naam: str) -> bool:
    """Alleen kale bestandsnamen binnen /ssl — geen padcomponenten."""
    return bool(naam) and '/' not in naam and '\\' not in naam and not naam.startswith('.')


def _ssl_context(certfile: str, keyfile: str) -> ssl.SSLContext | None:
    """TLS-context voor de directe poort met certificaten uit /ssl
    (bv. van de Let's Encrypt-addon voor je eigen domein). None wanneer de
    bestanden ontbreken of ongeldig zijn — de aanroeper start de poort dan
    NIET (fail-closed: nooit stil terugvallen op onversleuteld)."""
    if not _valid_certnaam(certfile) or not _valid_certnaam(keyfile):
        _log('ssl', f'ongeldige certfile/keyfile-naam: {certfile!r}/{keyfile!r}',
             level=logging.ERROR)
        return None
    cert_pad = SSL_DIR / certfile
    key_pad = SSL_DIR / keyfile
    try:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.minimum_version = ssl.TLSVersion.TLSv1_2
        ctx.load_cert_chain(str(cert_pad), str(key_pad))
        return ctx
    except (OSError, ssl.SSLError) as exc:
        _log('ssl', f'certificaat laden mislukt ({cert_pad}): {exc}',
             level=logging.ERROR)
        return None


def _ssl_reload_loop(ctx: ssl.SSLContext, certfile: str, keyfile: str,
                     interval: float = 86400.0) -> None:
    """Herlaad het certificaat dagelijks op de bestaande context: nieuwe
    verbindingen gebruiken dan het vernieuwde Let's Encrypt-certificaat
    zonder addon-herstart. Fouten alleen loggen (oude cert blijft werken)."""
    while True:
        time.sleep(interval)
        try:
            ctx.load_cert_chain(str(SSL_DIR / certfile), str(SSL_DIR / keyfile))
            _log('ssl', 'certificaat herladen')
        except (OSError, ssl.SSLError) as exc:
            _log('ssl', f'certificaat herladen mislukt: {exc}', level=logging.ERROR)


def _ha_auth_check(gebruiker: str, wachtwoord: str) -> str:
    """Valideer HA-credentials via de Supervisor-auth-API (vereist
    `auth_api: true` in config.yaml). Retourneert:
      'ok'        — credentials kloppen;
      'ongeldig'  — Supervisor zegt 401: verkeerde gebruikersnaam/wachtwoord
                    (let op: de HA-gebruikersnaam, niet de weergavenaam);
      'geweigerd' — Supervisor zegt 403: de addon mag de auth-API (nog) niet
                    gebruiken — auth_api-recht niet actief, herstart/update
                    de addon volledig;
      'fout'      — Supervisor onbereikbaar of onverwacht antwoord.
    De niet-401-gevallen worden gelogd (nooit de invoer zelf) zodat het
    addon-logboek de echte oorzaak toont i.p.v. een generieke loginfout."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token or not gebruiker or not wachtwoord:
        return 'fout'
    try:
        # LET OP: de addon-token MOET via X-Supervisor-Token, niet via
        # Authorization. Het /auth-endpoint interpreteert élke aanwezige
        # Authorization-header als Basic-auth met de gebruikerscredentials
        # en leest de JSON-body dan niet meer — een Bearer-header maakt
        # daardoor elke login een 401 (supervisor/api/auth.py).
        req = urllib.request.Request(
            'http://supervisor/auth',
            data=json.dumps({'username': gebruiker, 'password': wachtwoord}).encode('utf-8'),
            headers={'X-Supervisor-Token': token,
                     'Content-Type': 'application/json'},
            method='POST',
        )
        with urllib.request.urlopen(req, timeout=10) as r:
            if 200 <= r.status < 300:
                return 'ok'
            _log('login', f'supervisor-auth gaf onverwacht {r.status}',
                 level=logging.ERROR, status=r.status)
            return 'fout'
    except urllib.error.HTTPError as e:
        if e.code == 401:
            return 'ongeldig'
        _log('login', f'supervisor-auth weigerde met {e.code}'
                      f'{" — auth_api-recht niet actief? Herstart/update de addon" if e.code == 403 else ""}',
             level=logging.ERROR, status=e.code)
        return 'geweigerd' if e.code == 403 else 'fout'
    except (urllib.error.URLError, OSError) as exc:
        _log('login', f'supervisor-auth onbereikbaar: {exc}', level=logging.ERROR)
        return 'fout'


# Minimale loginpagina voor de directe poort. Bewust server-side en
# zelfstandig (de SPA is hier nog niet geladen); inline CSS/JS valt binnen
# de bestaande CSP ('unsafe-inline'). De pagina is stylebaar via de
# `login_instellingen`-key (Instellingen → App → Loginpagina): titel,
# ondertitel, knoptekst, accent-/achtergrondkleur, achtergrondafbeelding en
# het app-logo. LET OP: dit is een pre-auth-pagina — alle teksten worden
# ge-escaped en kleuren/afbeeldingen strikt gevalideerd (fallback naar de
# defaults), anders zou een beheerd veld hier XSS kunnen injecteren.

_KLEUR_RE = re.compile(r'^#[0-9a-fA-F]{3,8}$')
_DATA_IMG_RE = re.compile(r'^data:image/(png|jpe?g|gif|webp|svg\+xml);base64,[A-Za-z0-9+/=\s]+$')
_LOGIN_AFB_MAX = 1_500_000  # ~1,1 MB afbeelding als base64


_LOGIN_ACCENT_STANDAARD = '#b45309'
_LOGIN_ACHTERGROND_STANDAARD = '#1c1917'


def _tekst_op_kleur(hex_kleur: str) -> str:
    """Inkt of wit, wat het meeste contrast geeft op deze (#rrggbb-)kleur."""
    try:
        r, g, b = (int(hex_kleur[i:i + 2], 16) / 255 for i in (1, 3, 5))
    except (ValueError, TypeError, IndexError):
        return '#ffffff'
    lin = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
    inkt = 0.2126 * lin(0x15 / 255) + 0.7152 * lin(0x13 / 255) + 0.0722 * lin(0x11 / 255)
    op_wit = 1.05 / (lum + 0.05)
    op_inkt = (lum + 0.05) / (inkt + 0.05)
    return '#151311' if op_inkt > op_wit else '#ffffff'


def _login_pagina() -> bytes:
    """Render de loginpagina met de opgeslagen styling (of de defaults)."""
    import html as _html
    inst = _read_json('login_instellingen', {})
    if not isinstance(inst, dict):
        inst = {}
    app_name = _read_json('app_name', '')

    titel = _html.escape(str(inst.get('titel') or app_name or 'BrewAdmin')[:60])
    ondertitel = _html.escape(str(inst.get('ondertitel')
                                  or 'Log in met je Home Assistant-account')[:120])
    knop = _html.escape(str(inst.get('knop_tekst') or 'Inloggen')[:40])

    def kleur(veld: str, standaard: str) -> str:
        w = inst.get(veld)
        return w if isinstance(w, str) and _KLEUR_RE.match(w) else standaard

    accent = kleur('accent', _LOGIN_ACCENT_STANDAARD)
    achtergrond = kleur('achtergrond', _LOGIN_ACHTERGROND_STANDAARD)
    # Tekst óp de knop: inkt op een licht accent (amber), anders wit — wit op
    # amber is 2:1.
    knop_tekst_kleur = _tekst_op_kleur(accent)
    # CSS-shorthand: kleur als laatste; afbeelding alleen wanneer die het
    # strikte data-url-patroon volgt (nooit ruwe invoer in de CSS).
    body_bg = achtergrond
    afb = inst.get('achtergrond_afbeelding')
    if isinstance(afb, str) and len(afb) <= _LOGIN_AFB_MAX and _DATA_IMG_RE.match(afb):
        body_bg = f'url("{afb}") center/cover no-repeat fixed {achtergrond}'

    logo = _read_json('app_logo')
    logo_geldig = (isinstance(logo, str) and len(logo) <= _LOGIN_AFB_MAX
                   and _DATA_IMG_RE.match(logo))
    logo_html = ''
    if inst.get('logo_tonen', True) and logo_geldig:
        logo_html = f'<img src="{logo}" alt="" class="logo">'
    # Tab-icoon volgt het app-logo (ongeacht logo_tonen — dat gaat alleen
    # over het grote logo op het formulier). De apple-touch-icon-link gaat
    # altijd mee zodat "Zet op beginscherm" óók vanaf de loginpagina het
    # juiste icoon krijgt (zonder logo geeft het endpoint een onschadelijke 404).
    favicon_html = (f'<link rel="icon" href="{logo}">' if logo_geldig else '') + \
        '\n<link rel="apple-touch-icon" sizes="180x180" href="api/app_icoon">'

    pagina = (_LOGIN_PAGE
              .replace('__TITEL__', titel)
              .replace('__ONDERTITEL__', ondertitel)
              .replace('__KNOP__', knop)
              .replace('__ACCENT__', accent)
              .replace('__KNOPTEKST__', knop_tekst_kleur)
              .replace('__ACHTERGROND__', achtergrond)
              .replace('__BODY_BG__', body_bg)
              .replace('__LOGO__', logo_html)
              .replace('__FAVICON__', favicon_html))
    return pagina.encode('utf-8')


_LOGIN_PAGE = """<!doctype html>
<html lang="nl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<meta name="theme-color" content="__ACHTERGROND__">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
__FAVICON__
<title>__TITEL__ — inloggen</title>
<style>
body{font-family:system-ui,sans-serif;background:__BODY_BG__;color:#e7e5e4;
display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
form{background:rgba(41,37,36,.92);padding:2rem;border-radius:1rem;width:20rem;
box-shadow:0 8px 30px rgba(0,0,0,.4)}
.logo{display:block;max-height:4.5rem;max-width:12rem;object-fit:contain;
margin:0 auto 1rem}
h1{font-size:1.15rem;margin:0 0 .25rem;color:__ACCENT__;filter:brightness(1.4);
text-align:center}
p{font-size:.8rem;color:#a8a29e;margin:0 0 1.25rem;text-align:center}
label{display:block;font-size:.7rem;text-transform:uppercase;
letter-spacing:.05em;color:#a8a29e;margin-bottom:.25rem}
input{width:100%;box-sizing:border-box;padding:.55rem .7rem;margin-bottom:1rem;
border-radius:.5rem;border:1px solid #44403c;background:#1c1917;color:#e7e5e4}
button{width:100%;padding:.6rem;border:none;border-radius:.5rem;
background:__ACCENT__;color:__KNOPTEKST__;font-weight:600;cursor:pointer}
button:hover{filter:brightness(.85)}
.onthoud{display:flex;align-items:center;gap:.5rem;text-transform:none;
letter-spacing:normal;font-size:.8rem;color:#d6d3d1;margin:-.25rem 0 1rem;cursor:pointer}
.onthoud input{width:auto;margin:0}
#fout{color:#f87171;font-size:.8rem;min-height:1.2rem;margin:.5rem 0 0}
</style></head><body>
<form id="f">
__LOGO__
<h1>__TITEL__</h1>
<p>__ONDERTITEL__</p>
<label for="u">Gebruikersnaam</label>
<input id="u" autocomplete="username" required>
<label for="w">Wachtwoord</label>
<input id="w" type="password" autocomplete="current-password" required>
<label class="onthoud"><input id="onthoud" type="checkbox"> Onthoud mij (30 dagen)</label>
<button type="submit">__KNOP__</button>
<div id="fout"></div>
</form>
<script>
document.getElementById('f').addEventListener('submit', async (e) => {
  e.preventDefault();
  const fout = document.getElementById('fout');
  fout.textContent = '';
  try {
    const r = await fetch('api/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        username: document.getElementById('u').value,
        password: document.getElementById('w').value,
        onthoud: document.getElementById('onthoud').checked,
      }),
    });
    if (r.ok) { location.reload(); return; }
    if (r.status === 429) { fout.textContent = 'Te veel pogingen \\u2014 wacht even en probeer opnieuw.'; return; }
    if (r.status === 503) { fout.textContent = 'HA-authenticatie niet beschikbaar (draait de app als addon?).'; return; }
    if (r.status === 502) {
      let d = '';
      try { d = ((await r.json()) || {}).detail || ''; } catch (e) {}
      fout.textContent = d === 'geweigerd'
        ? 'De addon mag de HA-authenticatie niet gebruiken (auth_api-recht niet actief). Stop en start de addon volledig en probeer opnieuw.'
        : 'HA-authenticatie gaf een onverwachte fout \\u2014 kijk in het addon-logboek naar de regel met "supervisor-auth".';
      return;
    }
    fout.textContent = 'Inloggen mislukt \\u2014 gebruik je HA-gebruikersnaam (waarmee je in Home Assistant inlogt, niet je weergavenaam) en controleer het wachtwoord.';
  } catch (err) {
    fout.textContent = 'Server niet bereikbaar.';
  }
});
</script></body></html>"""


# ── Gebruikers & rollen (ERP-plan 4.2) ───────────────────────────────────
# HA-ingress geeft de ingelogde gebruiker door (X-Remote-User-Name/-Id;
# sinds plan 1.5 al per mutatie geauditeerd). Daar bovenop nu simpele
# autorisatie: de beheerder wijst per gebruiker een rol toe in de
# `gebruikers_rollen`-key ({gebruikers: {naam: rol}, standaard_rol}).
# Rollen:
#   beheer       — alles (ook instellingen, credentials en rollenbeheer)
#   boekhouding  — financiële + gedeelde keys, geen beheer-instellingen
#   productie    — productie-/gedeelde keys, geen financiële vastlegging
#   alleen_lezen — alleen GET
# Zonder rollenconfiguratie — en buiten HA, waar geen ingress-user bestaat —
# geldt voor iedereen `beheer`: identiek aan het oude gedrag. De headers
# zijn betrouwbaar omdat als addon alleen de ingress-gateway requests mag
# sturen (_client_allowed) en die de X-Remote-User-headers zelf zet.
# Afdwinging is server-side (403 + audit); de UI leest de eigen rol via
# GET /api/whoami.

ROLLEN = ('beheer', 'boekhouding', 'productie', 'alleen_lezen')

# Keys die alleen `beheer` mag schrijven: app-instellingen, integraties,
# credentials en het rollenbeheer zelf.
_BEHEER_KEYS = frozenset((
    'gebruikers_rollen', 'ha_instellingen', 'notificatie_instellingen',
    'coldcrash_instellingen', 'planning_instellingen',
    'brouwproces_instellingen', 'haccp_instellingen',
    'brewery_details', 'mail_templates',
    'app_logo', 'factuur_logo', 'app_name', 'nav_theme', 'login_instellingen',
    'app_logo_icoon',
    'brewfather_creds', 'woocommerce_creds', 'claude_creds', 'smtp_creds',
    'imap_creds', 'mollie_creds',
    # Wat er publiek op de webshop komt: alleen beheer. De status schrijft
    # alleen de server; zo kan ook geen andere rol hem vervalsen. Het vinkje
    # per batch (`brouwlog_publiek`) staat op de batch zelf: wie de batch mag
    # bewerken, mag het zetten — versturen doet de server.
    'website_telemetrie', 'website_telemetrie_status',
    'website_brouwlog', 'website_brouwlog_status',
    # Stand van het postvak met inkoopfacturen: alleen de server schrijft hem.
    'inkoop_inbox_status',
    # Of de app de airco voor de tanks aanzette: alleen de server schrijft hem.
    'ruimteklimaat_status',
    # Na-aankoopmails aan klanten (stand, wachttijden, links): alleen beheer.
    # De afmeldlijst (`mail_afmeldingen`) is bewust géén beheer-key: wie
    # bestellingen afhandelt, moet een afmelding meteen kunnen vastleggen.
    'na_aankoop_mails',
))

# Financiële vastlegging: alleen `boekhouding` (en `beheer`).
_FINANCIELE_KEYS = frozenset((
    'inkoop_facturen', 'verkoop_facturen', 'scan_correcties', 'journaal',
    'inkoop_inbox', 'jaarafsluitingen', 'bank_saldi', 'bank_koppelingen',
    'bank_transacties', 'bank_afschriften',
    'kapitaal_boekingen', 'kas_boekingen', 'accijns', 'accijns_aangiftes',
    'accijns_instellingen', 'btw_aangiftes', 'btw_instellingen',
    'btw_tarieven', 'ing_type_btw', 'alt_rekeningen', 'kosten_soorten',
    'gn_codes', 'klanten', 'factuur_counter', 'nummer_reeksen',
))
# Alle overige keys (batches, voorraad, recepten, bestellingen, picks,
# HACCP, …) zijn gedeeld: `boekhouding` én `productie` mogen ze schrijven —
# productiewerk (afvullen, picken) raakt onvermijdelijk dezelfde stores als
# de administratie erachter. Let op: uitslaan (en een afboeking uit de AGP)
# schrijft ook een `accijns`-record. De app stuurt die handeling als één
# commit en breekt hem bij een 403 niet meer op (utils/commit.ts), dus voor
# `productie` wordt zo'n handeling in zijn geheel geweigerd — nooit meer een
# verplaatsing zonder accijnsrecord.


def _normaliseer_gebruiker(naam) -> str:
    """Gebruikersnaam zoals Home Assistant hem vergelijkt (`normalize_username`
    van de homeassistant-authprovider: strip + casefold). HA accepteert 'Jan'
    bij het account 'jan'; zonder deze normalisatie viel zo'n login buiten de
    rollentabel en kreeg hij de standaardrol."""
    return str(naam or '').strip().casefold()


def _rol_uit_tabel(rollen, gebruiker: str):
    """Rol van `gebruiker` in de tabel `gebruikers_rollen.gebruikers`, of None.
    Eerst exact (houdt afwijkende legacy-sleutels gelijk), dan genormaliseerd.
    Staan er twee schrijfwijzen met een verschillende rol in (van vóór de
    schrijfvalidatie hierop), dan is dat dubbelzinnig → `alleen_lezen`."""
    if not isinstance(rollen, dict) or not gebruiker:
        return None
    if gebruiker in rollen:
        return rollen[gebruiker]
    doel = _normaliseer_gebruiker(gebruiker)
    gevonden = {rol for naam, rol in rollen.items()
                if _normaliseer_gebruiker(naam) == doel}
    if not gevonden:
        return None
    return gevonden.pop() if len(gevonden) == 1 else 'alleen_lezen'


def _gebruiker_rol(gebruiker: str) -> str:
    """Rol van deze ingress-gebruiker. Buiten HA (geen ingress-user) en
    zonder rollenconfiguratie geldt `beheer` (het oude gedrag). Een
    ongeldige rolwaarde in de config valt terug op `alleen_lezen`
    (fail-closed) — al voorkomt de schrijfvalidatie dat die er ooit komt.
    De naam wordt hoofdletterongevoelig opgezocht, net als HA hem controleert."""
    if not gebruiker:
        return 'beheer'
    conf = _read_json('gebruikers_rollen')
    if not isinstance(conf, dict):
        return 'beheer'
    rol = _rol_uit_tabel(conf.get('gebruikers'), gebruiker)
    if rol is None:
        rol = conf.get('standaard_rol') or 'beheer'
    return rol if rol in ROLLEN else 'alleen_lezen'


def _rol_mag_key(rol: str, key: str) -> bool:
    """Mag deze rol de gegeven data-key schrijven?"""
    if rol == 'beheer':
        return True
    if rol == 'alleen_lezen':
        return False
    if key in _BEHEER_KEYS:
        return False
    if key in _FINANCIELE_KEYS:
        return rol == 'boekhouding'
    return True  # gedeelde keys: boekhouding én productie


def _rollen_config_geldig(conf) -> bool:
    """Valideer de vorm van gebruikers_rollen strikt: een typfout in een
    rolnaam mag nooit stilletjes rechten geven of afpakken."""
    if not isinstance(conf, dict):
        return False
    if conf.get('standaard_rol') is not None and conf['standaard_rol'] not in ROLLEN:
        return False
    gebruikers = conf.get('gebruikers') or {}
    if not isinstance(gebruikers, dict):
        return False
    if not all(isinstance(naam, str) and naam and rol in ROLLEN
               for naam, rol in gebruikers.items()):
        return False
    # Twee schrijfwijzen van dezelfde naam ('jan' en 'Jan') zijn voor HA één
    # account — welke rol geldt is dan dubbelzinnig, dus weigeren.
    genormaliseerd = {_normaliseer_gebruiker(naam) for naam in gebruikers}
    return len(genormaliseerd) == len(gebruikers)


def _rollen_lockout(gebruiker: str, conf) -> bool:
    """True wanneer deze nieuwe rollenconfig de schrijvende gebruiker zelf
    uit `beheer` zou zetten — dat zou het rollenbeheer op slot gooien.
    Buiten HA (geen ingress-user) is er geen lockout-risico."""
    if not gebruiker or not isinstance(conf, dict):
        return False
    # Zelfde opzoeking als _gebruiker_rol, zodat de guard dezelfde rol ziet
    # als de afdwinging.
    rol = (_rol_uit_tabel(conf.get('gebruikers'), gebruiker)
           or conf.get('standaard_rol') or 'beheer')
    return rol != 'beheer'


def _key_guard_fout(key: str, waarde, gebruiker: str) -> dict | None:
    """Key-specifieke schrijfcontrole die voor élke schrijfweg geldt
    (/api/data, /api/commit, /api/backups/restore): None = in orde, anders
    het 422-antwoord. Eén plek, zodat de schrijfwegen niet uit elkaar lopen
    — de restore sloeg de rollencontrole eerder over."""
    if key == 'gebruikers_rollen':
        if not _rollen_config_geldig(waarde):
            return {'error': 'invalid payload', 'key': key, 'expected': 'rollen'}
        if _rollen_lockout(gebruiker, waarde):
            # De beheerder mag zichzelf niet uit `beheer` zetten — daarna zou
            # niemand het rollenbeheer meer kunnen wijzigen.
            return {'error': 'rollen-lockout', 'key': key}
    return None


# ── Factuurnummering (ERP-plan 0.2) ──────────────────────────────────────
# Doorlopende, unieke nummers per reeks/jaar worden server-side uitgegeven
# onder _data_lock — de client mag nooit zelf nummeren (race tussen twee
# kassa's/tabs gaf voorheen dubbele nummers; verwijderen gaf hergebruik).

_NUMMER_REEKSEN = {
    'factuur':    'F{jaar}-',
    'creditnota': 'CN-{jaar}-',
    'bestelling': 'M-',
}

# Reeksen die dóórlopen over jaargrenzen heen (geen {jaar} in het prefix, geen
# jaarlijkse reset). Handmatige bestellingen zijn geen fiscaal document en
# houden — net als het oude oplopende record-id — één doorlopende reeks.
_REEKS_DOORLOPEND = {'bestelling'}

# Fiscale reeksen: alleen beheer/boekhouding mag een nummer trekken. Het
# M-bestelnummer van een handmatige bestelling mag productie ook — die maakt
# de bestelling zelf aan (gedeelde key `bestellingen`).
_REEKS_FINANCIEEL = frozenset(('factuur', 'creditnota'))

# Bijlagen die productie mag uploaden/verwijderen: die bij een afboeking of
# vernietiging (Douane §7.2.3). Factuurbijlagen (`<factuurId>_…`,
# `ontvangst_…`) blijven bij boekhouding.
_PRODUCTIE_UPLOAD_PREFIXEN = ('verlies_', 'afboek_')


def _max_bestaand_nummer(reeks: str, prefix: str) -> int:
    """Hoogste al uitgegeven nummer met dit prefix in de bron-data.
    Vangnet tegen dubbele nummers na een backup-restore of handmatige edit
    waarbij de tellerstand achterloopt op de werkelijk bestaande records."""
    if reeks == 'bestelling':
        bron, veld = _read_json('bestellingen', []), 'bestel_nummer'
    else:
        bron, veld = _read_json('verkoop_facturen', []), 'factuurnummer'
    hoogste = 0
    if isinstance(bron, list):
        for f in bron:
            nummer = f.get(veld) if isinstance(f, dict) else None
            if isinstance(nummer, str) and nummer.startswith(prefix):
                try:
                    hoogste = max(hoogste, int(nummer[len(prefix):]))
                except ValueError:
                    pass
    return hoogste


def _legacy_counter(reeks: str, jaar: int) -> int:
    """Tellerstand uit het oude client-side factuur_counter.json.
    Facturen: {jaar, nr}; creditnota's (statiegeld) sloegen per jaar op
    onder de jaar-key zelf. Andere reeksen hebben geen legacy-teller."""
    if reeks not in ('factuur', 'creditnota'):
        return 0
    legacy = _read_json('factuur_counter', {})
    if not isinstance(legacy, dict):
        return 0
    try:
        if reeks == 'factuur':
            return int(legacy.get('nr') or 0) if legacy.get('jaar') == jaar else 0
        return int(legacy.get(str(jaar)) or 0)
    except (TypeError, ValueError):
        return 0


def _volgend_nummer(reeks: str, jaar: int) -> dict:
    """Geef atomair het volgende nummer in de reeks uit (aanroepen ZONDER
    _data_lock; deze functie pakt de lock zelf)."""
    doorlopend = reeks in _REEKS_DOORLOPEND
    prefix = _NUMMER_REEKSEN[reeks] if doorlopend else _NUMMER_REEKSEN[reeks].format(jaar=jaar)
    with _data_lock:
        reeksen = _read_json('nummer_reeksen', {})
        if not isinstance(reeksen, dict):
            reeksen = {}
        entry = reeksen.get(reeks) or {}
        try:
            # Doorlopende reeksen resetten niet per jaar; jaargebonden reeksen
            # tellen alleen door binnen hetzelfde jaar.
            opgeslagen = int(entry.get('nr') or 0) if (doorlopend or entry.get('jaar') == jaar) else 0
        except (TypeError, ValueError):
            opgeslagen = 0
        basis = max(opgeslagen, _legacy_counter(reeks, jaar), _max_bestaand_nummer(reeks, prefix))
        nr = basis + 1
        reeksen[reeks] = {'jaar': jaar, 'nr': nr}
        _write_json('nummer_reeksen', reeksen)
    return {'jaar': jaar, 'nr': nr, 'nummer': f'{prefix}{nr:04d}'}


def _data_version(key: str) -> str:
    """Versie-hash van een data-key voor optimistic locking (ERP-plan 0.1).
    De client krijgt deze hash bij GET mee (X-Data-Version) en stuurt hem bij
    POST terug; komt hij niet overeen met de opgeslagen versie, dan heeft
    een andere client/thread tussentijds geschreven en volgt een 409.
    '0' = key bestaat (nog) niet."""
    conn = _db()
    rij = conn.execute('SELECT versie FROM versies WHERE key=?', (key,)).fetchone()
    return rij[0] if rij else '0'


def _atomic_write_bytes(filepath: Path, data: bytes) -> None:
    """Schrijf atomair: eerst naar een tempbestand in dezelfde map, dan
    os.replace. Een crash mid-write kan zo nooit een half/corrupt bestand
    achterlaten (gebruikt voor de JSON-export in de backups)."""
    tmp = filepath.with_name(f'.{filepath.name}.tmp')
    tmp.write_bytes(data)
    os.replace(tmp, filepath)


def _write_json(key: str, data) -> str:
    """Schrijf een data-key naar de SQLite-opslag (eigen transactie).
    Retourneert de nieuwe versie-hash."""
    conn = _db()
    with conn:
        versie, _ = _schrijf_key(conn, key, data)
    return versie


def _eindig_of_none(waarde) -> float | None:
    """float(waarde) als dat een eindig getal is, anders None. Een HA-state is
    altijd tekst, en 'nan'/'inf' (een DS18B20/DHT die bij een leesfout NAN
    publiceert) zijn voor float() geldig — die mogen nooit als meting in de
    opslag belanden: de app kan zo'n key dan niet meer lezen, en voor de
    bewaking leek een kapotte sensor 'ok'."""
    try:
        val = float(waarde)
    except (TypeError, ValueError):
        return None
    return val if math.isfinite(val) else None


# ── Geschiedenis van één sensor (retourtemperatuur bij reinigen) ────────────
# De app leest hiermee de retoursensor uit over het tijdvak van een reiniging
# (≥ 82 °C retour, 15 minuten): het bewijs van temperatuur en tijd. Alleen
# lezen, één entiteit, hooguit 24 uur, hooguit HA_HISTORY_MAX_PUNTEN punten.
HA_HISTORY_MAX_UUR = 24
HA_HISTORY_MAX_PUNTEN = 5000
_HA_ENTITY_RE = re.compile(r'^[a-z][a-z0-9_]*\.[a-z0-9][a-z0-9_-]*$')


def _ha_history_venster(start: str, eind: str):
    """Controleer het tijdvak: twee ISO-tijdstippen met tijdzone, eind na
    start, hooguit HA_HISTORY_MAX_UUR uur. Geeft (start, eind) als ISO in UTC
    of None bij ongeldige invoer."""
    try:
        s = datetime.datetime.fromisoformat(str(start).replace('Z', '+00:00'))
        e = datetime.datetime.fromisoformat(str(eind).replace('Z', '+00:00'))
    except (TypeError, ValueError):
        return None
    if s.tzinfo is None or e.tzinfo is None or e <= s:
        return None
    if e - s > datetime.timedelta(hours=HA_HISTORY_MAX_UUR):
        return None
    utc = datetime.timezone.utc
    return (s.astimezone(utc).isoformat(), e.astimezone(utc).isoformat())


def _ha_history_punten(raw) -> list:
    """De reeks uit HA's /history/period (een lijst per entiteit, met
    `minimal_response` alleen `state` + `last_changed`) als
    [{ts, waarde}]: alleen eindige getallen, op tijd gesorteerd, begrensd."""
    reeks = raw[0] if isinstance(raw, list) and raw and isinstance(raw[0], list) else []
    uit = []
    for st in reeks:
        if not isinstance(st, dict):
            continue
        waarde = _eindig_of_none(st.get('state'))
        ts = st.get('last_changed') or st.get('last_updated')
        if waarde is None or not isinstance(ts, str):
            continue
        uit.append({'ts': ts, 'waarde': waarde})
    uit.sort(key=lambda p: p['ts'])
    return uit[-HA_HISTORY_MAX_PUNTEN:]


def _ha_fetch_state(entity_id: str) -> float | None:
    """Haal de huidige waarde van een HA-entiteit op. Geeft None terug bij een
    fout of een waarde die geen eindig getal is (dan: 'niet te lezen')."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token:
        return None
    try:
        req = urllib.request.Request(
            f'{HA_SUPERVISOR_BASE}/states/{entity_id}',
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
        )
        with urllib.request.urlopen(req, timeout=5) as r:
            data = json.loads(r.read())
            return _eindig_of_none(data.get('state', ''))
    except (urllib.error.URLError, ValueError, TypeError, OSError, AttributeError):
        return None


def _ha_fetch_climate_setpoint(entity_id: str) -> float | None:
    """Haal het huidige setpoint (`attributes.temperature`) van een climate-entity op."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token:
        return None
    try:
        req = urllib.request.Request(
            f'{HA_SUPERVISOR_BASE}/states/{entity_id}',
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
        )
        with urllib.request.urlopen(req, timeout=5) as r:
            data = json.loads(r.read())
            attrs = data.get('attributes', {}) or {}
            sp = attrs.get('temperature')
            return _eindig_of_none(sp) if sp is not None else None
    except (urllib.error.URLError, ValueError, TypeError, OSError, AttributeError):
        return None


def _ha_set_climate_temperature(entity_id: str, temperature: float) -> bool:
    """Stuur een climate.set_temperature service-call naar HA. Return True bij success."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token:
        return False
    if not re.match(r'^climate\.[a-z0-9][a-z0-9_-]*$', entity_id):
        return False
    try:
        payload = json.dumps({'entity_id': entity_id, 'temperature': temperature}).encode('utf-8')
        req = urllib.request.Request(
            f'{HA_SUPERVISOR_BASE}/services/climate/set_temperature',
            data=payload,
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
            method='POST',
        )
        with urllib.request.urlopen(req, timeout=10):
            return True
    except (urllib.error.URLError, OSError):
        return False


_CLIMATE_ENTITY_RE = re.compile(r'^climate\.[a-z0-9][a-z0-9_-]*$')


def _ha_climate_staat(entity_id: str) -> dict | None:
    """De stand van een climate-entity (airco, warmtepomp, thermostaat), of None als hij
    niet te lezen is (HA weg, entity onbekend, `unavailable`/`unknown`).
    `stand` = de hvac-modus (`off`, `cool`, …), `setpoint` = het doel,
    `ruimte` = de gemeten ruimtetemperatuur."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token or not isinstance(entity_id, str) or not _CLIMATE_ENTITY_RE.match(entity_id):
        return None
    try:
        req = urllib.request.Request(
            f'{HA_SUPERVISOR_BASE}/states/{entity_id}',
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
        )
        with urllib.request.urlopen(req, timeout=5) as r:
            data = json.loads(r.read())
    except (urllib.error.URLError, ValueError, TypeError, OSError, AttributeError):
        return None
    if not isinstance(data, dict):
        return None
    stand = data.get('state')
    if not isinstance(stand, str) or stand in ('', 'unavailable', 'unknown'):
        return None
    attrs = data.get('attributes') if isinstance(data.get('attributes'), dict) else {}
    naam = attrs.get('friendly_name')
    return {
        'stand': stand,
        'setpoint': _eindig_of_none(attrs.get('temperature')),
        'ruimte': _eindig_of_none(attrs.get('current_temperature')),
        'min': _eindig_of_none(attrs.get('min_temp')),
        'max': _eindig_of_none(attrs.get('max_temp')),
        'stap': _eindig_of_none(attrs.get('target_temp_step')),
        'modi': [m for m in (attrs.get('hvac_modes') or []) if isinstance(m, str)],
        'naam': naam[:60] if isinstance(naam, str) and naam.strip() else entity_id,
    }


def _ha_climate_dienst(service: str, data: dict) -> bool:
    """Een climate-service (`set_hvac_mode` of `set_temperature`) aanroepen
    vanuit een server-tick. Return True bij succes."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token or service not in ('set_hvac_mode', 'set_temperature'):
        return False
    entity_id = data.get('entity_id') if isinstance(data, dict) else None
    if not isinstance(entity_id, str) or not _CLIMATE_ENTITY_RE.match(entity_id):
        return False
    try:
        req = urllib.request.Request(
            f'{HA_SUPERVISOR_BASE}/services/climate/{service}',
            data=json.dumps(data).encode('utf-8'),
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
            method='POST',
        )
        with urllib.request.urlopen(req, timeout=10):
            return True
    except (urllib.error.URLError, OSError):
        return False


def _ha_notify(service: str, title: str, message: str) -> bool:
    """Stuur een notificatie via een HA notify-service (notify.<service>).
    `service` is het deel ná `notify.` (bv. `mobile_app_iphone`). Return True
    bij success. De service-naam wordt streng gevalideerd zodat er geen ander
    domein/pad geïnjecteerd kan worden."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token:
        return False
    if not isinstance(service, str) or not re.match(r'^[a-z0-9_]+$', service):
        return False
    try:
        payload = json.dumps({'title': title, 'message': message}).encode('utf-8')
        req = urllib.request.Request(
            f'{HA_SUPERVISOR_BASE}/services/notify/{service}',
            data=payload,
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
            method='POST',
        )
        with urllib.request.urlopen(req, timeout=10):
            return True
    except (urllib.error.URLError, OSError):
        return False


def _auto_metingen_loop(interval: float = 600.0) -> None:
    """Achtergrondloop: haal elke 10 minuten temperatuurmetingen op van HA sensoren
    voor batches in status Vergisten of Conditioneren, en sla deze op."""
    time.sleep(30)  # wacht even tot server volledig opgestart is
    while True:
        try:
            _auto_metingen_tick()
        except Exception as exc:
            _log('auto-metingen', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


def _cold_crash_loop(interval: float = 60.0) -> None:
    """Achtergrondloop: check elke minuut of er een cold-crash-batch is die
    een stap naar beneden moet. De daadwerkelijke stap gebeurt alleen als er
    >= 1 uur is verstreken sinds de vorige stap — dit interval bepaalt slechts
    hoe snel de app na dat uur reageert."""
    time.sleep(20)  # kort wachten zodat eerste tick snel na start draait
    while True:
        try:
            _cold_crash_tick()
        except Exception as exc:
            _log('cold-crash', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


def _carbonatie_co2_loop(interval: float = 60.0) -> None:
    """Achtergrondloop: volg elke minuut het gewicht van de CO₂-cilinder voor
    actieve carbonisatie-sessies met bewaking, en stuur een melding zodra het
    berekende CO₂-verbruik bereikt is. Draait ook als de browser dicht is."""
    time.sleep(25)  # kort wachten zodat de server volledig opgestart is
    while True:
        try:
            _carbonatie_co2_tick()
        except Exception as exc:
            _log('carb-co2', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


def _carbonatie_co2_tick() -> None:
    """Lees de CO₂-weegsensor en werk elke actieve sessie met `co2_monitoring`
    bij. Berekent verbruik = startgewicht − huidig gewicht (in gram). Wanneer
    het verbruik `doel_co2_gram_verbruik` haalt, wordt de sessie gemarkeerd en
    eenmalig een HA-melding gestuurd (indien ingeschakeld)."""
    with _data_lock:
        ha_inst = _read_json('ha_instellingen', {}) or {}
    if not ha_inst.get('co2_enabled') or not ha_inst.get('co2_entity'):
        return
    entity = ha_inst['co2_entity']
    unit = ha_inst.get('co2_unit') or 'kg'

    with _data_lock:
        sessies = _read_json('carbonatie_sessies', []) or []
    actief = [s for s in sessies
              if s.get('status') == 'actief' and s.get('co2_monitoring')]
    if not actief:
        return

    raw = _ha_fetch_state(entity)
    if raw is None:
        _log('carb-co2', f'kon sensor {entity} niet lezen — skip')
        return
    huidig_gram = raw * 1000.0 if unit == 'kg' else raw
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    with _data_lock:
        notif = _read_json('notificatie_instellingen', {}) or {}
        batches = _read_json('batches', []) or []

    updates: dict[int, dict] = {}
    notify_jobs: list[tuple[str, str, str]] = []

    for s in actief:
        patch: dict = {
            'huidig_cilinder_gram': round(huidig_gram, 1),
            'laatste_meting_op': now_iso,
        }
        # Schrijf alleen terug bij een betekenisvolle verandering, anders blijft
        # het databestand elke minuut churnen (en her-rendert de UI onnodig).
        prev = s.get('huidig_cilinder_gram')
        changed = prev is None or abs(huidig_gram - float(prev)) >= 1.0

        start = s.get('start_cilinder_gram')
        # Geen startgewicht (sensor lag bij start plat): leg de eerste meting
        # vast als nulpunt en wacht op de volgende ronde.
        if start is None:
            patch['start_cilinder_gram'] = round(huidig_gram, 1)
            patch['verbruikt_co2_gram_live'] = 0.0
            updates[s['id']] = patch
            continue

        # Fles zwaarder dan bij start (> 50 g): tijdens carboniseren onmogelijk —
        # duidt op een verwisselde/bijgevulde fles of een eenheid-mismatch bij
        # start (bv. start in gram, sensor nu in kg). Herijk het nulpunt naar de
        # huidige meting zodat de bewaking zichzelf herstelt zonder herstart.
        if huidig_gram > float(start) + 50:
            patch['start_cilinder_gram'] = round(huidig_gram, 1)
            patch['verbruikt_co2_gram_live'] = 0.0
            updates[s['id']] = patch
            continue

        verbruikt = float(start) - huidig_gram
        if verbruikt < 0:
            verbruikt = 0.0  # kleine meetruis
        patch['verbruikt_co2_gram_live'] = round(verbruikt, 1)

        doel = float(s.get('doel_co2_gram_verbruik') or 0)
        doel_nu_bereikt = doel > 0 and verbruikt >= doel and not s.get('genotificeerd')
        if doel_nu_bereikt:
            patch['doel_bereikt_op'] = now_iso
            patch['genotificeerd'] = True
            if notif.get('enabled') and notif.get('notify_service'):
                batch = next((b for b in batches if b.get('id') == s.get('batch_id')), {}) or {}
                bnaam = batch.get('naam') or batch.get('biernaam') or f"batch {s.get('batch_id')}"
                titel = 'BrewAdmin — carbonisatie gereed'
                bericht = (f"{bnaam}: CO₂-doel bereikt — {round(verbruikt)} g toegevoegd "
                           f"(doel {round(doel)} g). Sluit de carbonisatie af.")
                notify_jobs.append((notif['notify_service'], titel, bericht))

        # Sla over wanneer er niets noemenswaardigs veranderde (sensor stabiel,
        # doel niet net bereikt) — voorkomt schrijf-churn.
        if changed or doel_nu_bereikt:
            updates[s['id']] = patch

    if updates:
        # Her-lees onder lock en merge alleen de bewakingsvelden terug, zodat we
        # gelijktijdige UI-schrijfacties (start/voltooien) niet overschrijven.
        with _data_lock:
            current = _read_json('carbonatie_sessies', []) or []
            for c in current:
                p = updates.get(c.get('id'))
                if p:
                    c.update(p)
            _write_json('carbonatie_sessies', current)

    for service, titel, bericht in notify_jobs:
        ok = _ha_notify(service, titel, bericht)
        _log('carb-co2', f"notify {service}: {'ok' if ok else 'mislukt'}", level=logging.ERROR)


# ── WooCommerce: nieuwe webshoporders opmerken ──────────────────────────────
# De import zelf (order → bestelling, met artikel-/merchherkenning) draait in
# de app (utils/wcOrderImport.ts) — die logica wordt hier bewust niet
# gedupliceerd. De server kijkt alleen periodiek of er webshoporders zijn die
# nog niet als bestelling bestaan, stuurt daar één keer een HA-melding over
# (ook als de app dicht is) en zet ze in `wc_import_status.nieuw`, zodat de
# app bij het openen meteen importeert en de header een teller toont.
WC_ORDERS_INTERVAL_DEFAULT_MIN = 15
WC_ORDERS_PER_PAGE = 50
# `_fields` beperkt het antwoord (WordPress REST); een winkel die het negeert
# kost alleen bandbreedte — de samenvatting kiest de velden zelf.
WC_ORDERS_FIELDS = 'id,number,status,date_created,total,currency,billing,shipping_lines'
WC_IMPORT_STATUSSEN_DEFAULT = ('pending', 'processing', 'on-hold', 'completed')
WC_AFHAAL_METHODEN = ('local_pickup', 'pickup_location', 'local_pickup_plus')
# Wanneer is er voor het laatst gekeken (epoch) en met welk resultaat. Bewust
# niet per tick in de database: dat zou elke ronde een versiebump (en dus een
# refetch bij elke open browser) geven. /api/health toont ze wel.
_wc_orders_laatste_check: float = 0.0
_wc_orders_laatste_fout: str | None = None


def _wc_import_instellingen(creds_raw) -> dict:
    """Importinstellingen uit `woocommerce_creds`, gevalideerd zoals de app dat
    doet (utils/wcImport.ts → wcOrdersPad): interval in minuten (0 = uit),
    statussen alleen uit letters/streepjes, vanaf-datum als JJJJ-MM-DD."""
    creds = creds_raw if isinstance(creds_raw, dict) else {}
    ruw = creds.get('importInterval')
    try:
        interval = WC_ORDERS_INTERVAL_DEFAULT_MIN if ruw in (None, '') else int(float(ruw))
    except (TypeError, ValueError):
        interval = WC_ORDERS_INTERVAL_DEFAULT_MIN
    statussen = []
    for st in (creds.get('importStatussen') or []):
        st = str(st).strip().lower()
        if re.match(r'^[a-z-]+$', st) and st not in statussen:
            statussen.append(st)
    vanaf = str(creds.get('importVanaf') or '').strip()
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', vanaf):
        vanaf = ''
    return {
        'enabled': bool(creds.get('enabled')),
        'interval_min': max(0, interval),
        'statussen': statussen or list(WC_IMPORT_STATUSSEN_DEFAULT),
        'vanaf': vanaf,
    }


def _wc_orders_pad(inst: dict) -> str:
    """Het orders-pad voor de controle: dezelfde selectie als de app, maar
    klein (50 per pagina, alleen samenvattingsvelden)."""
    pad = f"orders?status={','.join(inst['statussen'])}&per_page={WC_ORDERS_PER_PAGE}"
    if inst.get('vanaf'):
        pad += f"&after={inst['vanaf']}T00:00:00"
    return pad + f'&_fields={WC_ORDERS_FIELDS}'


def _wc_order_samenvatting(o) -> dict | None:
    """Wat de app en de melding van een order moeten weten; None als de order
    geen bruikbaar id heeft."""
    if not isinstance(o, dict):
        return None
    try:
        oid = int(o.get('id'))
    except (TypeError, ValueError):
        return None
    billing = o.get('billing') if isinstance(o.get('billing'), dict) else {}
    naam = f"{billing.get('first_name') or ''} {billing.get('last_name') or ''}".strip() \
        or str(billing.get('company') or '').strip()
    levering = ''
    for regel in (o.get('shipping_lines') or []):
        if not isinstance(regel, dict):
            continue
        levering = 'afhalen' if str(regel.get('method_id') or '').lower() in WC_AFHAAL_METHODEN else 'verzenden'
        if levering == 'afhalen':
            break
    return {
        'id': oid,
        'nummer': str(o.get('number') or oid),
        'naam': naam,
        'totaal': str(o.get('total') or ''),
        'valuta': str(o.get('currency') or ''),
        'datum': str(o.get('date_created') or '')[:10],
        'status': str(o.get('status') or ''),
        'levering': levering,
    }


def _wc_nieuwe_orders(orders, bekende_ids, gemeld_ids) -> tuple[list, list, list]:
    """Splits de winkelorders in: nog niet in BrewAdmin (`nieuw`), daarvan nog
    niet gemeld (`te_melden`), en de gemeld-lijst gesnoeid tot orders die nog
    steeds nieuw zijn (zodat hij niet eindeloos groeit)."""
    bekend = {int(x) for x in (bekende_ids or []) if str(x).lstrip('-').isdigit()}
    gemeld = {int(x) for x in (gemeld_ids or []) if str(x).lstrip('-').isdigit()}
    nieuw: list = []
    gezien: set = set()
    for o in (orders or []):
        sv = _wc_order_samenvatting(o)
        if not sv or sv['id'] in bekend or sv['id'] in gezien:
            continue
        gezien.add(sv['id'])
        nieuw.append(sv)
    te_melden = [sv for sv in nieuw if sv['id'] not in gemeld]
    gemeld_bijgewerkt = sorted(i for i in gemeld if i in gezien)
    return nieuw, te_melden, gemeld_bijgewerkt


def _wc_order_melding(sv: dict) -> str:
    delen = [f"#{sv.get('nummer')}"]
    if sv.get('naam'):
        delen.append(sv['naam'])
    bedrag = f"{sv.get('totaal') or ''} {sv.get('valuta') or ''}".strip()
    staart = [x for x in (bedrag, sv.get('levering') or '') if x]
    tekst = ' '.join(delen)
    return f"{tekst} — {' · '.join(staart)}" if staart else tekst


def _wc_orders_tick(now: float | None = None, force: bool = False) -> None:
    """Eén controleronde. Doet niets als WooCommerce uit staat, het interval 0
    is of het interval nog niet verstreken is (`force` slaat die wachttijd
    over — voor tests). Netwerk buiten het datalock; schrijft
    `wc_import_status` alleen als er iets veranderd is."""
    global _wc_orders_laatste_check, _wc_orders_laatste_fout
    now = time.time() if now is None else now
    with _data_lock:
        creds_raw = _read_json('woocommerce_creds', {}) or {}
    inst = _wc_import_instellingen(creds_raw)
    creds = _load_wc_creds()
    if not creds or not inst['enabled'] or inst['interval_min'] <= 0:
        return
    if not force and now - _wc_orders_laatste_check < inst['interval_min'] * 60:
        return
    _wc_orders_laatste_check = now

    status, data = _wc_request(creds, 'GET', _wc_orders_pad(inst))
    orders = None
    fout: str | None = None
    if status == 200:
        try:
            orders = json.loads(data or b'[]')
        except (ValueError, TypeError):
            orders = None
        if not isinstance(orders, list):
            orders, fout = None, 'ongeldig antwoord van de winkel'
    else:
        try:
            d = json.loads(data or b'{}')
            fout = str(d.get('oorzaak') or d.get('message') or f'HTTP {status}') if isinstance(d, dict) else f'HTTP {status}'
        except (ValueError, TypeError):
            fout = f'HTTP {status}'

    with _data_lock:
        huidig = _read_json('wc_import_status', {}) or {}
        bestellingen = _read_json('bestellingen', []) or []
        notif = _read_json('notificatie_instellingen', {}) or {}
    if not isinstance(huidig, dict):
        huidig = {}
    bekend = [b.get('wc_order_id') for b in bestellingen if isinstance(b, dict) and b.get('wc_order_id') is not None]

    if orders is None:
        # Mislukt: houd vast wat we hadden, alleen de fout wordt bijgewerkt.
        nieuw = huidig.get('nieuw') if isinstance(huidig.get('nieuw'), list) else []
        gemeld = sorted({int(x) for x in (huidig.get('gemeld_ids') or []) if str(x).lstrip('-').isdigit()})
    else:
        nieuw, te_melden, gemeld = _wc_nieuwe_orders(orders, bekend, huidig.get('gemeld_ids') or [])
        notify_aan = bool(notif.get('enabled') and notif.get('notify_service'))
        for sv in te_melden:
            # Zonder meldingen telt de order tóch als gemeld: wie later
            # meldingen aanzet, wil geen stapel oude orders op zijn telefoon.
            ok = _ha_notify(notif['notify_service'], 'BrewAdmin — nieuwe webshopbestelling',
                            _wc_order_melding(sv)) if notify_aan else True
            if ok:
                gemeld.append(sv['id'])
            else:
                _log('wc-orders', f"notify {notif.get('notify_service')} mislukt voor order {sv['id']}",
                     level=logging.ERROR)
        gemeld = sorted(set(gemeld))
    _wc_orders_laatste_fout = fout
    if fout:
        _log('wc-orders', f'controle mislukt: {fout}', level=logging.WARNING)

    veranderd = (huidig.get('nieuw') or []) != nieuw \
        or [int(x) for x in (huidig.get('gemeld_ids') or []) if str(x).lstrip('-').isdigit()] != gemeld \
        or (huidig.get('laatste_fout') or None) != (fout or None)
    if not veranderd:
        return
    iso = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    with _data_lock:
        # Her-lees onder lock en raak alleen de servervelden aan: de app zet
        # hier ook haar import-lease (`bezig_tot`/`door`/`laatste_import`).
        weer = _read_json('wc_import_status', {}) or {}
        if not isinstance(weer, dict):
            weer = {}
        weer.update({'nieuw': nieuw, 'gemeld_ids': gemeld, 'laatste_fout': fout, 'laatste_check': iso})
        _write_json('wc_import_status', weer)


def _wc_orders_loop(interval: float = 60.0) -> None:
    """Achtergrondloop: elke minuut kijken of de controle aan de beurt is; het
    ingestelde interval (woocommerce_creds.importInterval, standaard 15 min)
    zit in de tick zelf, zodat een gewijzigde instelling zonder herstart
    meetelt."""
    time.sleep(40)  # kort wachten zodat de server volledig opgestart is
    while True:
        try:
            _wc_orders_tick()
        except Exception as exc:
            _log('wc-orders', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


# ── Website-telemetrie ──────────────────────────────────────────────────────
# Elk uur een momentopname met echte brouwerijcijfers naar de webshop, waar
# de plugin Craftery Brouwerij (1.1.0+) ze in de telemetriestrip en in
# `{brouwerij:…}`-plaatshouders toont. Het bericht vervangt telkens het vorige
# helemaal. Optioneel en standaard uit: BrewAdmin is een openbare add-on, en
# alleen een webshop met die plugin kent de route.
#
# Publiek, dus alleen wat de brouwer per onderdeel aanzet — en nooit klanten,
# bestellingen, prijzen, recepten of financiën. Elk getal komt uit dezelfde
# afleiding als in de app; wat de app niet weet, gaat niet mee (een geschat
# getal op een publieke pagina is erger dan geen getal).

WEBSITE_ONDERDELEN = ('gisting', 'sensoren', 'hop_kg', 'mout_kg',
                      'liters_tank', 'liters_verpakt', 'batches_gebrouwen')
WEBSITE_INTERVAL_DEFAULT_MIN = 60
WEBSITE_INTERVAL_MIN = 15
WEBSITE_INTERVAL_MAX = 240
WEBSITE_MAX_BYTES = 8 * 1024
# De plugin weigert een tweede bericht binnen 10 seconden (429).
WEBSITE_MIN_TUSSENPOOS_S = 10.0
# Een temperatuur uit `gist_metingen` die ouder is, gaat niet meer mee.
WEBSITE_TEMP_MAX_LEEFTIJD_S = 2 * 3600.0
# Grenzen van het contract (plugin Craftery Brouwerij 1.1.0).
_WEBSITE_GRENZEN = {
    'bron': 40, 'gisting_max': 8, 'tank': 12, 'bier': 60,
    'temp': (-30.0, 120.0), 'sensoren': (0, 999),
    'waarden_max': 20, 'waarde_tekst': 40,
}
_WEBSITE_WAARDE_NAAM = re.compile(r'^[a-z0-9_]{1,32}$')
_WEBSITE_HA_ONBEREIKBAAR = ('unavailable', 'unknown')
# Statussen waarin er bier in de tank zit (TANK_BEZET_STATUSSEN in
# utils/calculations.ts) en waarin een batch gebrouwen is.
_WEBSITE_IN_TANK = ('Vergisten', 'Conditioneren')
_WEBSITE_GEBROUWEN = ('Vergisten', 'Conditioneren', 'Afgevuld', 'Verpakt', 'Gesloten')
# Massa-eenheden van een lot → kilogram (UNIT_BASE in utils/constants.ts).
_WEBSITE_KG = {'g': 0.001, 'kg': 1.0}

_website_lock = threading.Lock()
_website_laatste_poging: float = 0.0
_website_laatste_verzending: float = 0.0
_app_versie_cache: str | None = None


def _app_versie() -> str:
    """Versie uit config.yaml (die staat naast server.py, ook in de container);
    leeg als hij niet te lezen is."""
    global _app_versie_cache
    if _app_versie_cache is None:
        versie = ''
        try:
            tekst = (Path(__file__).resolve().parent / 'config.yaml').read_text(encoding='utf-8')
            m = re.search(r'^version:\s*["\']?([0-9][0-9A-Za-z.\-+]*)', tekst, re.M)
            versie = m.group(1) if m else ''
        except OSError:
            versie = ''
        _app_versie_cache = versie
    return _app_versie_cache


def _website_instellingen(ruw) -> dict:
    """`website_telemetrie`, gevalideerd: aan/uit, interval (15–240 min) en een
    schakelaar per onderdeel. Alles staat uit tenzij het expliciet `true` is."""
    r = ruw if isinstance(ruw, dict) else {}
    try:
        interval = int(float(r.get('interval_min')))
    except (TypeError, ValueError):
        interval = WEBSITE_INTERVAL_DEFAULT_MIN
    interval = max(WEBSITE_INTERVAL_MIN, min(WEBSITE_INTERVAL_MAX, interval))
    ond = r.get('onderdelen') if isinstance(r.get('onderdelen'), dict) else {}
    return {
        'enabled': r.get('enabled') is True,
        'interval_min': interval,
        'onderdelen': {k: ond.get(k) is True for k in WEBSITE_ONDERDELEN},
    }


def _website_tekst(waarde, maximum: int) -> str:
    """Tekst zoals de site hem toont: geen HTML of stuurtekens, witruimte
    samengevoegd, hooguit `maximum` tekens."""
    s = re.sub(r'<[^>]*>', '', str(waarde if waarde is not None else ''))
    s = re.sub(r'[\x00-\x1f\x7f]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s[:maximum].rstrip()


def _website_getal(waarde) -> float:
    """Number(x) uit de app, met 0 voor wat geen eindig getal is."""
    try:
        v = float(waarde if waarde not in (None, '') else 0)
    except (TypeError, ValueError):
        return 0.0
    return v if math.isfinite(v) else 0.0


def _afv_aantal(a: dict) -> float:
    """afvAantal() in utils/calculations.ts."""
    return _website_getal(a.get('hoeveelheid') if a.get('hoeveelheid') is not None else a.get('aantal'))


def _afv_inhoud(a: dict) -> float:
    """afvInhoud() in utils/calculations.ts."""
    return _website_getal(a.get('inhoud_per_eenheid') if a.get('inhoud_per_eenheid') is not None
                          else a.get('inhoud_liter'))


def _tank_rest_volume(batch: dict, afvullingen: list, verliezen: list) -> float:
    """Liters die nog in de tank staan. Spiegelt tankRestVolume() in
    utils/calculations.ts: vergist volume min wat al is afgevuld en de
    geregistreerde verliesposten."""
    totaal = _website_getal(batch.get('liter_vergist') or batch.get('kook_volume'))
    if not totaal:
        return 0.0
    bid = batch.get('id')
    afgevuld = sum(_afv_aantal(a) * _afv_inhoud(a) for a in afvullingen
                   if isinstance(a, dict) and a.get('batch_id') == bid)
    verlies = sum(_website_getal(r.get('liter')) for r in verliezen
                  if isinstance(r, dict) and r.get('batch_id') == bid)
    return max(0.0, totaal - afgevuld - verlies)


def _loc_sleutel(waarde) -> str:
    """Locatiesleutel zoals JavaScript hem in een object zet (altijd tekst)."""
    if isinstance(waarde, bool):
        return 'true' if waarde else 'false'
    if isinstance(waarde, float) and waarde.is_integer():
        return str(int(waarde))
    return 'null' if waarde is None else str(waarde)


def _voorraad_per_locatie(afv: dict, locaties: list, uitleveringen: list,
                          verplaatsingen: list, afboekingen: list) -> dict:
    """Voorraad (in eenheden) van één afvulling per locatie. Python-spiegel van
    voorraadPerLocatie() in utils/calculations.ts — wijzig je daar een regel,
    wijzig hem hier ook. Alles begint op de AGP; verplaatsingen, uitleveringen
    en afboekingen volgen op datum, elk gecapt op wat er op de bron staat; een
    afboeking zonder locatie die niet op de AGP past, schuift door naar de
    locaties die wél voorraad hebben. Een afboeking met een negatief aantal is
    een bijboeking (inventarisatie-overschot) en komt er op die locatie bij."""
    agp = next((l for l in locaties if isinstance(l, dict) and l.get('is_agp')), None)
    if agp is None:
        agp = next((l for l in locaties if isinstance(l, dict)), None) or {'id': 1}
    agp_id = _loc_sleutel(agp.get('id'))
    result: dict = {agp_id: _afv_aantal(afv)}
    aid = afv.get('id')

    bewegingen = []  # (datum, van, naar|None, aantal, bron_onbekend, is_afboeking)
    for v in verplaatsingen:
        if isinstance(v, dict) and v.get('afvulling_id') == aid:
            # Een ontbrekend doel is in JS `undefined` (niets erbij), een
            # expliciete null wordt een sleutel 'null' — zelfde hier.
            naar = _loc_sleutel(v['naar_locatie_id']) if 'naar_locatie_id' in v else None
            bewegingen.append((str(v.get('datum') or ''), _loc_sleutel(v.get('van_locatie_id')),
                               naar, _website_getal(v.get('aantal')), False, False))
    for u in uitleveringen:
        if isinstance(u, dict) and u.get('afvulling_id') == aid:
            bron = u.get('bron_locatie_id')
            bewegingen.append((str(u.get('datum') or ''),
                               agp_id if bron is None else _loc_sleutel(bron),
                               None, _website_getal(u.get('aantal')), False, False))
    for a in afboekingen:
        if isinstance(a, dict) and a.get('afvulling_id') == aid:
            bron = a.get('bron_locatie_id')
            bewegingen.append((str(a.get('datum') or ''),
                               agp_id if bron is None else _loc_sleutel(bron),
                               None, _website_getal(a.get('aantal')), bron is None, True))
    bewegingen.sort(key=lambda b: b[0])  # stabiel, zoals Array.sort

    def neem_af(loc: str, hoeveel: float) -> float:
        werkelijk = min(hoeveel, max(0.0, result.get(loc, 0.0)))
        if werkelijk > 0:
            result[loc] = result.get(loc, 0.0) - werkelijk
        return werkelijk

    def num_sleutel(k: str):
        try:
            return (0, float(k))
        except ValueError:
            return (1, k)

    for _datum, van, naar, aantal, onbekend, is_afboeking in bewegingen:
        if is_afboeking and aantal < 0:
            # Bijboeking: de gevonden flesjes komen erbij op die locatie.
            result[van] = result.get(van, 0.0) - aantal
            continue
        if aantal <= 0:
            continue
        genomen = neem_af(van, aantal)
        if onbekend and naar is None and genomen < aantal:
            for loc in sorted((k for k in result if k != van and result.get(k, 0) > 0), key=num_sleutel):
                if genomen >= aantal:
                    break
                genomen += neem_af(loc, aantal - genomen)
        if naar is not None and genomen > 0:
            result[naar] = result.get(naar, 0.0) + genomen
    return {k: max(0.0, v) for k, v in result.items()}


def _website_rond(waarde: float, decimalen: int):
    """Afronden voor de site: een geheel getal wordt ook een int in de JSON."""
    r = round(waarde, decimalen)
    return int(r) if float(r).is_integer() else r


def _website_temp_uit_ha(staat) -> float | None:
    try:
        v = float(staat)
    except (TypeError, ValueError):
        return None
    laag, hoog = _WEBSITE_GRENZEN['temp']
    return v if math.isfinite(v) and laag <= v <= hoog else None


def _website_temp_uit_metingen(metingen: list, now: float) -> float | None:
    """Laatste temperatuur uit `gist_metingen` van één batch, maar alleen als
    die hooguit twee uur oud is."""
    beste = None
    for m in metingen:
        if not isinstance(m, dict):
            continue
        temp = _website_temp_uit_ha(m.get('temp') if m.get('temp') not in (None, '') else None)
        ts = _meting_epoch(m)
        if temp is None or ts is None:
            continue
        if now - ts > WEBSITE_TEMP_MAX_LEEFTIJD_S or ts - now > 300:
            continue
        if beste is None or ts >= beste[0]:
            beste = (ts, temp)
    return beste[1] if beste else None


def _website_sensoren(ha_inst: dict) -> list:
    """Gekoppelde sensoren (entity + tank), één keer per entity. Staan de
    HA-sensoren uit, dan zijn er geen."""
    if not isinstance(ha_inst, dict) or not ha_inst.get('enabled'):
        return []
    uit, gezien = [], set()
    for s in (ha_inst.get('sensors') or []):
        if not isinstance(s, dict) or not s.get('entity'):
            continue
        entity = str(s['entity'])
        tank = str(s.get('tank')) if s.get('tank') not in (None, '') else None
        if entity in gezien:
            for x in uit:
                if x['entity'] == entity and tank:
                    x['tanks'].add(tank)
            continue
        gezien.add(entity)
        uit.append({'entity': entity, 'tanks': {tank} if tank else set()})
    return uit


def _website_actieve_batches(batches: list) -> list:
    return [b for b in batches if isinstance(b, dict) and b.get('tank')
            and b.get('status') in _WEBSITE_IN_TANK]


def _website_nodige_entities(inst: dict, ha_inst: dict, batches: list) -> list:
    """Welke HA-entities de loop live moet uitlezen voor dit bericht."""
    ond = inst['onderdelen']
    sensoren = _website_sensoren(ha_inst)
    if ond.get('sensoren'):
        return [s['entity'] for s in sensoren]
    if ond.get('gisting'):
        tanks = {str(b.get('tank')) for b in _website_actieve_batches(batches)}
        return [s['entity'] for s in sensoren if s['tanks'] & tanks]
    return []


def _website_bericht(inst: dict, data: dict, live: dict, now: float, bron: str) -> dict:
    """Het bericht voor de webshop — pure functie, data in, dict uit.

    `inst` komt uit _website_instellingen, `data` bevat de gelezen keys
    (batches, tanks, ha_instellingen, gist_metingen, tank_alarmen, lots,
    ingredienten, afvullingen, verlies_registraties, uitleveringen,
    verplaatsingen, afboekingen, locaties) en `live` de ruwe HA-staat per
    entity (None = niet uit te lezen). Met alle onderdelen uit is het bericht
    leeg. Alle grenzen van het contract worden hier gehaald, zodat het
    voorbeeld in de app is wat er op de site komt."""
    ond = inst.get('onderdelen') or {}
    if not any(ond.get(k) for k in WEBSITE_ONDERDELEN):
        return {}

    def lijst(key: str) -> list:
        v = data.get(key)
        return v if isinstance(v, list) else []

    ha_inst = data.get('ha_instellingen') if isinstance(data.get('ha_instellingen'), dict) else {}
    batches = lijst('batches')
    afvullingen = lijst('afvullingen')
    verliezen = lijst('verlies_registraties')
    sensoren = _website_sensoren(ha_inst)
    bericht: dict = {'bron': _website_tekst(bron, _WEBSITE_GRENZEN['bron'])}

    if ond.get('gisting'):
        tanks = {str(t.get('id')): t for t in lijst('tanks') if isinstance(t, dict)}
        entity_per_tank: dict = {}
        for s in sensoren:
            for tank in sorted(s['tanks']):
                entity_per_tank.setdefault(tank, s['entity'])
        metingen_per_batch: dict = {}
        for m in lijst('gist_metingen'):
            if isinstance(m, dict):
                metingen_per_batch.setdefault(m.get('batch_id'), []).append(m)
        regels = []
        for b in _website_actieve_batches(batches):
            # Een lege tank gaat niet mee: alles al afgevuld of als verlies
            # geboekt. Zonder bekend volume weten we dat niet en telt hij mee.
            if _website_getal(b.get('liter_vergist') or b.get('kook_volume')) > 0 \
                    and _tank_rest_volume(b, afvullingen, verliezen) <= 0:
                continue
            tank_id = str(b.get('tank'))
            tank = tanks.get(tank_id) or {}
            naam = _website_tekst(tank.get('naam') or tank.get('id') or tank_id, _WEBSITE_GRENZEN['tank'])
            biernaam = _website_tekst(b.get('naam') or b.get('biernaam') or '', 200)
            nummer = _website_tekst(b.get('batch_nummer') or '', 20)
            bier = _website_tekst(f'#{nummer} {biernaam}' if nummer else biernaam, _WEBSITE_GRENZEN['bier'])
            if not naam or not bier:
                continue  # zonder bier geen regel op de site
            regel = {'tank': naam, 'bier': bier}
            entity = entity_per_tank.get(tank_id)
            temp = _website_temp_uit_ha(live.get(entity)) if entity else None
            if temp is None:
                temp = _website_temp_uit_metingen(metingen_per_batch.get(b.get('id'), []), now)
            if temp is not None:
                regel['temp'] = _website_rond(temp, 1)
            regels.append(regel)
        regels.sort(key=lambda r: (r['tank'].lower(), r['bier'].lower()))
        if regels:
            bericht['gisting'] = regels[:_WEBSITE_GRENZEN['gisting_max']]

    if ond.get('sensoren') and sensoren:
        stil = {str(a.get('tank')) for a in lijst('tank_alarmen')
                if isinstance(a, dict) and not a.get('hersteld_op') and a.get('soort') == 'sensor_stil'}
        online = 0
        for s in sensoren:
            staat = live.get(s['entity'])
            bereikbaar = isinstance(staat, str) and staat.strip() != '' \
                and staat.strip().lower() not in _WEBSITE_HA_ONBEREIKBAAR
            if bereikbaar and not (s['tanks'] & stil):
                online += 1
        laag, hoog = _WEBSITE_GRENZEN['sensoren']
        totaal = max(laag, min(hoog, len(sensoren)))
        bericht['sensoren'] = {'online': max(laag, min(totaal, online)), 'totaal': totaal}

    waarden: dict = {}
    if ond.get('hop_kg') or ond.get('mout_kg'):
        soort = {i.get('id'): i.get('type') for i in lijst('ingredienten') if isinstance(i, dict)}
        kg = {'Hop': 0.0, 'Mout': 0.0}
        for lot in lijst('lots'):
            if not isinstance(lot, dict) or not lot.get('beschikbaar'):
                continue
            hoeveel = _website_getal(lot.get('hoeveelheid'))
            factor = _WEBSITE_KG.get(str(lot.get('eenheid') or ''))
            t = soort.get(lot.get('ingredient_id'))
            if hoeveel > 0 and factor is not None and t in kg:
                kg[t] += hoeveel * factor
        if ond.get('hop_kg'):
            waarden['hop_kg'] = _website_rond(kg['Hop'], 2)
        if ond.get('mout_kg'):
            waarden['mout_kg'] = _website_rond(kg['Mout'], 1)
    if ond.get('liters_tank'):
        waarden['liters_tank'] = _website_rond(
            sum(_tank_rest_volume(b, afvullingen, verliezen) for b in _website_actieve_batches(batches)), 0)
    if ond.get('liters_verpakt'):
        locaties, uit = lijst('locaties'), lijst('uitleveringen')
        verpl, afb = lijst('verplaatsingen'), lijst('afboekingen')
        liters = sum(sum(_voorraad_per_locatie(a, locaties, uit, verpl, afb).values()) * _afv_inhoud(a)
                     for a in afvullingen if isinstance(a, dict))
        waarden['liters_verpakt'] = _website_rond(liters, 0)
    if ond.get('batches_gebrouwen'):
        waarden['batches_gebrouwen'] = sum(1 for b in batches if isinstance(b, dict)
                                           and b.get('status') in _WEBSITE_GEBROUWEN)
    waarden = {k: v for k, v in waarden.items() if _WEBSITE_WAARDE_NAAM.match(k)}
    if waarden:
        bericht['waarden'] = dict(list(waarden.items())[:_WEBSITE_GRENZEN['waarden_max']])

    # Vangnet voor de 8 kB van de plugin (met deze grenzen haal je die niet).
    while len(_website_json(bericht)) > WEBSITE_MAX_BYTES and bericht.get('gisting'):
        bericht['gisting'] = bericht['gisting'][:-1]
    return bericht


def _website_json(bericht: dict) -> bytes:
    return json.dumps(bericht, ensure_ascii=False, separators=(',', ':')).encode('utf-8')


def _website_antwoord(ruw: bytes) -> dict:
    """Het deel van het plugin-antwoord dat de app toont, begrensd: het komt
    van buiten."""
    try:
        d = json.loads(ruw or b'{}')
    except (ValueError, TypeError):
        return {}
    if not isinstance(d, dict):
        return {}

    def tekstlijst(v, n: int, lengte: int) -> list:
        return [_website_tekst(x, lengte) for x in (v if isinstance(v, list) else [])[:n]
                if isinstance(x, (str, int, float))]

    uit: dict = {
        'versie': _website_tekst(d.get('versie') or '', 20),
        'ontvangen': _website_tekst(d.get('ontvangen') or '', 40) or None,
        'vers': d.get('vers') is True,
        'regels': tekstlijst(d.get('regels'), 8, 200),
        'plaatshouders': tekstlijst(d.get('plaatshouders'), 60, 40),
    }
    try:
        uit['max_leeftijd'] = int(d.get('max_leeftijd'))
    except (TypeError, ValueError):
        uit['max_leeftijd'] = None
    return uit


def _website_fout(status: int, ruw: bytes) -> dict:
    """Foutcode die de app naar gewone taal vertaalt (zie het contract)."""
    code = {400: 'ongeldig', 401: 'sleutel', 403: 'rechten', 404: 'plugin',
            413: 'te_groot', 429: 'te_snel'}.get(status)
    fout: dict = {'http': status}
    try:
        d = json.loads(ruw or b'{}')
    except (ValueError, TypeError):
        d = {}
    if not isinstance(d, dict):
        d = {}
    if code is None and status in (502, 504) and d.get('oorzaak'):
        code = 'netwerk'
        fout['oorzaak'] = _website_tekst(d.get('oorzaak'), 20)
        if isinstance(d.get('timeout'), (int, float)):
            fout['timeout'] = int(d['timeout'])
    fout['code'] = code or 'http'
    if d.get('code'):
        fout['wp_code'] = _website_tekst(d.get('code'), 60)
    return fout


def _website_gegevens() -> dict:
    """Leest alle keys die het bericht nodig heeft (onder het datalock)."""
    keys = ('batches', 'tanks', 'ha_instellingen', 'gist_metingen', 'tank_alarmen', 'lots',
            'ingredienten', 'afvullingen', 'verlies_registraties', 'uitleveringen',
            'verplaatsingen', 'afboekingen', 'locaties')
    with _data_lock:
        return {k: _read_json(k, {} if k == 'ha_instellingen' else []) for k in keys}


def _ha_fetch_ruwe_staat(entity_id: str) -> str | None:
    """De ruwe `state` van een HA-entity (ook 'unavailable'/'unknown'); None
    als de Supervisor niet te bereiken is."""
    token = os.environ.get('SUPERVISOR_TOKEN', '')
    if not token or not re.match(r'^[a-z_]+\.[a-z0-9_]+$', str(entity_id)):
        return None
    try:
        req = urllib.request.Request(
            f'{HA_SUPERVISOR_BASE}/states/{entity_id}',
            headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
        with urllib.request.urlopen(req, timeout=5) as r:
            staat = json.loads(r.read()).get('state')
            return str(staat) if staat is not None else None
    except (urllib.error.URLError, ValueError, TypeError, OSError, AttributeError):
        return None


def _website_bericht_nu(inst: dict) -> dict:
    """Stelt het bericht van dit moment samen: keys lezen, sensoren live
    uitlezen (buiten het datalock), en dan de pure functie."""
    if not any(inst['onderdelen'].values()):
        return {}
    data = _website_gegevens()
    ha_inst = data['ha_instellingen'] if isinstance(data['ha_instellingen'], dict) else {}
    batches = data['batches'] if isinstance(data['batches'], list) else []
    live = {e: _ha_fetch_ruwe_staat(e) for e in _website_nodige_entities(inst, ha_inst, batches)}
    bron = f'BrewAdmin {_app_versie()}'.strip()
    return _website_bericht(inst, data, live, time.time(), bron)


def _website_status_bij(velden: dict) -> dict:
    """Werk `website_telemetrie_status` bij (alleen de server schrijft hier)."""
    with _data_lock:
        st = _read_json('website_telemetrie_status', {}) or {}
        if not isinstance(st, dict):
            st = {}
        st.update(velden)
        _write_json('website_telemetrie_status', st)
    return st


def _website_verstuur(creds: dict, bericht: dict, handmatig: bool = False) -> dict:
    """POST het bericht — zonder herkansing: de volgende ronde komt vanzelf en
    de site verdraagt één gemist bericht. Legt de uitkomst vast in
    `website_telemetrie_status`. Twee berichten binnen 10 seconden weigert
    de plugin; dat houden we hier al tegen."""
    global _website_laatste_verzending
    with _website_lock:
        nu = time.time()
        if nu - _website_laatste_verzending < WEBSITE_MIN_TUSSENPOOS_S:
            return {'ok': False, 'fout': {'code': 'te_snel', 'http': None}}
        _website_laatste_verzending = nu
        status, ruw = _wc_request(creds, 'POST', WEBSITE_SUBPATH, _website_json(bericht),
                                  herkansing=False, api_pad=WEBSITE_API_PATH)
    iso = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    leeg = not bericht
    velden: dict = {'laatste_poging': iso, 'handmatig': handmatig, 'leeg': leeg}
    if 200 <= status < 300:
        antwoord = _website_antwoord(ruw)
        velden.update({'gelukt': True, 'laatst_gelukt': iso, 'fout': None,
                       'antwoord': antwoord, 'op_site': not leeg})
        _log('website', 'leeg bericht verstuurd' if leeg
             else f"bericht verstuurd ({len(antwoord.get('regels') or [])} regels op de site)")
        uitkomst = {'ok': True, 'antwoord': antwoord}
    else:
        fout = _website_fout(status, ruw)
        velden.update({'gelukt': False, 'fout': fout})
        # Een leeg bericht dat de site definitief weigert (sleutel, rechten,
        # plugin weg) heeft geen zin om te herhalen: er staat dan ook niets
        # (meer) dat we kunnen weghalen.
        if leeg and fout['code'] in ('sleutel', 'rechten', 'plugin'):
            velden['op_site'] = False
        _log('website', f"versturen mislukt: {fout['code']}"
             f"{' (' + fout['oorzaak'] + ')' if fout.get('oorzaak') else ''} — HTTP {status}",
             level=logging.WARNING)
        uitkomst = {'ok': False, 'fout': fout}
    _website_status_bij(velden)
    return uitkomst


def _website_tick(now: float | None = None, force: bool = False) -> dict | None:
    """Eén ronde. Verstuurt alleen als de koppeling aan staat, er minstens één
    onderdeel aan staat, WooCommerce gekoppeld is en het interval verstreken is
    (`force` slaat die wachttijd over — voor tests). Is de functie uitgezet
    terwijl er nog cijfers op de site staan, dan gaat er één leeg bericht
    heen, zodat de strip meteen verdwijnt en niet pas na drie uur. Verder
    stil: niets te doen is geen logregel."""
    global _website_laatste_poging
    now = time.time() if now is None else now
    with _data_lock:
        inst = _website_instellingen(_read_json('website_telemetrie', {}))
        wc_raw = _read_json('woocommerce_creds', {}) or {}
        status = _read_json('website_telemetrie_status', {}) or {}
    if not isinstance(status, dict):
        status = {}
    creds = _load_wc_creds()
    if not creds:
        return None
    wacht = not force and now - _website_laatste_poging < inst['interval_min'] * 60
    if not (inst['enabled'] and any(inst['onderdelen'].values())):
        if not status.get('op_site'):
            return None
        # De eerste poging meteen; een mislukte pas na het interval opnieuw.
        if status.get('leeg') and status.get('gelukt') is False and wacht:
            return None
        _website_laatste_poging = now
        return _website_verstuur(creds, {})
    if not (isinstance(wc_raw, dict) and wc_raw.get('enabled')) or wacht:
        return None
    _website_laatste_poging = now
    return _website_verstuur(creds, _website_bericht_nu(inst))


def _website_loop(interval: float = 60.0) -> None:
    """Achtergrondloop: elke minuut kijken of de telemetrie en de brouwlog aan
    de beurt zijn; het interval zit in elke tick zelf, zodat een gewijzigde
    instelling zonder herstart meetelt. Eerste ronde zo'n twee minuten na de
    start. Een fout in de ene houdt de andere niet tegen."""
    time.sleep(120)
    while True:
        try:
            _website_tick()
        except Exception as exc:
            _log('website', f'error: {exc}', level=logging.ERROR)
        try:
            _brouwlog_tick()
        except Exception as exc:
            _log('website', f'brouwlog error: {exc}', level=logging.ERROR)
        time.sleep(interval)


# ── Brouwlog: per aangevinkte batch een release note op de webshop ──────────
# De plugin Craftery Brouwerij (1.2.0+) bewaart per batch een korte release
# note; het Craftery-thema (6.8.0+) zet die op /brouwlog/. De server stuurt de
# batches die de brouwer per batch aanvinkt (`brouwlog_publiek`), met een eigen
# publieke notitie (`brouwlog_notitie`) — los van `notities` en
# `batch_notities`, die intern blijven.
#
# Altijd de hele lijst met "alles": true: wat er niet in staat, verdwijnt van de
# site. Een uitgevinkte batch is dus bij het volgende bericht weg en de site kan
# niet uit de pas lopen. Alleen versturen als het bericht anders is dan het
# laatst gelukte (hash zonder `bron`), en voor de zekerheid eens per dag.
#
# Optioneel en standaard uit (`website_brouwlog.enabled`). Publiek, dus alleen:
# nummer, bier, status, brouw- en afvuldatum, liters, flessen, gemeten
# ABV/OG/FG, tank, de notitie en het WooCommerce-product voor de link. Nooit
# fusten, de taplijst, klanten, bestellingen, prijzen, recepten, interne
# notities of verwachte waarden. Wat de app niet zeker weet, gaat niet mee.
#
# Elke afleiding hier heeft een spiegel in utils/brouwlog.ts (de regel bij de
# batch in de app); src/utils/__tests__/brouwlogContract.json bewaakt in
# pytest én vitest dat beide hetzelfde opleveren.

BROUWLOG_RONDE_S = 15 * 60
BROUWLOG_HERHAAL_S = 24 * 3600
BROUWLOG_MAX_BATCHES = 50
BROUWLOG_MAX_BYTES = 64 * 1024
# De plugin weigert een tweede brouwlogbericht binnen 10 seconden (429); een
# eigen slot, los van de telemetrie.
BROUWLOG_MIN_TUSSENPOOS_S = 10.0
# Grenzen van het contract (plugin Craftery Brouwerij 1.2.0, brouwlog.php).
_BROUWLOG_GRENZEN = {
    'bron': 40, 'bier': 60, 'tank': 12, 'notitie': 600, 'sku': 100,
    'nummer': (1, 999999), 'liters': (0.1, 10000.0), 'flessen': (1, 100000),
    'abv': (0.0, 20.0), 'sg': (0.98, 1.2), 'jaar_vanaf': 2018,
}
# Fase van de batch → status op de site. Gepland gaat nooit mee.
_BROUWLOG_STATUS = {'Brouwen': 'gebrouwen', 'Vergisten': 'vergisten',
                    'Conditioneren': 'conditioneren', 'Afgevuld': 'afgevuld',
                    'Gesloten': 'afgevuld'}
# Oude statusnamen tellen als hun huidige fase (normaliseerStatus in
# utils/volgendeStap.ts).
_BROUWLOG_OUDE_STATUS = {'Verpakt': 'Afgevuld', 'Vergisting': 'Vergisten',
                         'Lagering': 'Conditioneren'}
# Vanaf deze statussen ligt of lag het bier in een tank; bij Brouwen is de tank
# alleen gereserveerd (geclaimd wordt hij pas bij Vergisten).
_BROUWLOG_TANK_STATUS = ('vergisten', 'conditioneren', 'afgevuld')
_BROUWLOG_VERPAKKING = ('fles', 'blik', 'fust')
_BROUWLOG_OCTET = re.compile(r'%[a-f0-9]{2}', re.I)
# Stuurtekens (C0, DEL, C1) en witruimte: dezelfde tekenklassen als in
# utils/brouwlog.ts, zodat Python en JavaScript precies hetzelfde wegpoetsen.
_BROUWLOG_STUUR = re.compile('[\x00-\x1f\x7f-\x9f]')
_BROUWLOG_STUUR_BEHALVE_ENTER = re.compile('[\x00-\x09\x0b-\x1f\x7f-\x9f]')
_BROUWLOG_WIT = re.compile('[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]+')
_BROUWLOG_GETAL = re.compile(r'-?[0-9]+(?:\.[0-9]+)?')

_brouwlog_lock = threading.Lock()
_brouwlog_laatste_ronde: float = 0.0
_brouwlog_laatste_verzending: float = 0.0


def _brouwlog_instellingen(ruw) -> dict:
    """`website_brouwlog`, gevalideerd: alleen een echte `true` zet hem aan."""
    r = ruw if isinstance(ruw, dict) else {}
    return {'enabled': r.get('enabled') is True}


def _brouwlog_zonder_octetten(s: str) -> str:
    """WordPress (sanitize_text_field) haalt `%xx` weg, ook een die pas na het
    weghalen ontstaat. Hier vooraf, zodat het voorbeeld klopt met de site."""
    m = _BROUWLOG_OCTET.search(s)
    while m:
        s = s.replace(m.group(0), '')
        m = _BROUWLOG_OCTET.search(s)
    return s


def _brouwlog_tekst(waarde, maximum: int) -> str:
    """Eén regel tekst zoals de plugin hem bewaart (crfb_schoon_tekst): geen
    HTML of losse `<`, geen stuurtekens of `%xx`, witruimte samengevoegd,
    hooguit `maximum` tekens. Wat hier uitkomt laat de plugin ongemoeid."""
    if waarde is None or isinstance(waarde, (bool, list, dict)):
        return ''
    s = re.sub(r'<[^>]*>', '', str(waarde)).replace('<', '')
    s = _BROUWLOG_STUUR.sub(' ', s)
    s = _brouwlog_zonder_octetten(s)
    s = _BROUWLOG_WIT.sub(' ', s).strip(' ')
    return s[:maximum].rstrip(' ')


def _brouwlog_notitie(waarde) -> str:
    """De publieke notitie zoals de plugin hem bewaart (crfb_brouwlog_notitie):
    platte tekst, een enter blijft een nieuwe regel, hooguit één witregel
    achter elkaar, hooguit 600 tekens."""
    if not isinstance(waarde, str):
        return ''
    s = waarde.replace('\r\n', '\n').replace('\r', '\n')
    s = re.sub(r'<[^>]*>', '', s).replace('<', '')
    s = _BROUWLOG_STUUR_BEHALVE_ENTER.sub(' ', s)
    s = _brouwlog_zonder_octetten(s)
    s = '\n'.join(_BROUWLOG_WIT.sub(' ', r).strip(' ') for r in s.split('\n'))
    s = re.sub(r'\n{3,}', '\n\n', s).strip('\n')
    return s[:_BROUWLOG_GRENZEN['notitie']].rstrip(' \n')


def _brouwlog_rond(waarde: float, decimalen: int):
    """Half naar boven afronden op de decimale schrijfwijze van het getal —
    dezelfde uitkomst als `rond()` in utils/brouwlog.ts. Een geheel getal
    wordt een int in de JSON."""
    d = decimal.Decimal(repr(float(waarde))).quantize(
        decimal.Decimal(1).scaleb(-decimalen), rounding=decimal.ROUND_HALF_UP)
    v = float(d)
    return int(v) if v.is_integer() else v


def _brouwlog_getal(waarde, grenzen: tuple, decimalen: int):
    """Een getal (of een tekst als "1.072") afgerond en binnen de grenzen van
    het contract, anders None."""
    if isinstance(waarde, bool) or waarde is None:
        return None
    if isinstance(waarde, str):
        if not _BROUWLOG_GETAL.fullmatch(waarde.strip()):
            return None
        v = float(waarde)
    elif isinstance(waarde, (int, float)):
        v = float(waarde)
    else:
        return None
    if not math.isfinite(v):
        return None
    r = _brouwlog_rond(v, decimalen)
    laag, hoog = grenzen
    return r if laag <= r <= hoog else None


def _brouwlog_nummer(waarde) -> int | None:
    """Het batchnummer als geheel getal 1…999999 ("126" en "#126" mogen),
    anders None."""
    if isinstance(waarde, bool) or waarde is None:
        return None
    if isinstance(waarde, (int, float)):
        if not math.isfinite(waarde) or not float(waarde).is_integer():
            return None
        n = int(waarde)
    else:
        s = str(waarde).strip().lstrip('#').strip()
        if not re.fullmatch(r'[0-9]{1,6}', s):
            return None
        n = int(s)
    laag, hoog = _BROUWLOG_GRENZEN['nummer']
    return n if laag <= n <= hoog else None


def _brouwlog_datum(waarde, jaar_nu: int) -> str | None:
    """JJJJ-MM-DD (een tijd erachter mag), niet vóór 2018 en niet na volgend
    jaar — de regel van de plugin (crfb_brouwlog_datum)."""
    if not isinstance(waarde, str):
        return None
    m = re.match(r'([0-9]{4})-([0-9]{2})-([0-9]{2})', waarde.strip())
    if not m:
        return None
    try:
        d = datetime.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    except ValueError:
        return None
    if d.year < _BROUWLOG_GRENZEN['jaar_vanaf'] or d.year > jaar_nu + 1:
        return None
    return d.isoformat()


def _brouwlog_lokale_dag(iso) -> str | None:
    """De dag van een tijdstip zoals de app hem ziet: met Z of een offset in
    lokale tijd (de start van een afvulsessie is `toISOString()`), anders de
    datum zoals hij er staat."""
    if not isinstance(iso, str) or not iso.strip():
        return None
    s = iso.strip()
    if 'T' in s and (s.endswith('Z') or re.search(r'[+-][0-9]{2}:?[0-9]{2}$', s)):
        ts = _iso_naar_epoch(s)
        return datetime.datetime.fromtimestamp(ts).date().isoformat() if ts is not None else None
    return s[:10]


def _brouwlog_biernaam(b: dict, producten: list, recepten: list) -> str:
    """batchTitel() in utils/productKeten.ts: de productnaam, dan de naam van
    het (hoofd)recept, dan de eigen naam van de batch."""
    pid = b.get('product_id')
    prod = None
    if pid is not None and not isinstance(pid, bool):
        prod = next((p for p in producten if isinstance(p, dict) and p.get('id') == pid), None)
    recept = None
    rid = b.get('recept_id')
    if rid:
        m = re.match(r'^(.+?)__v.+$', str(rid))  # receptHoofdId
        hoofd = m.group(1) if m else str(rid)
        recept = next((r for r in recepten if isinstance(r, dict) and r.get('id') == hoofd
                       and r.get('is_huidige') is not False), None) \
            or next((r for r in recepten if isinstance(r, dict) and r.get('id') == rid), None)
    naam = (prod or {}).get('naam') or (recept or {}).get('naam') or b.get('naam') or ''
    return str(naam)


def _brouwlog_bier(naam: str, nummer: int) -> str:
    """De biernaam zonder het batchnummer ("Tripel A #126" → "Tripel A"): het
    nummer staat op de site al apart."""
    s = _brouwlog_tekst(naam, 400)
    n = str(nummer)
    zonder = re.sub(r'\( *# *0*' + n + r' *\)|# *0*' + n + r'(?![0-9])', ' ', s)
    if zonder != s:
        s = re.sub(r'^[ \-–—·|:,]+|[ \-–—·|:,]+$', '', zonder)
    return _brouwlog_tekst(s, _BROUWLOG_GRENZEN['bier'])


def _brouwlog_verpakking_soort(a: dict, vp_per_id: dict) -> str | None:
    """'fles', 'blik' of 'fust' — uit de verpakking, anders uit de afvulling.
    None als de app het niet weet (een eigen soort, alleen een naam)."""
    vid = a.get('verpakking_id')
    vp = vp_per_id.get(str(vid)) if vid not in (None, '') else None
    soort = str((vp or {}).get('type') or a.get('verpakking_type') or '').strip().lower()
    return soort if soort in _BROUWLOG_VERPAKKING else None


def _brouwlog_flessen(afvullingen: list, vp_per_id: dict) -> int | None:
    """Het aantal flessen uit de afvullingen van de batch. Fusten en blikken
    tellen niet mee. Staat er een afvulling bij waarvan de app de soort niet
    kent, dan is het niet zuiver te scheiden en gaat het aantal niet mee."""
    totaal = 0.0
    for a in afvullingen:
        aantal = _afv_aantal(a)
        if aantal <= 0:
            continue
        soort = _brouwlog_verpakking_soort(a, vp_per_id)
        if soort is None:
            return None
        if soort == 'fles':
            totaal += aantal
    if totaal <= 0:
        return None
    n = int(_brouwlog_rond(totaal, 0))
    laag, hoog = _BROUWLOG_GRENZEN['flessen']
    return n if laag <= n <= hoog else None


def _brouwlog_tank(b: dict, status: str, tanks_per_id: dict) -> str:
    """De korte tanknaam (zoals op de tankkaart) zolang het bier in een tank
    ligt of lag: de huidige tank, anders de laatste uit de tankhistorie."""
    if status not in _BROUWLOG_TANK_STATUS:
        return ''
    tid = b.get('tank')
    if tid in (None, ''):
        hist = b.get('tank_historie') if isinstance(b.get('tank_historie'), list) else []
        hist = [h for h in hist if isinstance(h, dict) and h.get('tank') not in (None, '')]
        tid = hist[-1]['tank'] if hist else None
    if tid in (None, ''):
        return ''
    tank = tanks_per_id.get(str(tid)) or {}
    return _brouwlog_tekst(tank.get('naam') or tank.get('id') or tid, _BROUWLOG_GRENZEN['tank'])


def _brouwlog_wc_id(art: dict) -> int | None:
    """Het WooCommerce-product-ID van een artikel, als het er een heeft."""
    wc = art.get('wc') if isinstance(art.get('wc'), dict) else {}
    wid = wc.get('wc_id')
    if isinstance(wid, bool) or not isinstance(wid, (int, float)) or not math.isfinite(wid) \
            or not float(wid).is_integer() or wid <= 0:
        return None
    return int(wid)


def _brouwlog_sku(art: dict) -> str:
    """De SKU (artikelnummer) zoals de webshop hem kent."""
    return _brouwlog_tekst(art.get('artikelnummer'), _BROUWLOG_GRENZEN['sku'])


def _brouwlog_in_webshop(art) -> bool:
    """Staat dit artikel in de webshop? Gekoppeld aan een WooCommerce-product,
    of met een SKU die mee gaat in de voorraadpush (`wc_push` niet uit). Nooit
    een concept of privéproduct: daar kan geen bezoeker heen."""
    if not isinstance(art, dict):
        return False
    wc = art.get('wc') if isinstance(art.get('wc'), dict) else {}
    if wc.get('status') not in (None, '', 'publish'):
        return False
    return _brouwlog_wc_id(art) is not None or (bool(_brouwlog_sku(art)) and art.get('wc_push') is not False)


def _brouwlog_koppeling(b: dict, eigen: list, ctx: dict) -> tuple[dict | None, dict | None, str]:
    """Aan welk product (de naam) en welk webshopartikel (de link) de batch in
    de brouwlog hangt: (product, artikel, bron). Spiegel: `brouwlogKoppeling`
    in utils/brouwlog.ts.

    - `brouwlog_artikel` = een artikel-id: dat artikel, gekozen bij de batch;
      de naam is die van zijn product ("de batch heet als het product").
    - `brouwlog_artikel` = 'geen': geen link; de naam blijft die van het
      product waaronder hij verkocht wordt.
    - anders automatisch: het product waaronder de batch is afgevuld (na een
      rebrand het nieuwe), daarvoor het product van de batch; als artikel de
      beste gok: de verpakking waarin het meeste van dat product is afgevuld,
      anders een fles, anders het eerste artikel in de webshop. Geen artikel in
      de webshop (een eigen etiket) = geen link."""
    artikelen = [a for a in ctx['artikelen'] if isinstance(a, dict)]
    producten = ctx['producten']

    def product_van(pid):
        if pid is None or isinstance(pid, bool):
            return None
        return next((p for p in producten if isinstance(p, dict) and p.get('id') == pid), None)

    # Vóór het afvullen: het product van de batch zelf.
    verkocht = _brouwlog_verkocht_als(b, eigen, producten) or product_van(b.get('product_id'))
    keuze = b.get('brouwlog_artikel')
    if keuze == 'geen':
        return verkocht, None, 'geen'
    if isinstance(keuze, (int, float)) and not isinstance(keuze, bool) \
            and math.isfinite(keuze) and float(keuze).is_integer():
        art = next((a for a in artikelen if a.get('id') == int(keuze)), None)
        if art is not None:
            return product_van(art.get('product_id')) or verkocht, art, 'gekozen'

    if verkocht is None:
        return None, None, 'auto'
    kandidaten = [a for a in artikelen if a.get('product_id') == verkocht.get('id') and _brouwlog_in_webshop(a)]
    if not kandidaten:
        return verkocht, None, 'auto'
    # De verpakking waarin het meeste van dit product is afgevuld (stuks).
    per_vp: dict = {}
    for a in eigen:
        if (a.get('product_id') or b.get('product_id')) == verkocht.get('id') and a.get('verpakking_id') not in (None, ''):
            sleutel = str(a.get('verpakking_id'))
            per_vp[sleutel] = per_vp.get(sleutel, 0.0) + max(0.0, _afv_aantal(a))
    vaakst = None
    for sleutel, stuks in per_vp.items():
        if stuks > 0 and (vaakst is None or stuks > per_vp[vaakst]):
            vaakst = sleutel
    gok = next((a for a in kandidaten if vaakst is not None and str(a.get('verpakking_id')) == vaakst), None) \
        or next((a for a in kandidaten if _brouwlog_verpakking_soort(a, ctx['verpakkingen']) == 'fles'), None) \
        or kandidaten[0]
    return verkocht, gok, 'auto'


def _brouwlog_verkocht_als(b: dict, afvullingen: list, producten: list) -> dict | None:
    """Het product waaronder de batch is afgevuld en dus verkocht wordt. Na een
    rebrand is dat een ander product dan waaronder hij gebrouwen is: de rebrand
    hangt de afvullingen om (`product_id`, met `rebrand_van_product_id` als
    spoor), de batch zelf houdt zijn product. Een afvulling zonder product
    hoort bij het product van de batch (productVanAfvulling in
    ProductenPage). Meer producten: dat met de meeste liters, dan de meeste
    stuks, dan het eerst afgevulde. None = nog niet afgevuld of geen product."""
    stand: dict = {}
    for a in afvullingen:
        aantal = _afv_aantal(a)
        if aantal <= 0:
            continue
        pid = a.get('product_id') or b.get('product_id')
        if pid is None or isinstance(pid, bool):
            continue
        liters, stuks = stand.get(pid, (0.0, 0.0))
        stand[pid] = (liters + aantal * max(0.0, _afv_inhoud(a)), stuks + aantal)
    beste = None
    for pid, gewicht in stand.items():  # volgorde van de afvullingen
        if beste is None or gewicht > stand[beste]:
            beste = pid
    if beste is None:
        return None
    return next((p for p in producten if isinstance(p, dict) and p.get('id') == beste), None)


def _brouwlog_batch(b: dict, ctx: dict) -> tuple[dict | None, str | None]:
    """Eén aangevinkte batch zoals hij op de site komt, of (None, reden):
    `nummer` (geen bruikbaar batchnummer), `gepland` (nog niet gebrouwen),
    `status` (een fase die de site niet kent) of `bier` (geen naam). Spiegel:
    `brouwlogBatch` in utils/brouwlog.ts."""
    nummer = _brouwlog_nummer(b.get('batch_nummer'))
    if nummer is None:
        return None, 'nummer'
    fase = str(b.get('status') or '')
    fase = _BROUWLOG_OUDE_STATUS.get(fase, fase)
    if fase == 'Gepland':
        return None, 'gepland'
    status = _BROUWLOG_STATUS.get(fase)
    if status is None:
        return None, 'status'
    bid = b.get('id')
    eigen = [a for a in ctx['afvullingen'] if isinstance(a, dict) and a.get('batch_id') == bid]
    # De batch heet als het product waaraan hij gekoppeld is (na een rebrand:
    # gebrouwen als Rollbok, verkocht als Bokchain); nergens aan gekoppeld =
    # de naam van de batch zelf, zonder link.
    product, artikel, bron = _brouwlog_koppeling(b, eigen, ctx)
    naam = product.get('naam') if product and product.get('naam') else \
        _brouwlog_biernaam(b, ctx['producten'], ctx['recepten'])
    bier = _brouwlog_bier(naam, nummer)
    if not bier:
        return None, 'bier'

    jaar = ctx['jaar']
    uit: dict = {'nummer': nummer, 'bier': bier, 'status': status}
    brouwdatum = _brouwlog_datum(b.get('datum'), jaar)
    if brouwdatum:
        uit['brouwdatum'] = brouwdatum
    dagen = [d for d in (_brouwlog_datum(a.get('datum'), jaar) for a in eigen) if d]
    dagen += [d for d in (_brouwlog_datum(_brouwlog_lokale_dag(s.get('start')), jaar)
                          for s in ctx['sessies'] if isinstance(s, dict)
                          and s.get('batch_id') == bid and s.get('status') != 'afgebroken') if d]
    if dagen:
        uit['afvuldatum'] = min(dagen)
    # `liter_vergist` staat bij het plannen al op de batchgrootte van het
    # recept; een meting is het pas na de brouwdag of met een gemeten
    # gistvolume.
    gemeten = status != 'gebrouwen' or _brouwlog_getal(b.get('gist_volume_l'), (0.1, 10000.0), 1) is not None
    liters = _brouwlog_getal(b.get('liter_vergist'), _BROUWLOG_GRENZEN['liters'], 1) if gemeten else None
    if liters is not None:
        uit['liters'] = liters
    flessen = _brouwlog_flessen(eigen, ctx['verpakkingen'])
    if flessen is not None:
        uit['flessen'] = flessen
    # Alleen gemeten of vastgezette waarden; nooit verwacht_abv/_og/_fg, en ook
    # geen ABV die uit het recept komt (`abv_bron: 'recept'`, ook vastgezet).
    if b.get('abv_bron') != 'recept':
        abv = _brouwlog_getal(b.get('ABV'), _BROUWLOG_GRENZEN['abv'], 2)
        if abv is not None and abv > 0:
            uit['abv'] = abv
    for veld, sleutel in (('OG', 'og'), ('FG', 'fg')):
        sg = _brouwlog_getal(b.get(veld), _BROUWLOG_GRENZEN['sg'], 3)
        if sg is not None:
            uit[sleutel] = sg
    tank = _brouwlog_tank(b, status, ctx['tanks'])
    if tank:
        uit['tank'] = tank
    notitie = _brouwlog_notitie(b.get('brouwlog_notitie'))
    if notitie:
        uit['notitie'] = notitie
    # De link: het WooCommerce-product en/of de SKU van het gekoppelde
    # artikel. Geen artikel (of bewust geen link) = `link: false`: de site
    # zoekt dan ook niet op naam.
    if artikel is not None and bron != 'geen':
        wc = artikel.get('wc') if isinstance(artikel.get('wc'), dict) else {}
        wc_id = _brouwlog_wc_id(artikel) if wc.get('status') in (None, '', 'publish') else None
        if wc_id is not None:
            uit['product_id'] = wc_id
        sku = _brouwlog_sku(artikel)
        if sku:
            uit['sku'] = sku
    if 'product_id' not in uit and 'sku' not in uit:
        uit['link'] = False
    return uit, None


def _brouwlog_ctx(data: dict, now: float) -> dict:
    """Wat _brouwlog_batch uit de administratie leest, één keer opgezocht."""
    def lijst(key: str) -> list:
        v = data.get(key)
        return v if isinstance(v, list) else []

    return {
        'producten': lijst('producten'), 'recepten': lijst('recepten'),
        'artikelen': lijst('product_artikelen'), 'afvullingen': lijst('afvullingen'),
        'sessies': lijst('afvul_sessies'),
        'verpakkingen': {str(v.get('id')): v for v in lijst('verpakkingen') if isinstance(v, dict)},
        'tanks': {str(t.get('id')): t for t in lijst('tanks') if isinstance(t, dict)},
        'jaar': datetime.datetime.fromtimestamp(now, datetime.timezone.utc).year,
    }


def _brouwlog_samenstellen(data: dict, bron: str, now: float) -> tuple[dict, list]:
    """(bericht, overgeslagen). Alleen batches met `brouwlog_publiek: true`;
    de 50 hoogste nummers, binnen 64 kB. `overgeslagen` noemt per aangevinkte
    batch die niet meegaat waarom: de redenen van _brouwlog_batch, `dubbel`
    (hetzelfde nummer als een andere batch), `te_veel` (buiten de 50) of
    `te_groot` (paste niet in 64 kB)."""
    ctx = _brouwlog_ctx(data, now)
    kandidaten: list = []
    overgeslagen: list = []

    def sla_over(b: dict, reden: str) -> None:
        overgeslagen.append({'batch_id': b.get('id'),
                             'nummer': _brouwlog_tekst(b.get('batch_nummer'), 20),
                             'reden': reden})

    batches_data = data.get('batches') if isinstance(data.get('batches'), list) else []
    for b in batches_data:
        if not isinstance(b, dict) or b.get('brouwlog_publiek') is not True:
            continue
        regel, reden = _brouwlog_batch(b, ctx)
        if regel is None:
            sla_over(b, reden or 'onbekend')
        else:
            kandidaten.append((regel, b))
    # Hoogste nummer eerst (de plugin houdt er 50, de hoogste); bij hetzelfde
    # nummer telt de eerste — de plugin bewaart per nummer één batch.
    kandidaten.sort(key=lambda kb: -kb[0]['nummer'])
    gezien: set = set()
    batches: list = []
    for regel, b in kandidaten:
        if regel['nummer'] in gezien:
            sla_over(b, 'dubbel')
        elif len(batches) >= BROUWLOG_MAX_BATCHES:
            sla_over(b, 'te_veel')
        else:
            gezien.add(regel['nummer'])
            batches.append((regel, b))
    bericht = {'bron': _brouwlog_tekst(bron, _BROUWLOG_GRENZEN['bron']), 'alles': True,
               'batches': [r for r, _ in batches]}
    # Vangnet voor de 64 kB van de plugin: de laagste nummers vallen af.
    while len(_website_json(bericht)) > BROUWLOG_MAX_BYTES and batches:
        _r, b = batches.pop()
        sla_over(b, 'te_groot')
        bericht['batches'] = [r for r, _ in batches]
    return bericht, overgeslagen


def _brouwlog_bericht(data: dict, bron: str | None = None, now: float | None = None) -> dict:
    """Het brouwlogbericht — pure functie, data in, dict uit: altijd
    `{"bron", "alles": true, "batches": [...]}`. `data` bevat de gelezen keys
    (batches, producten, recepten, product_artikelen, afvullingen,
    afvul_sessies, verpakkingen, tanks). Het voorbeeld in de app gebruikt
    dezelfde functie, dus wat je ziet is wat er verstuurd wordt."""
    now = time.time() if now is None else now
    if bron is None:
        bron = f'BrewAdmin {_app_versie()}'.strip()
    return _brouwlog_samenstellen(data, bron, now)[0]


def _brouwlog_leeg(bron: str | None = None) -> dict:
    """Het bericht dat de brouwlog op de site leegmaakt."""
    if bron is None:
        bron = f'BrewAdmin {_app_versie()}'.strip()
    return {'bron': _brouwlog_tekst(bron, _BROUWLOG_GRENZEN['bron']), 'alles': True, 'batches': []}


def _brouwlog_hash(bericht: dict) -> str:
    """Vingerafdruk van het bericht zonder `bron`: een nieuwe versie van de app
    is geen reden om opnieuw te sturen."""
    zonder = {k: v for k, v in bericht.items() if k != 'bron'}
    return hashlib.sha256(json.dumps(zonder, sort_keys=True, ensure_ascii=False,
                                     separators=(',', ':')).encode('utf-8')).hexdigest()


def _brouwlog_moet_versturen(bericht: dict, status: dict, now: float) -> bool:
    """Anders dan het laatst gelukte bericht, of dat is een dag oud."""
    if not isinstance(status, dict) or status.get('hash') != _brouwlog_hash(bericht):
        return True
    gelukt = _iso_naar_epoch(status.get('laatst_gelukt'))
    return gelukt is None or now - gelukt >= BROUWLOG_HERHAAL_S


def _brouwlog_gegevens() -> dict:
    """Leest alle keys die het bericht nodig heeft (onder het datalock)."""
    keys = ('batches', 'producten', 'recepten', 'product_artikelen', 'afvullingen',
            'afvul_sessies', 'verpakkingen', 'tanks')
    with _data_lock:
        return {k: _read_json(k, []) for k in keys}


def _brouwlog_bericht_nu() -> dict:
    return _brouwlog_bericht(_brouwlog_gegevens())


def _brouwlog_antwoord(ruw: bytes) -> dict:
    """Het deel van het plugin-antwoord dat de app toont, begrensd: het komt
    van buiten."""
    try:
        d = json.loads(ruw or b'{}')
    except (ValueError, TypeError):
        return {}
    if not isinstance(d, dict):
        return {}

    def geheel(v) -> int | None:
        if isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v):
            return None
        return int(v)

    def rij(v) -> list:
        return (v if isinstance(v, list) else [])[:BROUWLOG_MAX_BATCHES]

    pagina = d.get('pagina').strip() if isinstance(d.get('pagina'), str) else ''
    if len(pagina) > 300 or not re.fullmatch(r'https?://[^\s<>"\']+', pagina):
        pagina = None
    overgeslagen = [{'index': geheel(o.get('index')),
                     'nummer': _brouwlog_tekst(o.get('nummer'), 20),
                     'reden': _brouwlog_tekst(o.get('reden'), 20)}
                    for o in rij(d.get('overgeslagen')) if isinstance(o, dict)]
    batches = [{'nummer': geheel(x.get('nummer')),
                'bier': _brouwlog_tekst(x.get('bier'), _BROUWLOG_GRENZEN['bier']),
                'status': _brouwlog_tekst(x.get('status'), 20)}
               for x in rij(d.get('batches')) if isinstance(x, dict) and geheel(x.get('nummer')) is not None]
    return {
        'versie': _brouwlog_tekst(d.get('versie') or '', 20),
        'ontvangen': _brouwlog_tekst(d.get('ontvangen') or '', 40) or None,
        'aantal': geheel(d.get('aantal')),
        'max': geheel(d.get('max')),
        'pagina': pagina,
        'overgeslagen': overgeslagen,
        'weggevallen': [n for n in (geheel(x) for x in rij(d.get('weggevallen'))) if n is not None],
        'batches': batches,
    }


def _brouwlog_status_bij(velden: dict) -> dict:
    """Werk `website_brouwlog_status` bij (alleen de server schrijft hier)."""
    with _data_lock:
        st = _read_json('website_brouwlog_status', {}) or {}
        if not isinstance(st, dict):
            st = {}
        st.update(velden)
        _write_json('website_brouwlog_status', st)
    return st


def _brouwlog_verstuur(creds: dict, bericht: dict, handmatig: bool = False) -> dict:
    """POST het bericht — zonder herkansing: de volgende ronde komt vanzelf.
    Legt de uitkomst vast in `website_brouwlog_status`, met de hash van een
    gelukt bericht. Twee berichten binnen 10 seconden weigert de plugin; dat
    houden we hier al tegen."""
    global _brouwlog_laatste_verzending
    with _brouwlog_lock:
        nu = time.time()
        if nu - _brouwlog_laatste_verzending < BROUWLOG_MIN_TUSSENPOOS_S:
            return {'ok': False, 'fout': {'code': 'te_snel', 'http': None}}
        _brouwlog_laatste_verzending = nu
        status, ruw = _wc_request(creds, 'POST', BROUWLOG_SUBPATH, _website_json(bericht),
                                  herkansing=False, api_pad=WEBSITE_API_PATH)
    iso = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    aantal = len(bericht.get('batches') or [])
    velden: dict = {'laatste_poging': iso, 'handmatig': handmatig, 'leeg': aantal == 0,
                    'verstuurd': aantal}
    if 200 <= status < 300:
        antwoord = _brouwlog_antwoord(ruw)
        op_site = antwoord.get('aantal') if antwoord.get('aantal') is not None else aantal
        velden.update({'gelukt': True, 'laatst_gelukt': iso, 'fout': None, 'antwoord': antwoord,
                       'op_site': op_site > 0, 'hash': _brouwlog_hash(bericht)})
        _log('website', f'brouwlog verstuurd: {aantal} batches, {op_site} op de site')
        uitkomst = {'ok': True, 'antwoord': antwoord}
    else:
        fout = _website_fout(status, ruw)
        velden.update({'gelukt': False, 'fout': fout})
        # Een leeg bericht dat de site definitief weigert (sleutel, rechten,
        # plugin weg): niet blijven herhalen, er is niets meer weg te halen.
        if aantal == 0 and fout['code'] in ('sleutel', 'rechten', 'plugin'):
            velden['op_site'] = False
        _log('website', f"brouwlog versturen mislukt: {fout['code']}"
             f"{' (' + fout['oorzaak'] + ')' if fout.get('oorzaak') else ''} — HTTP {status}",
             level=logging.WARNING)
        uitkomst = {'ok': False, 'fout': fout}
    _brouwlog_status_bij(velden)
    return uitkomst


def _brouwlog_tick(now: float | None = None, force: bool = False) -> dict | None:
    """Eén ronde (elke 15 minuten; `force` slaat die wachttijd over — voor
    tests). Aan en WooCommerce gekoppeld: het bericht opbouwen en alleen
    versturen als het anders is dan het laatst gelukte, of dat een dag oud is.
    Uitgezet terwijl er batches op de site staan: één keer de lege lijst,
    meteen. Verder stil: niets te doen is geen logregel."""
    global _brouwlog_laatste_ronde
    now = time.time() if now is None else now
    with _data_lock:
        inst = _brouwlog_instellingen(_read_json('website_brouwlog', {}))
        wc_raw = _read_json('woocommerce_creds', {}) or {}
        status = _read_json('website_brouwlog_status', {}) or {}
    if not isinstance(status, dict):
        status = {}
    creds = _load_wc_creds()
    if not creds:
        return None
    wacht = not force and now - _brouwlog_laatste_ronde < BROUWLOG_RONDE_S
    if not inst['enabled']:
        if not status.get('op_site'):
            return None
        # De eerste poging meteen; een mislukte pas na een ronde opnieuw.
        if status.get('leeg') and status.get('gelukt') is False and wacht:
            return None
        _brouwlog_laatste_ronde = now
        return _brouwlog_verstuur(creds, _brouwlog_leeg())
    if not (isinstance(wc_raw, dict) and wc_raw.get('enabled')) or wacht:
        return None
    _brouwlog_laatste_ronde = now
    bericht = _brouwlog_bericht_nu()
    if not _brouwlog_moet_versturen(bericht, status, now):
        return None
    return _brouwlog_verstuur(creds, bericht)


# ── Facturen per e-mail (IMAP) ──────────────────────────────────────────────
# De brouwer stuurt een inkoopfactuur door naar een eigen postvak. BrewAdmin is
# niet publiek bereikbaar en kan dus geen mail *ontvangen*; de server haalt de
# PDF-bijlagen daarom zelf uit dat postvak (IMAP) en zet ze als `nieuw` in
# `inkoop_inbox`. Daar wachten ze op Facturen → Inkoop tot iemand ze verwerkt:
# openen, scannen, boeken. Hier wordt niets geboekt.
#
# Alleen lezen. Het postvak gaat met EXAMINE (readonly) open: berichten worden
# niet als gelezen gemarkeerd, verplaatst of verwijderd. Wat al opgehaald is
# onthoudt de server per map als UID-waterlijn (`inkoop_inbox_status`), en een
# PDF met dezelfde SHA-256 als een bestaand item komt er nooit nog eens bij —
# ook niet als die waterlijn verloren gaat.
#
# Wat uit een postvak komt is onbetrouwbare invoer: alleen bijlagen die echt
# met %PDF- beginnen, begrensd in grootte en aantal, en de bestandsnaam uit de
# mail is alleen weergavetekst — op schijf heet het bestand naar zijn inhoud.

INBOX_INTERVAL_DEFAULT_MIN = 15
INBOX_INTERVAL_MIN         = 5
INBOX_INTERVAL_MAX         = 1440
# Per ronde en bij de allereerste ronde (dan: de nieuwste 50 van de map) — een
# volle map die hier voor het eerst aan wordt gekoppeld haalt niet in één keer
# duizenden berichten op.
INBOX_MAX_BERICHTEN        = 50
INBOX_MAX_MAIL_BYTES       = 25 * 1024 * 1024
INBOX_MAX_PDF_BYTES        = 10 * 1024 * 1024
INBOX_MAX_PDF_PER_MAIL     = 10
INBOX_MAX_OVERGESLAGEN     = 20
# Zoveel onverwerkte facturen (status `nieuw`) laat de ophaler oplopen. Daarboven
# blijft de mail in het postvak wachten (fout `vol`) tot er iets verwerkt is:
# één die het adres kent kan anders schijf en lijst blijven volgooien.
INBOX_MAX_OPEN             = 200
INBOX_MAX_AFZENDERS        = 50
# Handmatig ophalen niet vaker dan dit (de knop kan dubbel geklikt worden).
INBOX_MIN_TUSSENPOOS_S     = 10.0
INBOX_TIMEOUT_S            = 20.0
# Een ronde die te lang duurt stopt en gaat de volgende keer verder (de
# waterlijn staat op het laatst verwerkte bericht).
INBOX_BUDGET_ACHTERGROND_S = 240.0
INBOX_BUDGET_HANDMATIG_S   = 45.0
INBOX_SECURITY_DEFAULT     = 'ssl'
# Een mapnaam: alles behalve stuurtekens, aanhalingsteken en backslash (`[Gmail]/Alle
# berichten`, `Facturen ë`); niet-ASCII gaat als modified UTF-7 naar de server
# (`_inbox_imap_utf7`). Spiegel: IMAP_MAP_RE in utils/inkoopInbox.ts.
INBOX_MAP_RE      = re.compile(r'^[^\x00-\x1f\x7f-\x9f"\\]{1,100}$')
INBOX_HOST_RE     = re.compile(r'^[A-Za-z0-9.\-:\[\]]{1,253}$')
INBOX_AFZENDER_RE = re.compile(r'^[^@\s,;<>"]*@[^@\s,;<>"]+\.[^@\s,;<>"]+$')

_inbox_lock = threading.Lock()
_inbox_laatste_poging = 0.0
_inbox_laatste_check = 0.0
_inbox_laatste_fout: str | None = None


def _inbox_afzenders(waarde) -> list[str]:
    """Het afzenderfilter genormaliseerd: hoofdletterloos, ontdubbeld, onbruik-
    bare regels weg. Een regel is een adres (`jan@brouwerij.nl`) of een domein
    (`@brouwerij.nl`; zonder @ ervoor wordt hij er een). Een lege lijst laat
    elke afzender toe. Spiegel: `parseAfzenders` in utils/inkoopInbox.ts."""
    if isinstance(waarde, str):
        waarde = re.split(r'[,;\s]+', waarde)
    uit: list[str] = []
    for x in (waarde if isinstance(waarde, list) else []):
        s = str(x).strip().lower()
        if not s:
            continue
        if '@' not in s:
            s = '@' + s
        if not INBOX_AFZENDER_RE.match(s) or s in uit:
            continue
        uit.append(s)
    return uit[:INBOX_MAX_AFZENDERS]


def _inbox_instellingen(c) -> dict | None:
    """De gezuiverde instellingen uit `imap_creds`, of None wanneer server,
    poort of gebruiker ontbreekt of onbruikbaar is. De mapnaam blijft zoals hij
    is: is hij ongeldig, dan meldt `_inbox_ophalen` dat als fout `map` — nooit
    stil een andere map lezen."""
    if not isinstance(c, dict):
        return None
    host = str(c.get('host', '')).strip()
    try:
        port = int(c.get('port', 0))
    except (TypeError, ValueError):
        return None
    username = str(c.get('username', '')).strip()
    if not INBOX_HOST_RE.match(host) or not 1 <= port <= 65535 or not username:
        return None
    security = str(c.get('security', INBOX_SECURITY_DEFAULT)).strip().lower()
    if security not in MAIL_SECURITY_VALUES:
        security = INBOX_SECURITY_DEFAULT
    try:
        interval = int(c.get('interval', INBOX_INTERVAL_DEFAULT_MIN))
    except (TypeError, ValueError):
        interval = INBOX_INTERVAL_DEFAULT_MIN
    return {
        'host':         host,
        'port':         port,
        'security':     security,
        'username':     username,
        'password':     str(c.get('password', '')),
        'mailbox':      str(c.get('mailbox') or 'INBOX').strip(),
        'interval_min': max(INBOX_INTERVAL_MIN, min(INBOX_INTERVAL_MAX, interval)),
        'afzenders':    _inbox_afzenders(c.get('afzenders')),
        'enabled':      bool(c.get('enabled')),
    }


class InboxFout(Exception):
    """Een fout bij het postvak, als korte code voor de app — nooit vrije tekst
    of details van de server: verbinding, certificaat, tls, login, map, protocol,
    opslag, vol, onbekend; voor het handmatig ophalen ook bezig, te_snel en uit."""

    def __init__(self, code: str, oorzaak: str | None = None):
        super().__init__(code)
        self.code = code
        self.oorzaak = oorzaak

    def als_dict(self) -> dict:
        return {'code': self.code, **({'oorzaak': self.oorzaak} if self.oorzaak else {})}


def _inbox_uit_uitzondering(exc: BaseException, fase: str) -> InboxFout:
    """Vertaal een uitzondering van socket/ssl/imaplib naar een InboxFout. De
    fase bepaalt wat een IMAP-foutantwoord betekent: bij het inloggen is het
    `login`, bij het openen van de map `map`, bij STARTTLS `tls`."""
    if isinstance(exc, InboxFout):
        return exc
    if isinstance(exc, ssl.SSLCertVerificationError):
        return InboxFout('certificaat')
    if isinstance(exc, ssl.SSLError):
        return InboxFout('tls')
    if isinstance(exc, (socket.timeout, TimeoutError)):
        return InboxFout('verbinding', 'timeout')
    if isinstance(exc, socket.gaierror):
        return InboxFout('verbinding', 'dns')
    if isinstance(exc, ConnectionRefusedError):
        return InboxFout('verbinding', 'geweigerd')
    if isinstance(exc, (ConnectionError, OSError)):
        return InboxFout('verbinding')
    if isinstance(exc, imaplib.IMAP4.abort):
        # Een verbinding die al liep en wegvalt is een verbindingsfout; een
        # server die bij het aanknopen niet als IMAP antwoordt (SMTP-poort,
        # HTTP, een TLS-poort zonder TLS) zit op de verkeerde poort.
        return InboxFout('protocol' if fase == 'verbinden' else 'verbinding')
    if isinstance(exc, imaplib.IMAP4.error):
        return InboxFout({'login': 'login', 'map': 'map', 'tls': 'tls'}.get(fase, 'protocol'))
    if isinstance(exc, UnicodeError):
        return InboxFout('login')
    return InboxFout('onbekend')


def _inbox_sluit(client) -> None:
    """Verbinding netjes sluiten; een al gebroken verbinding is geen fout."""
    if client is None:
        return
    try:
        client.logout()
    except Exception:
        try:
            client.shutdown()
        except Exception:
            pass


def _inbox_login(client, gebruiker: str, wachtwoord: str) -> None:
    # imaplib quote het wachtwoord in het LOGIN-commando maar de gebruikersnaam niet: een
    # spatie of aanhalingsteken erin (`DOMEIN\jan`, `jan "x"`) zou het commando verminken en
    # een regeleinde of ander stuurteken zou er een tweede commando in de sessie zetten.
    # Stuurtekens kunnen nergens in een IMAP-string, de rest quoten we zelf.
    if any(ord(c) < 32 or ord(c) == 127 for c in gebruiker + wachtwoord):
        raise imaplib.IMAP4.error('stuurteken in gebruikersnaam of wachtwoord')
    try:
        client.login(_inbox_quote(gebruiker), wachtwoord)
    except UnicodeEncodeError:
        # LOGIN kent alleen ASCII; AUTHENTICATE PLAIN (RFC 4616) gaat in UTF-8.
        client.authenticate(
            'PLAIN', lambda _antwoord: f'\0{gebruiker}\0{wachtwoord}'.encode('utf-8'))


def _inbox_verbind(creds: dict, timeout: float = INBOX_TIMEOUT_S):
    """Verbinden en inloggen; geeft de IMAP-client terug. Elke fout komt als
    InboxFout naar buiten en laat geen open verbinding achter."""
    ctx = ssl.create_default_context()
    client = None
    try:
        if creds['security'] == 'ssl':
            client = imaplib.IMAP4_SSL(creds['host'], creds['port'],
                                       ssl_context=ctx, timeout=timeout)
        else:
            client = imaplib.IMAP4(creds['host'], creds['port'], timeout=timeout)
    except Exception as e:
        raise _inbox_uit_uitzondering(e, 'verbinden') from None
    if creds['security'] == 'starttls':
        try:
            client.starttls(ssl_context=ctx)
        except Exception as e:
            _inbox_sluit(client)
            raise _inbox_uit_uitzondering(e, 'tls') from None
    try:
        _inbox_login(client, creds['username'], creds['password'])
    except Exception as e:
        _inbox_sluit(client)
        raise _inbox_uit_uitzondering(e, 'login') from None
    return client


def _inbox_quote(naam: str) -> str:
    return '"' + naam.replace('\\', '\\\\').replace('"', '\\"') + '"'


def _inbox_imap_utf7(naam: str) -> str:
    """Mapnaam zoals IMAP hem verwacht (modified UTF-7, RFC 3501 §5.1.3): elk stuk
    niet-ASCII wordt `&<base64 van UTF-16>-`, een `&` wordt `&-`. Een naam in gewoon
    ASCII gaat ongewijzigd door — zo kan een al gecodeerde naam (`&AOs-`) ook getypt
    worden. imaplib zelf stuurt alleen ASCII."""
    if naam.isascii():
        return naam
    uit: list[str] = []
    stuk: list[str] = []

    def leeg() -> None:
        if stuk:
            b64 = base64.b64encode(''.join(stuk).encode('utf-16-be')).decode('ascii')
            uit.append('&' + b64.rstrip('=').replace('/', ',') + '-')
            stuk.clear()

    for c in naam:
        if 0x20 <= ord(c) <= 0x7e:
            leeg()
            uit.append('&-' if c == '&' else c)
        else:
            stuk.append(c)
    leeg()
    return ''.join(uit)


def _inbox_open_map(client, mailbox: str) -> tuple[int, int | None]:
    """Open de map alleen-lezen (EXAMINE). Geeft (aantal berichten,
    UIDVALIDITY) terug; UIDVALIDITY is None als de server hem niet meldt."""
    try:
        typ, data = client.select(_inbox_quote(_inbox_imap_utf7(mailbox)), readonly=True)
    except imaplib.IMAP4.abort as e:
        raise _inbox_uit_uitzondering(e, 'map') from None
    except imaplib.IMAP4.error:
        raise InboxFout('map') from None
    if typ != 'OK':
        raise InboxFout('map')
    try:
        aantal = int(data[0])
    except (TypeError, ValueError, IndexError):
        aantal = 0
    uidvalidity = None
    try:
        _code, uv = client.response('UIDVALIDITY')
        if uv and uv[0]:
            uidvalidity = int(uv[0])
    except (TypeError, ValueError, IndexError, imaplib.IMAP4.error):
        pass
    return aantal, uidvalidity


def _inbox_zoek_uids(client, waterlijn: int | None) -> list[int]:
    """UID's om te bekijken, oudste eerst. Met een waterlijn alleen wat er
    daarna bij kwam (hooguit INBOX_MAX_BERICHTEN; de rest volgt de volgende
    ronde). Zonder waterlijn — de eerste ronde in deze map — de nieuwste
    INBOX_MAX_BERICHTEN."""
    if waterlijn is None:
        typ, data = client.uid('SEARCH', 'ALL')
    else:
        # `n:*` geeft altijd minstens het laatste bericht, ook als dat ouder is
        # dan n — vandaar het filter hieronder.
        typ, data = client.uid('SEARCH', 'UID', f'{waterlijn + 1}:*')
    if typ != 'OK' or not data or not data[0]:
        return []
    uids = sorted({int(x) for x in data[0].split() if x.isdigit()})
    if waterlijn is None:
        return uids[-INBOX_MAX_BERICHTEN:]
    return [u for u in uids if u > waterlijn][:INBOX_MAX_BERICHTEN]


def _inbox_fetch(client, uid: int, wat: str) -> bytes | None:
    """Eén FETCH; de inhoud van de (eerste) literal, of anders de antwoordregel.
    None als het bericht er niet (meer) is."""
    typ, data = client.uid('FETCH', str(uid), wat)
    if typ != 'OK' or not data:
        return None
    for deel in data:
        if isinstance(deel, tuple) and len(deel) >= 2 and isinstance(deel[1], (bytes, bytearray)):
            return bytes(deel[1])
    for deel in data:
        if isinstance(deel, (bytes, bytearray)):
            return bytes(deel)
    return None


def _inbox_grootte(client, uid: int) -> int | None:
    antwoord = _inbox_fetch(client, uid, '(RFC822.SIZE)')
    m = re.search(rb'RFC822\.SIZE\s+(\d+)', antwoord or b'')
    return int(m.group(1)) if m else None


def _inbox_schoon(tekst, max_len: int) -> str:
    """Weergavetekst uit een mailkop of bestandsnaam: geen stuurtekens,
    witruimte samengevouwen, begrensd."""
    s = ''.join(c if c.isprintable() else ' ' for c in str(tekst or ''))
    return re.sub(r'\s+', ' ', s).strip()[:max_len]


def _inbox_bestandsnaam(naam) -> str:
    """Bestandsnaam uit een mailbijlage, alleen als weergavetekst: zonder pad
    en stuurtekens, begrensd. Op schijf komt hij nooit voor."""
    return _inbox_schoon(str(naam or '').replace('\\', '/').rsplit('/', 1)[-1], 120)


def _inbox_kop(msg) -> dict:
    """Wie, wat en wanneer uit de kop van een bericht — alleen weergavetekst."""
    def veld(naam: str) -> str:
        try:
            return str(msg.get(naam, '') or '')
        except Exception:
            return ''
    naam, adres = email.utils.parseaddr(veld('From'))
    adres = adres.strip().lower()
    if not MAIL_EMAIL_RE.match(adres):
        adres = ''
    datum = ''
    try:
        datum = email.utils.parsedate_to_datetime(veld('Date')).date().isoformat()
    except (TypeError, ValueError, IndexError, OverflowError):
        pass
    return {
        'van':        adres,
        'van_naam':   _inbox_schoon(naam, 80),
        'onderwerp':  _inbox_schoon(veld('Subject'), 200),
        'mail_datum': datum,
        'message_id': _inbox_schoon(veld('Message-ID'), 200),
    }


def _inbox_kop_ophalen(client, uid: int) -> dict:
    """Alleen de kop van een bericht (voor een bericht dat te groot is om
    binnen te halen)."""
    ruw = _inbox_fetch(client, uid, '(BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)])')
    if not ruw:
        return {}
    try:
        return _inbox_kop(email.message_from_bytes(ruw, policy=email.policy.default))
    except Exception:
        return {}


def _inbox_afzender_ok(adres: str, afzenders: list) -> bool:
    """Staat dit afzenderadres in het filter? Een leeg filter laat iedereen toe."""
    if not afzenders:
        return True
    if not adres:
        return False
    adres = adres.lower()
    domein = adres.rpartition('@')[2]
    return any(a == adres or (a.startswith('@') and a[1:] == domein) for a in afzenders)


def _inbox_is_pdf(data: bytes) -> bool:
    """Een PDF begint met %PDF- (de specificatie staat wat rommel ervoor toe:
    binnen de eerste 1024 bytes)."""
    return data[:1024].find(b'%PDF-') != -1


def _inbox_lees_bericht(raw: bytes, afzenders: list, bekend: set) -> dict:
    """Zoek de PDF-bijlagen in een ruw RFC 822-bericht. Zuivere functie: geen
    netwerk, geen schijf, geen database.

    Geeft {kop, nieuw, overgeslagen}: `nieuw` = PDF's om te bewaren
    ({naam, sha256, grootte, bytes}), `overgeslagen` = wat niet meeging, elk met
    een reden (geen_pdf, afzender, te_groot, te_veel, onleesbaar, dubbel).
    Een doorgestuurd bericht dat als bijlage (message/rfc822) meekwam wordt
    mee doorzocht. Of iets een PDF is bepaalt de inhoud, niet het opgegeven
    type of de bestandsnaam."""
    res: dict = {'kop': {}, 'nieuw': [], 'overgeslagen': []}
    try:
        msg = email.message_from_bytes(raw, policy=email.policy.default)
        res['kop'] = _inbox_kop(msg)
    except Exception:
        res['overgeslagen'].append({'reden': 'onleesbaar'})
        return res
    if not _inbox_afzender_ok(res['kop'].get('van', ''), afzenders):
        res['overgeslagen'].append({'reden': 'afzender'})
        return res
    gezien = set(bekend)
    kapot = False
    try:
        for deel in msg.walk():
            try:
                if deel.is_multipart():
                    continue
                naam = _inbox_bestandsnaam(deel.get_filename())
                # Tekstdelen zijn de berichttekst, geen bijlage — behalve een
                # deel dat zichzelf een .pdf noemt.
                if deel.get_content_maintype() == 'text' and not naam.lower().endswith('.pdf'):
                    continue
                data = deel.get_payload(decode=True)
                if not data or not _inbox_is_pdf(data):
                    continue
                naam = naam or 'factuur.pdf'
                if len(data) > INBOX_MAX_PDF_BYTES:
                    res['overgeslagen'].append({'reden': 'te_groot', 'naam': naam})
                    continue
                sha = hashlib.sha256(data).hexdigest()
                if sha in gezien:
                    res['overgeslagen'].append({'reden': 'dubbel', 'naam': naam})
                    continue
                if len(res['nieuw']) >= INBOX_MAX_PDF_PER_MAIL:
                    res['overgeslagen'].append({'reden': 'te_veel', 'naam': naam})
                    continue
                gezien.add(sha)
                res['nieuw'].append({'naam': naam, 'sha256': sha, 'grootte': len(data), 'bytes': data})
            except Exception:
                # Eén kapot deel houdt de rest van het bericht niet tegen.
                kapot = True
    except Exception:
        # De boom zelf is onleesbaar (bv. absurd diep genest): wat er al uit
        # is blijft, de rest melden we.
        kapot = True
    if kapot:
        res['overgeslagen'].append({'reden': 'onleesbaar'})
    if not res['nieuw'] and not res['overgeslagen']:
        res['overgeslagen'].append({'reden': 'geen_pdf'})
    return res


def _inbox_bewaar_pdf(sha256: str, data: bytes) -> str:
    """Schrijf de PDF naar de bijlagenmap onder een naam die uit zijn inhoud
    volgt (nooit uit de mail) en geef die naam terug. Bestaat hij al met
    dezelfde grootte — dus dezelfde inhoud — dan blijft hij staan."""
    naam = f'inbox_{sha256[:20]}.pdf'
    doel = UPLOAD_DIR / naam
    try:
        if doel.is_file() and doel.stat().st_size == len(data):
            return naam
        _atomic_write_bytes(doel, data)
    except OSError:
        raise InboxFout('opslag') from None
    return naam


def _inbox_melding(records: list) -> str:
    n = len(records)
    eerste = records[0]
    onderwerp = eerste.get('onderwerp') or (eerste.get('bijlage') or {}).get('naam') or ''
    van = eerste.get('van_naam') or eerste.get('van') or ''
    tekst = f'{n} factuur ontvangen per e-mail' if n == 1 else f'{n} facturen ontvangen per e-mail'
    delen = [x for x in (onderwerp, van) if x]
    return f"{tekst}: {' — '.join(delen)}" if delen else tekst


def _inbox_ophalen(creds: dict, handmatig: bool = False, opnieuw: bool = False) -> dict:
    """Eén ophaalronde: verbinden, de berichten na de waterlijn bekijken, PDF's
    bewaren en de uitkomst vastleggen in `inkoop_inbox` (alleen als er iets
    nieuws is) en `inkoop_inbox_status`. `opnieuw` laat de waterlijn los en loopt
    de nieuwste INBOX_MAX_BERICHTEN van de map weer door (wat al in de lijst staat
    komt er niet dubbel bij: dat bepaalt de SHA-256). Aanroepen zonder _data_lock;
    de aanroeper houdt `_inbox_lock` vast."""
    nu = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')
    deadline = time.monotonic() + (INBOX_BUDGET_HANDMATIG_S if handmatig
                                   else INBOX_BUDGET_ACHTERGROND_S)
    with _data_lock:
        status = _read_json('inkoop_inbox_status', {})
        bestaand = _read_json('inkoop_inbox', [])
    if not isinstance(status, dict):
        status = {}
    if not isinstance(bestaand, list):
        bestaand = []
    bekend = {str(i['sha256']) for i in bestaand if isinstance(i, dict) and i.get('sha256')}
    open_aantal = sum(1 for i in bestaand if isinstance(i, dict) and i.get('status') == 'nieuw')

    # De waterlijn hoort bij één map én één UIDVALIDITY; wijkt een van beide af,
    # dan zeggen de oude UID's niets meer.
    uidvalidity, waterlijn = None, None
    if status.get('mailbox') == creds['mailbox']:
        uidvalidity = status.get('uidvalidity')
        try:
            waterlijn = int(status.get('laatste_uid'))
        except (TypeError, ValueError):
            waterlijn = None
    if opnieuw:
        waterlijn = None

    nieuw: list = []
    overgeslagen: list = []
    berichten = 0
    fout = None
    client = None
    try:
        if not INBOX_MAP_RE.match(creds['mailbox']):
            raise InboxFout('map')
        client = _inbox_verbind(creds)
        try:
            _aantal, nu_uidvalidity = _inbox_open_map(client, creds['mailbox'])
            # Een server die geen UIDVALIDITY meldt (beide None) houdt zijn waterlijn: de
            # vergelijking is er alleen om een vernieuwde map te herkennen — anders haalde
            # elke ronde de nieuwste 50 berichten opnieuw binnen.
            if str(uidvalidity) != str(nu_uidvalidity):
                waterlijn = None
            uidvalidity = nu_uidvalidity
            for uid in _inbox_zoek_uids(client, waterlijn):
                if time.monotonic() > deadline:
                    break
                if open_aantal + len(nieuw) >= INBOX_MAX_OPEN:
                    raise InboxFout('vol')  # de rest wacht in het postvak
                berichten += 1
                grootte = _inbox_grootte(client, uid)
                raw = None
                te_groot = grootte is not None and grootte > INBOX_MAX_MAIL_BYTES
                if not te_groot:
                    # Ook als de server geen (bruikbare) grootte meldt komt er nooit meer dan het
                    # plafond in het geheugen: een gedeeltelijke FETCH kapt af, en één byte
                    # boven het plafond betekent te groot.
                    raw = _inbox_fetch(client, uid, f'(BODY.PEEK[]<0.{INBOX_MAX_MAIL_BYTES + 1}>)')
                    te_groot = raw is not None and len(raw) > INBOX_MAX_MAIL_BYTES
                if te_groot:
                    raw = None
                    kop = _inbox_kop_ophalen(client, uid)
                    overgeslagen.append({'ts': nu, 'van': kop.get('van', ''),
                                         'onderwerp': kop.get('onderwerp', ''), 'reden': 'te_groot'})
                    waterlijn = uid
                    continue
                if raw is None:  # tussen zoeken en ophalen verwijderd
                    waterlijn = uid
                    continue
                res = _inbox_lees_bericht(raw, creds['afzenders'], bekend)
                kop = res['kop']
                for pdf in res['nieuw']:
                    bestand = _inbox_bewaar_pdf(pdf['sha256'], pdf['bytes'])
                    bekend.add(pdf['sha256'])
                    nieuw.append({'kop': kop, 'naam': pdf['naam'], 'bestand': bestand,
                                  'sha256': pdf['sha256'], 'grootte': pdf['grootte']})
                for o in res['overgeslagen']:
                    overgeslagen.append({'ts': nu, 'van': kop.get('van', ''),
                                         'onderwerp': kop.get('onderwerp', ''), 'reden': o['reden'],
                                         **({'naam': o['naam']} if o.get('naam') else {})})
                waterlijn = uid
        except InboxFout:
            raise
        except Exception as e:
            raise _inbox_uit_uitzondering(e, 'ophalen') from None
    except InboxFout as e:
        fout = e.als_dict()
    finally:
        _inbox_sluit(client)

    records: list = []
    with _data_lock:
        huidig = _read_json('inkoop_inbox', [])
        if not isinstance(huidig, list):
            huidig = []
        status = _read_json('inkoop_inbox_status', {})
        if not isinstance(status, dict):
            status = {}
        ids = {str(i.get('id')) for i in huidig if isinstance(i, dict)}
        gezien = {str(i['sha256']) for i in huidig if isinstance(i, dict) and i.get('sha256')}
        # Zelfde soort id als newId() in de app: milliseconden × 1000.
        volgend = int(time.time() * 1000) * 1000
        for n in nieuw:
            if n['sha256'] in gezien:
                continue
            while str(volgend) in ids:
                volgend += 1
            ids.add(str(volgend))
            gezien.add(n['sha256'])
            kop = n['kop']
            records.append({
                'id':         volgend,
                'ontvangen':  nu,
                'mail_datum': kop.get('mail_datum', ''),
                'van':        kop.get('van', ''),
                'van_naam':   kop.get('van_naam', ''),
                'onderwerp':  kop.get('onderwerp', ''),
                'message_id': kop.get('message_id', ''),
                'bijlage':    {'naam': n['naam'], 'bestand': n['bestand']},
                'grootte':    n['grootte'],
                'sha256':     n['sha256'],
                'status':     'nieuw',
            })
        oude = status.get('overgeslagen') if isinstance(status.get('overgeslagen'), list) else []
        dubbel = sum(1 for o in overgeslagen if o.get('reden') == 'dubbel')
        status.update({
            'laatste_check': nu,
            'handmatig':     handmatig,
            'fout':          fout,
            'mailbox':       creds['mailbox'],
            'uidvalidity':   uidvalidity,
            'laatste_uid':   waterlijn,
            'laatste_ronde': {'berichten': berichten, 'nieuw': len(records),
                              'dubbel': dubbel, 'overgeslagen': len(overgeslagen)},
            # Nieuwste eerst, en begrensd: dit is een diagnose, geen archief.
            'overgeslagen':  (overgeslagen[::-1] + oude)[:INBOX_MAX_OVERGESLAGEN],
        })
        if fout is None:
            status['laatst_gelukt'] = nu
        conn = _db()
        with conn:
            if records:
                _schrijf_key(conn, 'inkoop_inbox', huidig + records)
            _schrijf_key(conn, 'inkoop_inbox_status', status)
        notif = _read_json('notificatie_instellingen', {}) or {}

    for r in records:
        _audit_write('inbox_import', 'inkoop_inbox', van=r['van'], onderwerp=r['onderwerp'],
                     bestand=r['bijlage']['bestand'], sha256=r['sha256'], grootte=r['grootte'])
    if fout:
        _log('inbox', f"ophalen mislukt: {fout['code']}"
             f"{' (' + fout['oorzaak'] + ')' if fout.get('oorzaak') else ''}", level=logging.WARNING)
    elif records or overgeslagen:
        _log('inbox', f'{berichten} bericht(en) bekeken: {len(records)} factuur/facturen opgehaald, '
                      f'{len(overgeslagen)} overgeslagen')
    if records and isinstance(notif, dict) and notif.get('enabled') and notif.get('notify_service'):
        if not _ha_notify(notif['notify_service'], 'BrewAdmin — nieuwe inkoopfactuur',
                          _inbox_melding(records)):
            _log('inbox', f"notify {notif.get('notify_service')} mislukt", level=logging.ERROR)
    return {'ok': fout is None, 'fout': fout, 'berichten': berichten, 'nieuw': len(records),
            'dubbel': dubbel, 'overgeslagen': len(overgeslagen)}


def _inbox_waterlijn_vrijgeven(conn) -> None:
    """Laat de UID-waterlijn los: de eerstvolgende ronde loopt de nieuwste berichten
    van de map weer door. Voor als `inkoop_inbox` door iets anders dan de ophaler is
    teruggezet (een serverbackup): berichten achter de waterlijn kwamen anders nooit
    meer binnen. Aanroepen onder _data_lock, in de transactie van de schrijver. Een
    ronde die op dat moment loopt schrijft zijn eigen stand nog terug; dat is de
    (zeldzame) reden dat "opnieuw doorlopen" in de app ook een knop heeft."""
    status = _read_json('inkoop_inbox_status', {})
    if not isinstance(status, dict) or status.get('laatste_uid') is None:
        return
    status['laatste_uid'] = None
    _schrijf_key(conn, 'inkoop_inbox_status', status)


def _inbox_tick(now: float | None = None, force: bool = False, handmatig: bool = False,
                opnieuw: bool = False) -> dict | None:
    """Eén controleronde. Doet niets (None) als de koppeling uit staat of nog
    niet ingevuld is, of als het interval nog niet verstreken is (`force` slaat
    die wachttijd over — handmatig ophalen en tests). Twee rondes tegelijk kan
    niet: de tweede krijgt fout `bezig`. `opnieuw`: zie `_inbox_ophalen`."""
    global _inbox_laatste_poging, _inbox_laatste_check, _inbox_laatste_fout
    now = time.time() if now is None else now
    with _data_lock:
        creds = _inbox_instellingen(_read_json('imap_creds', {}))
    if not creds or not creds['enabled']:
        return None
    if handmatig and now - _inbox_laatste_poging < INBOX_MIN_TUSSENPOOS_S:
        return {'ok': False, 'fout': {'code': 'te_snel'}}
    if not force and now - _inbox_laatste_poging < creds['interval_min'] * 60:
        return None
    if not _inbox_lock.acquire(blocking=False):
        return {'ok': False, 'fout': {'code': 'bezig'}}
    try:
        _inbox_laatste_poging = now
        uitkomst = _inbox_ophalen(creds, handmatig=handmatig, opnieuw=opnieuw)
        _inbox_laatste_check = time.time()
        _inbox_laatste_fout = (uitkomst.get('fout') or {}).get('code')
    finally:
        _inbox_lock.release()
    return uitkomst


def _inbox_loop(interval: float = 60.0) -> None:
    """Achtergrondloop: elke minuut kijken of het postvak aan de beurt is; het
    ingestelde interval (imap_creds.interval, standaard 15 min) zit in de tick
    zelf, zodat een gewijzigde instelling zonder herstart meetelt."""
    time.sleep(60)  # de server en zijn andere threads eerst laten opstarten
    while True:
        try:
            _inbox_tick()
        except Exception as exc:
            _log('inbox', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


def _vergisting_stap_loop(interval: float = 300.0) -> None:
    """Achtergrondloop: stuur een HA-melding zodra een vergistingsstap zijn
    geplande duur (in dagen) heeft bereikt, zodat de brouwer kan controleren en
    doorschakelen naar de volgende stap. Draait ook als de browser dicht is; de
    scherm-banner in de app rekent zelf, deze loop verzorgt alleen de push.
    Dag-precisie, dus elke paar minuten is ruim voldoende."""
    time.sleep(30)  # kort wachten zodat de server volledig opgestart is
    while True:
        try:
            _vergisting_stap_tick()
        except Exception as exc:
            _log('verg-stap', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


def _vergisting_stap_dagen(stap: dict) -> float | None:
    """Geplande duur van een stap in dagen, of None wanneer niet (zinvol)
    ingevuld. Spiegelt stapDoelDagen in src/utils/vergisting.ts."""
    try:
        n = float(stap.get('tijd'))
    except (TypeError, ValueError):
        return None
    return n if n > 0 else None


def _vergisting_start_iso(batch: dict) -> str | None:
    """Startmoment van de huidige stap: het expliciete `vergisting_stap_start`,
    anders — voor een nog niet doorgeschakelde stap — de tank_historie-entry met
    status 'Vergisten' (`from`), anders de batchdatum. Spiegelt
    huidigeStapStartMs/vergistStartMs in src/utils/vergisting.ts."""
    s = batch.get('vergisting_stap_start')
    if s:
        return s
    hist = batch.get('tank_historie') or []
    if isinstance(hist, list):
        for h in hist:
            if isinstance(h, dict) and h.get('status') == 'Vergisten' and h.get('from'):
                return h['from']
    return batch.get('datum')


def _iso_naar_epoch(iso: str | None) -> float | None:
    """ISO-timestamp of dag-datum (YYYY-MM-DD) → epoch-seconden. Rekent zoals
    de app (`new Date(...)` in vergisting.ts: vergistStartMs/huidigeStapStartMs):
    een dag-datum is lokale middernacht (`${iso}T00:00`), een tijdstip zonder
    tijdzone is lokale tijd; met Z of een offset telt die. Dezelfde aanname
    over lokale tijd als _meting_epoch — met UTC-middernacht liepen app en
    server bij de start van stap 1 één (winter) of twee (zomer) uur uiteen.
    None bij een onparseerbare waarde."""
    if not iso or not isinstance(iso, str):
        return None
    s = iso.strip()
    try:
        if 'T' in s:
            # Naïef = lokale tijd; timestamp() rekent dat zelf om.
            return datetime.datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp()
        d = datetime.date.fromisoformat(s[:10])
        return datetime.datetime(d.year, d.month, d.day).timestamp()
    except (ValueError, TypeError, OverflowError, OSError):
        return None


def _sluitcontrole_loop(interval: float = 120.0) -> None:
    """Achtergrondloop voor de halfuur-herinnering van CCP 2. De teller in de
    app rekent zelf; deze loop verzorgt alleen de push, want tijdens het
    afvullen staat de brouwer zelden bij het scherm."""
    time.sleep(45)  # kort wachten zodat de server volledig opgestart is
    while True:
        try:
            _sluitcontrole_tick()
        except Exception as exc:
            _log('sluitcontrole', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


def _sluitcontrole_tick() -> None:
    """Eén ronde herinnering-bewaking voor open afvulsessies: is er langer dan
    het ingestelde interval geen sluitcontrole geweest, stuur dan eenmalig een
    melding. Dedup via `herinnerd_na` op de sessie — die bevat het tijdstip
    waarnaar gemeten is, zodat een nieuwe controle de melding weer vrijgeeft.

    Het handboek vraagt om een controle bij de start van elke afvulsessie,
    daarna elk halfuur, en na elke verstelling van de machine (CCP 2)."""
    with _data_lock:
        notif = _read_json('notificatie_instellingen', {}) or {}
    # Zonder notify-service valt er niets te doen; de app-teller rekent zelf.
    if not notif.get('enabled') or not notif.get('notify_service'):
        return

    with _data_lock:
        sessies = _read_json('afvul_sessies', []) or []
        open_sessies = [s for s in sessies if s.get('status') == 'open']
        if not open_sessies:
            return
        controles = _read_json('haccp_sluitcontroles', []) or []
        inst = _read_json('haccp_instellingen', {}) or {}

    try:
        interval_min = float(inst.get('sluitcontrole_interval_min') or 30)
    except (TypeError, ValueError):
        interval_min = 30.0
    now = time.time()
    notify_jobs: list[tuple[str, str, str]] = []
    updates: dict = {}

    for sessie in open_sessies:
        # Alleen de sluitcontrole loopt op de klok. De inspectie van de lege
        # flessen en een sessie zonder CCP 2 (fust) kennen geen halfuurritme;
        # een sessie zonder `ccp2` is van vóór 1.13.51 en was een sluitcontrole.
        if (sessie.get('ccp2') or 'sluitcontrole') != 'sluitcontrole':
            continue
        eigen = [c for c in controles if c.get('sessie_id') == sessie.get('id')]
        tijdstippen = [
            (c.get('paraaf') or {}).get('tijdstip') for c in eigen
        ]
        laatste_iso = max([x for x in tijdstippen if x], default=None) or sessie.get('start')
        laatste = _iso_naar_epoch(laatste_iso)
        if laatste is None:
            continue
        if (now - laatste) < interval_min * 60:
            continue
        # Al gemeld voor precies dit ijkpunt? Dan niet opnieuw.
        if sessie.get('herinnerd_na') == laatste_iso:
            continue
        minuten = int((now - laatste) // 60)
        titel = 'BrewAdmin — sluitcontrole'
        bericht = (f"{sessie.get('lotcode') or 'afvulsessie'}: al {minuten} min geen "
                   f"sluitcontrole. Controleer de sluiting (CCP 2).")
        notify_jobs.append((notif['notify_service'], titel, bericht))
        updates[sessie.get('id')] = laatste_iso

    if updates:
        # Her-lees onder lock en merge alleen de dedup-markering terug, zodat
        # gelijktijdige UI-schrijfacties (afsluiten) niet overschreven worden.
        with _data_lock:
            current = _read_json('afvul_sessies', []) or []
            for s in current:
                if s.get('id') in updates:
                    s['herinnerd_na'] = updates[s['id']]
            _write_json('afvul_sessies', current)

    for service, titel, bericht in notify_jobs:
        ok = _ha_notify(service, titel, bericht)
        _log('sluitcontrole', f'melding verstuurd: {ok}')


def _vergisting_stap_tick() -> None:
    """Eén ronde 'stap gereed'-bewaking: voor elke batch die aan het gisten is
    (niet in een cold-crash) met een vergistingsprofiel, controleer of de huidige
    stap zijn geplande dagen heeft bereikt. Zo ja en nog niet eerder gemeld voor
    deze stap-start: stuur eenmalig een HA-melding. Dedup via
    `vergisting_stap_gemeld_start` op de batch (doorschakelen zet een nieuwe
    stap-start → opnieuw meldbaar)."""
    with _data_lock:
        notif = _read_json('notificatie_instellingen', {}) or {}
    # De push is de enige serververantwoordelijkheid; zonder notify-service valt
    # er niets te doen (de scherm-banner rekent client-side).
    if not notif.get('enabled') or not notif.get('notify_service'):
        return

    with _data_lock:
        batches = _read_json('batches', []) or []
    now = time.time()
    updates: dict = {}                       # batch-id -> gemeld_start iso
    notify_jobs: list[tuple[str, str, str]] = []

    for b in batches:
        if b.get('status') != 'Vergisten' or b.get('cold_crash_datum'):
            continue
        profiel = b.get('vergistingsprofiel')
        if not isinstance(profiel, list) or not profiel:
            continue
        try:
            idx = int(b.get('vergisting_stap_idx') or 0)
        except (TypeError, ValueError):
            idx = 0
        idx = max(0, min(len(profiel) - 1, idx))
        stap = profiel[idx] if isinstance(profiel[idx], dict) else {}
        doel = _vergisting_stap_dagen(stap)
        if doel is None:
            continue
        start_iso = _vergisting_start_iso(b)
        start_epoch = _iso_naar_epoch(start_iso)
        if start_epoch is None:
            continue
        if now - start_epoch < doel * 86400:
            continue  # stap nog niet gereed
        if b.get('vergisting_stap_gemeld_start') == start_iso:
            continue  # al gemeld voor deze stap-start

        naam = b.get('naam') or b.get('biernaam') or f"batch {b.get('id')}"
        stapnaam = stap.get('type') or f"stap {idx + 1}"
        dag = int((now - start_epoch) // 86400) + 1
        titel = 'BrewAdmin — gistingsstap gereed'
        bericht = (f"{naam}: gistingsstap '{stapnaam}' is gereed (dag {dag}, "
                   f"gepland {int(doel)} d). Controleer en ga door naar de volgende stap.")
        notify_jobs.append((notif['notify_service'], titel, bericht))
        updates[b.get('id')] = start_iso

    if updates:
        # Her-lees onder lock en merge alleen de dedup-markering terug, zodat we
        # gelijktijdige UI-schrijfacties niet overschrijven (zoals cold-crash).
        with _data_lock:
            current = _read_json('batches', []) or []
            for b in current:
                if b.get('id') in updates:
                    b['vergisting_stap_gemeld_start'] = updates[b['id']]
            _write_json('batches', current)

    for service, titel, bericht in notify_jobs:
        ok = _ha_notify(service, titel, bericht)
        _log('verg-stap', f"notify {service}: {'ok' if ok else 'mislukt'}", level=logging.ERROR)


def _druk_naar_bar(waarde, eenheid) -> float | None:
    """Druk van een sensor in bar, ook als hij psi of kPa meldt. Spiegel van
    drukNaarBar() in calculations.ts."""
    n = _eindig_of_none(waarde)
    if n is None:
        return None
    e = str(eenheid or 'bar').lower()
    bar = n / 14.5038 if e == 'psi' else n / 100 if e == 'kpa' else n
    return round(bar, 3)


def _auto_metingen_tick() -> None:
    """Eén ronde automatische metingen: check HA-instellingen, lees batches,
    haal temperatuur en druk op voor elke actieve batch met een sensor, en sla
    metingen op. Het werkelijke setpoint van de koeling (`tank_setpoints`,
    vers) gaat mee als `setpoint`, zodat de grafiek temperatuur tegen doel kan
    tonen; de druk als `druk` (bar)."""
    with _data_lock:
        ha_inst = _read_json('ha_instellingen', {})
    if not ha_inst.get('enabled'):
        return
    sensors = [s for s in (ha_inst.get('sensors') or []) if isinstance(s, dict)]
    druk_sensors = [s for s in (ha_inst.get('druk_sensors') or []) if isinstance(s, dict)]
    if not sensors and not druk_sensors:
        return

    with _data_lock:
        batches = _read_json('batches', [])
        setpoint_rijen = _read_json('tank_setpoints', []) or []
    active = [b for b in batches
              if b.get('tank') and b.get('status') in ('Vergisten', 'Conditioneren')]
    if not active:
        return

    new_entries = []
    now = datetime.datetime.now()
    datum = now.strftime('%Y-%m-%d')
    tijd = now.strftime('%H:%M')
    # Absoluut tijdstip naast de lokale kloktijd: datum/tijd blijven voor de
    # weergave en de backup, `ts` voor de rekenkant (_meting_epoch/metingTs).
    ts = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds')

    klok_nu = time.time()
    for batch in active:
        tank = batch.get('tank')
        sensor = next((s for s in sensors if s.get('tank') == tank and s.get('entity')), None)
        druk_sensor = next((s for s in druk_sensors
                            if str(s.get('tank')) == str(tank) and s.get('entity')), None)
        val = _ha_fetch_state(sensor['entity']) if sensor else None
        druk = (_druk_naar_bar(_ha_fetch_state(druk_sensor['entity']), druk_sensor.get('eenheid'))
                if druk_sensor else None)
        if val is None and druk is None:
            continue
        entry = {
            'batch_id': batch['id'],
            'datum': datum,
            'tijd': tijd,
            'ts': ts,
            'auto': True,
        }
        if val is not None:
            entry['temp'] = val
            sp = _setpoint_voor_tank(setpoint_rijen, tank, klok_nu)
            if sp is not None:
                entry['setpoint'] = sp[0]
        if druk is not None:
            entry['druk'] = druk
        new_entries.append(entry)

    if not new_entries:
        return

    global _auto_metingen_gedund_op
    with _data_lock:
        metingen = _read_json('gist_metingen', [])
        max_id = max((m.get('id', 0) for m in metingen), default=0)
        for entry in new_entries:
            max_id += 1
            entry['id'] = max_id
            metingen.append(entry)
        # Eens per dag de oude automatische metingen uitdunnen, in dezelfde
        # schrijfactie (zie _dun_auto_metingen).
        klok = time.time()
        if klok - _auto_metingen_gedund_op >= _AUTO_METINGEN_DUN_INTERVAL_S:
            _auto_metingen_gedund_op = klok
            voor = len(metingen)
            metingen = _dun_auto_metingen(metingen, klok, _auto_metingen_vers_uren(ha_inst))
            if len(metingen) != voor:
                _log('auto-metingen', f'{voor - len(metingen)} oude automatische meting(en) uitgedund')
        _write_json('gist_metingen', metingen)

    _log('auto-metingen', f'{len(new_entries)} meting(en) opgeslagen')


# ── Uitdunnen van automatische metingen ─────────────────────────────────────
# Elke tien minuten een rij per bewaakte tank is ~5,9 MB per tank per jaar.
# Zonder grens liep `gist_metingen` na zo'n 650 tankdagen boven de 10 MB die
# een request mag zijn, en werd elke handmatige SG/pH-meting (die als commit
# met de volledige array gaat) geweigerd. Voor de bewaking telt alleen het
# recente venster (trend 3 u, duur 60 min, sensor stil 45 min, terugblik 24 u);
# voor de grafiek en het batchdossier volstaat van ouder materiaal één punt
# per uur. Handmatige rijen (SG, pH, FG, opmerkingen) blijven altijd staan.

_AUTO_METINGEN_VERS_UREN = 48.0
_AUTO_METINGEN_DUN_INTERVAL_S = 24 * 3600
_auto_metingen_gedund_op = 0.0  # time.time() van de laatste uitdunronde


def _auto_metingen_vers_uren(ha_inst) -> float:
    """Hoe ver terug de automatische metingen volledig blijven: minstens 48 u,
    en altijd ruim boven de terugblik van de bewaking (max(3 × trend-uren, 24)
    in _tank_bewaking_tick / beoordeelBatches) — ook bij een ruim ingestelde
    trendperiode dunt het uitdunnen nooit in wat de bewaking beoordeelt."""
    cfg = _bewaking_cfg(ha_inst if isinstance(ha_inst, dict) else {})
    return max(_AUTO_METINGEN_VERS_UREN, max(cfg['trend_uren'] * 3, 24) + 24)


def _dun_auto_metingen(metingen: list, nu: float,
                       vers_uren: float = _AUTO_METINGEN_VERS_UREN) -> list:
    """`metingen` met de automatische rijen (`auto: True`) van vóór de laatste
    `vers_uren` uitgedund tot één rij per batch per klokuur: de laatste van dat
    uur. Handmatige rijen, recente rijen en rijen zonder leesbaar tijdstip
    blijven onaangeroerd (de nieuwste rij, met de hoogste id, dus ook — de
    server nummert nooit een id opnieuw uit); de volgorde blijft gelijk.
    Idempotent: een tweede aanroep met dezelfde `nu` verandert niets meer."""
    grens = nu - vers_uren * _UUR_S
    kandidaten: dict = {}   # index -> epoch
    laatste: dict = {}      # (batch, uur) -> (epoch, index)
    for i, m in enumerate(metingen):
        if not isinstance(m, dict) or m.get('auto') is not True:
            continue
        epoch = _meting_epoch(m)
        if epoch is None or epoch >= grens:
            continue
        kandidaten[i] = epoch
        sleutel = (str(m.get('batch_id')), int(epoch // _UUR_S))
        vorige = laatste.get(sleutel)
        if vorige is None or epoch >= vorige[0]:
            laatste[sleutel] = (epoch, i)
    if not kandidaten:
        return metingen
    bewaar = {i for _epoch, i in laatste.values()}
    return [m for i, m in enumerate(metingen) if i not in kandidaten or i in bewaar]


# ── Tanktemperatuur-bewaking ────────────────────────────────────────────────
# Python-spiegel van src/utils/tankbewaking.ts. Beide kanten moeten hetzelfde
# oordeel vellen: de app tekent de status op het dashboard, deze tick stuurt de
# push en houdt de alarmgeschiedenis (`tank_alarmen`) bij. Wijzig je hier een
# regel, wijzig hem dáár ook — en andersom.

_BEWAKING_DEFAULTS = {
    'tolerantie': 1.5,
    'duur_min': 60.0,
    'alarm_marge': 2.0,
    'instel_uren': 12.0,
    'trend_c_per_uur': 0.4,
    'trend_uren': 3.0,
    'wegloop_min': 30.0,
    'sensor_stil_min': 45.0,
}

# Ondergrens per instelling: waarden daaronder (of onzin) vallen terug op de
# default. Een tolerantie van 0 zou een alarmstorm geven; een alarmmarge van 0
# is wél een geldige keuze.
_BEWAKING_MIN = {'alarm_marge': -1.0, 'instel_uren': -1.0, 'wegloop_min': -1.0}

# Minimale tijd tussen twee punten waarover een helling iets zegt (zie
# MIN_PAAR_MS in tankbewaking.ts).
_MIN_PAAR_S = 30 * 60
_UUR_S = 3600.0


def _bewaking_cfg(ha_inst: dict) -> dict:
    """Instellingen uit `ha_instellingen.bewaking`, aangevuld met de defaults."""
    ruw = (ha_inst or {}).get('bewaking') or {}
    cfg = {}
    for sleutel, default in _BEWAKING_DEFAULTS.items():
        ondergrens = _BEWAKING_MIN.get(sleutel, 0.0)
        try:
            waarde = float(ruw.get(sleutel))
        except (TypeError, ValueError):
            waarde = None
        cfg[sleutel] = waarde if waarde is not None and waarde > ondergrens else default
    return cfg


def _meting_epoch(meting: dict) -> float | None:
    """Tijdstip van een `gist_metingen`-rij in epoch-seconden. Spiegelt
    metingTs in tankbewaking.ts.

    Een automatische meting draagt `ts`: het absolute tijdstip (ISO met
    offset). Dat gaat voor: `datum`/`tijd` zijn lokale kloktijd zonder offset,
    en in het herhaalde uur van de wintertijdwissel is die dubbelzinnig —
    terugparsen kiest dan het eerdere (zomertijd)moment, waardoor de laatste
    meting een uur ouder leek en de bewaking elk jaar vals 'sensor stil'
    meldde. Rijen zonder `ts` (handmatig, of van vóór dit veld) vallen terug
    op datum/tijd, lokaal teruggeparst."""
    ts = meting.get('ts')
    if isinstance(ts, str) and 'T' in ts:
        epoch = _iso_naar_epoch(ts)
        if epoch is not None:
            return epoch
    datum = meting.get('datum')
    if not datum or not isinstance(datum, str):
        return None
    tijd = meting.get('tijd') if isinstance(meting.get('tijd'), str) else ''
    try:
        d = datetime.date.fromisoformat(datum[:10])
        uur, minuut = 0, 0
        if tijd:
            delen = tijd.split(':')
            uur, minuut = int(delen[0]), int(delen[1]) if len(delen) > 1 else 0
        return datetime.datetime(d.year, d.month, d.day, uur, minuut).timestamp()
    except (ValueError, TypeError, IndexError):
        return None


def _trend_per_uur(punten: list, van: float, tot: float,
                   min_span: float | None = None) -> float | None:
    """Mediaan van alle paarsgewijze hellingen (Theil-Sen) in °C/uur over het
    venster. Spiegelt tempTrendPerUur: bewust geen kleinste kwadraten, want één
    sprong of uitschieter mag de trend niet meeslepen."""
    reeks = [p for p in punten if van <= p[0] <= tot]
    if len(reeks) < 3:
        return None
    span = reeks[-1][0] - reeks[0][0]
    grens = min_span if min_span is not None else max((tot - van) / 2.0, _MIN_PAAR_S)
    if span < grens:
        return None

    max_punten = 120
    if len(reeks) > max_punten:
        stap = -(-len(reeks) // max_punten)  # ceil
        reeks = [p for i, p in enumerate(reeks) if i % stap == 0 or i == len(reeks) - 1]

    hellingen = []
    for i in range(len(reeks)):
        for j in range(i + 1, len(reeks)):
            dt = reeks[j][0] - reeks[i][0]
            if dt < _MIN_PAAR_S:
                continue
            hellingen.append((reeks[j][1] - reeks[i][1]) / (dt / _UUR_S))
    if not hellingen:
        return None
    hellingen.sort()
    mid = len(hellingen) // 2
    if len(hellingen) % 2:
        return hellingen[mid]
    return (hellingen[mid - 1] + hellingen[mid]) / 2.0


def _buiten_band_sinds(punten: list, doel: float, tolerantie: float) -> float | None:
    """Begin van de aaneengesloten reeks aan het eind die buiten de band ligt.
    Een korte terugkeer in de band zet de klok terug."""
    sinds = None
    for ts, temp in reversed(punten):
        if abs(temp - doel) <= tolerantie:
            break
        sinds = ts
    return sinds


def _beoordeel_tank(doel, doel_sinds, ramp_uren, punten: list,
                    now: float, cfg: dict) -> dict:
    """Oordeel over één tank. Spiegelt beoordeelTank in tankbewaking.ts —
    zie daar voor de onderbouwing van elke regel."""
    leeg = {'status': 'geen_doel', 'reden': None, 'doel': doel, 'temp': None,
            'afwijking': None, 'laatste': None, 'buiten_sinds': None,
            'buiten_min': None, 'trend': None}
    punten = sorted(punten)
    if not punten:
        return {**leeg, 'status': 'geen_data'}

    laatste_ts, laatste_temp = punten[-1]
    if now - laatste_ts > cfg['sensor_stil_min'] * 60:
        return {**leeg, 'status': 'sensor_stil', 'reden': 'sensor', 'temp': laatste_temp,
                'laatste': laatste_ts,
                'afwijking': (laatste_temp - doel) if doel is not None else None}
    if doel is None:
        return {**leeg, 'status': 'geen_doel', 'temp': laatste_temp, 'laatste': laatste_ts}

    afwijking = laatste_temp - doel
    buiten = abs(afwijking) > cfg['tolerantie']
    trend = _trend_per_uur(punten, now - cfg['trend_uren'] * _UUR_S, now)
    buiten_sinds = _buiten_band_sinds(punten, doel, cfg['tolerantie']) if buiten else None
    buiten_min = (now - buiten_sinds) / 60.0 if buiten_sinds is not None else None

    richting = 1.0 if afwijking >= 0 else -1.0
    recent = _trend_per_uur(punten, now - _UUR_S, now, _MIN_PAAR_S)
    wegloop = (buiten
               and buiten_min is not None and buiten_min >= cfg['wegloop_min']
               and trend is not None and trend * richting >= cfg['trend_c_per_uur']
               and recent is not None and recent * richting >= cfg['trend_c_per_uur'] / 2)

    ramp = ramp_uren if isinstance(ramp_uren, (int, float)) and ramp_uren > 0 else 0.0
    instel_s = (cfg['instel_uren'] + ramp) * _UUR_S
    bereikt = doel_sinds is None or any(
        ts >= doel_sinds and abs(temp - doel) <= cfg['tolerantie'] for ts, temp in punten)
    in_instel = (not bereikt) and doel_sinds is not None and now < doel_sinds + instel_s

    basis = {'status': 'ok', 'reden': None, 'doel': doel, 'temp': laatste_temp,
             'afwijking': afwijking, 'laatste': laatste_ts,
             'buiten_sinds': buiten_sinds, 'buiten_min': buiten_min, 'trend': trend}

    if wegloop:
        return {**basis, 'status': 'alarm', 'reden': 'wegloop'}
    if in_instel:
        return {**basis, 'status': 'instellen'}
    if not buiten:
        return basis

    groot = abs(afwijking) >= cfg['tolerantie'] + cfg['alarm_marge']
    if not bereikt:
        return {**basis, 'status': 'alarm' if groot else 'waarschuwing',
                'reden': 'nooit_bereikt'}
    if buiten_min is None or buiten_min < cfg['duur_min']:
        return {**basis, 'status': 'afwijking', 'reden': 'band'}
    return {**basis, 'status': 'alarm' if groot else 'waarschuwing', 'reden': 'band'}


def _tank_doel(batch: dict, setpoint: tuple | None = None) -> tuple:
    """(doeltemperatuur, sinds-epoch, ramp-uren) voor een batch. Het werkelijke
    setpoint van de gekoppelde koeling wint; zonder (verse) setpoint-waarde
    telt het schema — een lopende cold-crash boven het vergistingsprofiel.
    Spiegelt tankDoel()."""
    schema = _schema_doel(batch)
    if setpoint is None:
        return schema
    sp, sp_sinds = setpoint
    if not isinstance(sp, (int, float)):
        return schema
    doel, doel_sinds, ramp = schema
    zelfde = doel is not None and abs(doel - sp) < 0.05
    if not zelfde:
        return (sp, sp_sinds, None)
    if sp_sinds is not None and doel_sinds is not None:
        return (sp, max(sp_sinds, doel_sinds), ramp)
    return (sp, sp_sinds if sp_sinds is not None else doel_sinds, ramp)


def _schema_doel(batch: dict) -> tuple:
    """Doeltemperatuur volgens het schema: de terugval zonder gekoppelde
    koeling. Spiegelt schemaDoel()."""
    if batch.get('cold_crash_datum'):
        try:
            target = float(batch.get('cold_crash_target'))
        except (TypeError, ValueError):
            return (None, None, None)
        profiel = batch.get('vergistingsprofiel')
        van_temp = 20.0
        if isinstance(profiel, list) and profiel and isinstance(profiel[-1], dict):
            try:
                van_temp = float(profiel[-1].get('temp'))
            except (TypeError, ValueError):
                van_temp = 20.0
        try:
            per_uur = float(batch.get('cold_crash_ramp'))
        except (TypeError, ValueError):
            per_uur = 1.0
        if per_uur <= 0:
            per_uur = 1.0
        return (target, _iso_naar_epoch(batch.get('cold_crash_datum')),
                max(0.0, (van_temp - target) / per_uur))

    profiel = batch.get('vergistingsprofiel')
    if not isinstance(profiel, list) or not profiel:
        return (None, None, None)
    try:
        idx = int(batch.get('vergisting_stap_idx') or 0)
    except (TypeError, ValueError):
        idx = 0
    idx = max(0, min(len(profiel) - 1, idx))
    stap = profiel[idx] if isinstance(profiel[idx], dict) else {}
    try:
        temp = float(stap.get('temp'))
    except (TypeError, ValueError):
        return (None, None, None)
    try:
        ramp = float(stap.get('ramp'))
    except (TypeError, ValueError):
        ramp = None
    return (temp, _iso_naar_epoch(_vergisting_start_iso(batch)),
            ramp if ramp and ramp > 0 else None)


# Ouder dan dit vertrouwen we een gelezen setpoint niet meer: de entity is dan
# onbereikbaar of ontkoppeld (zie SETPOINT_MAX_LEEFTIJD_MS in tankbewaking.ts).
_SETPOINT_MAX_LEEFTIJD_S = 2 * _UUR_S
# Een ongewijzigd setpoint hoeven we niet elke ronde weg te schrijven: dat zou
# elke vijf minuten een versiebump geven (en dus een refetch bij elke open
# browser). Alleen bij een echte wijziging, of na een kwartier stilte.
_SETPOINT_TIK_S = 900


def _setpoint_voor_tank(rijen: list, tank, now: float) -> tuple | None:
    """(setpoint, sinds-epoch) voor één tank, of None zonder bruikbare verse
    waarde. Spiegelt setpointVoorTank()."""
    for r in rijen or []:
        if not isinstance(r, dict) or str(r.get('tank')) != str(tank):
            continue
        try:
            sp = float(r.get('setpoint'))
        except (TypeError, ValueError):
            return None
        gezien = _iso_naar_epoch(r.get('gezien'))
        if gezien is not None and now - gezien > _SETPOINT_MAX_LEEFTIJD_S:
            return None
        return (sp, _iso_naar_epoch(r.get('sinds')))
    return None


def _lees_tank_setpoints(ha_inst: dict, tanks: set, now: float) -> list:
    """Lees het werkelijke setpoint van elke climate-entity die aan een bewaakte
    tank hangt en houd `tank_setpoints` bij. `sinds` is het moment waarop de
    waarde veranderde — het startpunt van een nieuw instelvenster. Bij de
    eerste waarneming blijft `sinds` leeg: dat de addon net is gestart zegt
    niets over de tank, en een instelvenster zou daar een lopende storing twaalf
    uur lang mee verzwijgen. Zonder climate-koppeling levert dit niets op en
    valt de bewaking terug op het vergistingsschema."""
    if not ha_inst.get('climates_enabled'):
        return []
    koppeling = {}
    for c in (ha_inst.get('climates') or []):
        if not isinstance(c, dict) or not c.get('entity'):
            continue
        tank = str(c.get('tank')) if c.get('tank') is not None else None
        if tank in tanks and tank not in koppeling:
            koppeling[tank] = str(c['entity'])
    if not koppeling:
        return []

    # Netwerk-I/O buiten het datalock.
    gelezen = {tank: _ha_fetch_climate_setpoint(entity)
               for tank, entity in koppeling.items()}
    nu_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    with _data_lock:
        rijen = _read_json('tank_setpoints', []) or []
        per_tank = {str(r.get('tank')): r for r in rijen if isinstance(r, dict)}
        gewijzigd = False
        for tank, entity in koppeling.items():
            sp = gelezen.get(tank)
            bestaand = per_tank.get(tank)
            if sp is None:
                # Niet te lezen: de oude waarde laten staan en `gezien` níét
                # bijwerken, zodat hij vanzelf verloopt.
                continue
            if bestaand is None:
                per_tank[tank] = {'tank': tank, 'entity': entity, 'setpoint': sp,
                                  'sinds': None, 'gezien': nu_iso}
                gewijzigd = True
                continue
            oud = bestaand.get('setpoint')
            zelfde_entity = bestaand.get('entity') == entity
            veranderd = (not isinstance(oud, (int, float))) or abs(oud - sp) >= 0.05
            if veranderd or not zelfde_entity:
                bestaand['setpoint'] = sp
                bestaand['entity'] = entity
                # Een andere entity op dezelfde tank is een nieuwe koeling, geen
                # setpoint-wissel — dan blijft `sinds` onbekend.
                bestaand['sinds'] = nu_iso if (veranderd and zelfde_entity) else None
                bestaand['gezien'] = nu_iso
                gewijzigd = True
                continue
            vorige = _iso_naar_epoch(bestaand.get('gezien'))
            if vorige is None or now - vorige >= _SETPOINT_TIK_S:
                bestaand['gezien'] = nu_iso
                gewijzigd = True
        # Tanks zonder koppeling meer: hun regel valt af (en daarmee ook de
        # kans dat een oud setpoint later weer opduikt).
        nieuw = [r for tank, r in per_tank.items() if tank in koppeling]
        if len(nieuw) != len(rijen):
            gewijzigd = True
        if gewijzigd:
            _write_json('tank_setpoints', nieuw)
    return nieuw


_BEWAKING_RANG = {'alarm': 4, 'waarschuwing': 3, 'sensor_stil': 2, 'afwijking': 1}
# Bovengrens op de alarmgeschiedenis: herstelde regels ouder dan dit aantal
# vallen af zodat de key niet ongelimiteerd groeit.
_ALARM_HISTORIE_MAX = 500


def _bewaking_bericht(naam: str, oordeel: dict) -> str:
    """Meldingstekst voor één storing. Bewust in het Nederlands, net als de
    andere serverpushes (`verg-stap`, `sluitcontrole`)."""
    if oordeel['status'] == 'sensor_stil':
        return f"{naam}: geen temperatuurmeting meer binnengekomen. Controleer de sensor."
    temp = oordeel.get('temp')
    doel = oordeel.get('doel')
    kop = f"{naam}: {temp:.1f} °C terwijl {doel:.1f} °C is ingesteld"
    if oordeel.get('reden') == 'wegloop':
        trend = oordeel.get('trend') or 0
        return (f"{kop}. De temperatuur loopt weg ({trend:+.1f} °C/uur) — "
                f"controleer de koeling.")
    if oordeel.get('reden') == 'nooit_bereikt':
        return f"{kop}. De tank haalt deze stap niet."
    uren = (oordeel.get('buiten_min') or 0) / 60.0
    return f"{kop}, al {uren:.1f} uur buiten de marge."


def _sensor_tanks(ha_inst: dict) -> set:
    """Tank-id's met een gekoppelde temperatuursensor."""
    return {str(s.get('tank')) for s in ((ha_inst or {}).get('sensors') or [])
            if isinstance(s, dict) and s.get('tank') and s.get('entity')}


def _bewaakte_batches(batches: list, sensor_tanks: set) -> list:
    """Batches die écht in een tank met sensor liggen. De bewaking en de
    airco voor de tanks gebruiken precies deze lijst: `_lees_tank_setpoints` laat de
    regels van tanks buiten de set vallen, dus een kleinere set zou de
    setpointwissels van de andere tanks vergeten."""
    return [b for b in batches or []
            if isinstance(b, dict) and b.get('tank') is not None
            and str(b.get('tank')) in sensor_tanks
            and b.get('status') in ('Vergisten', 'Conditioneren')]


def _temp_punten_per_batch(metingen: list, vanaf: float) -> dict:
    """Temperatuurpunten (epoch, °C) per batch_id vanaf `vanaf`, ongesorteerd.
    Eén keer bundelen — de lijst kan duizenden rijen tellen."""
    per_batch: dict = {}
    for m in metingen or []:
        if not isinstance(m, dict):
            continue
        # Alleen eindige getallen, zoals tempReeks (Number.isFinite): een
        # NaN-rij als laatste meting leek anders 'ok' (abs(nan - doel) >
        # tolerantie is False) en sloot een open alarm.
        temp = _eindig_of_none(m.get('temp'))
        if temp is None:
            continue
        ts = _meting_epoch(m)
        if ts is None or ts < vanaf:
            continue
        per_batch.setdefault(m.get('batch_id'), []).append((ts, temp))
    return per_batch


def _tank_bewaking_tick() -> None:
    """Eén ronde temperatuurbewaking: beoordeel elke batch die in een tank met
    sensor ligt, en houd `tank_alarmen` bij. Een storing opent één regel (met
    push, indien ingeschakeld); zodra de tank terug in de band is wordt diezelfde
    regel gesloten en volgt een herstelmelding. De alarmregels worden altijd
    geschreven — ook zonder notify-service — zodat de app ze kan tonen."""
    with _data_lock:
        ha_inst = _read_json('ha_instellingen', {}) or {}
    if not ha_inst.get('enabled') or not (ha_inst.get('bewaking') or {}).get('enabled'):
        return
    sensor_tanks = _sensor_tanks(ha_inst)
    if not sensor_tanks:
        return

    with _data_lock:
        batches = _read_json('batches', []) or []
        metingen = _read_json('gist_metingen', []) or [] if batches else []
    actief = _bewaakte_batches(batches, sensor_tanks)

    cfg = _bewaking_cfg(ha_inst)
    now = time.time()
    vanaf = now - max(cfg['trend_uren'] * 3, 24) * _UUR_S

    # Waar stuurt de koeling écht op? Dat is het doel waar we tegen toetsen;
    # het vergistingsschema is slechts de terugval.
    setpoints = _lees_tank_setpoints(
        ha_inst, {str(b.get('tank')) for b in actief}, now) if actief else []

    per_batch = _temp_punten_per_batch(metingen, vanaf) if actief else {}

    oordelen = []
    for b in actief:
        doel, doel_sinds, ramp = _tank_doel(
            b, _setpoint_voor_tank(setpoints, b.get('tank'), now))
        punten = sorted(per_batch.get(b.get('id'), []))
        oordelen.append((b, _beoordeel_tank(doel, doel_sinds, ramp, punten, now, cfg)))

    with _data_lock:
        alarmen = _read_json('tank_alarmen', []) or []
        max_id = max((a.get('id', 0) for a in alarmen if isinstance(a, dict)), default=0)
        open_per_batch = {a.get('batch_id'): a for a in alarmen
                          if isinstance(a, dict) and not a.get('hersteld_op')}
        nu_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
        notify_jobs: list[tuple[str, str]] = []
        gewijzigd = False

        for batch, oordeel in oordelen:
            bid = batch.get('id')
            naam = batch.get('naam') or batch.get('biernaam') or f"batch {bid}"
            status = oordeel['status']
            bestaand = open_per_batch.get(bid)

            if status in ('waarschuwing', 'alarm', 'sensor_stil'):
                if bestaand is None:
                    max_id += 1
                    alarmen.append({
                        'id': max_id, 'batch_id': bid, 'tank': str(batch.get('tank')),
                        'soort': status, 'reden': oordeel.get('reden'),
                        'gestart_op': nu_iso, 'laatste_op': nu_iso,
                        'doel': oordeel.get('doel'), 'temp': oordeel.get('temp'),
                        'afwijking': oordeel.get('afwijking'),
                        'piek_afwijking': oordeel.get('afwijking'),
                        'trend_per_uur': oordeel.get('trend'),
                        'hersteld_op': None, 'genotificeerd': True,
                    })
                    notify_jobs.append((naam, _bewaking_bericht(naam, oordeel)))
                    gewijzigd = True
                else:
                    afw = oordeel.get('afwijking')
                    piek = bestaand.get('piek_afwijking')
                    nieuwe_piek = afw is not None and (piek is None or abs(afw) > abs(piek))
                    if nieuwe_piek:
                        bestaand['piek_afwijking'] = afw
                    # Verzwaart de situatie? Dan opnieuw melden — een
                    # waarschuwing die een alarm wordt mag niet stil blijven.
                    escalatie = _BEWAKING_RANG.get(status, 0) > _BEWAKING_RANG.get(bestaand.get('soort'), 0)
                    if escalatie:
                        bestaand['soort'] = status
                        bestaand['reden'] = oordeel.get('reden')
                        bestaand['temp'] = oordeel.get('temp')
                        bestaand['trend_per_uur'] = oordeel.get('trend')
                        bestaand['bevestigd'] = False
                        notify_jobs.append((naam, _bewaking_bericht(naam, oordeel)))
                    # Een lopende storing elke ronde wegschrijven zou elke vijf
                    # minuten een versiebump geven (en dus een refetch bij elke
                    # open browser) terwijl er niets verandert. Alleen bij echte
                    # wijzigingen of een kwartier stilte de klok bijwerken.
                    vorige = _iso_naar_epoch(bestaand.get('laatste_op'))
                    if escalatie or nieuwe_piek or vorige is None or now - vorige >= 900:
                        bestaand['laatste_op'] = nu_iso
                        gewijzigd = True
            elif bestaand is not None and status in ('ok', 'instellen'):
                bestaand['hersteld_op'] = nu_iso
                bestaand['hersteld_temp'] = oordeel.get('temp')
                temp = oordeel.get('temp')
                notify_jobs.append((naam, f"{naam}: temperatuur is terug op niveau"
                                          f"{f' ({temp:.1f} °C)' if temp is not None else ''}."))
                gewijzigd = True

        # Een batch die de tank uit is (afgevuld, andere tank, sensor losgekoppeld)
        # wordt niet meer beoordeeld. Zijn openstaande storing zou dan eeuwig in
        # de banner blijven staan, dus die sluiten we hier stilzwijgend — zonder
        # herstelmelding, want er is niets hersteld.
        beoordeeld = {b.get('id') for b, _ in oordelen}
        for regel in alarmen:
            if (isinstance(regel, dict) and not regel.get('hersteld_op')
                    and regel.get('batch_id') not in beoordeeld):
                regel['hersteld_op'] = nu_iso
                regel['afgesloten_zonder_meting'] = True
                gewijzigd = True

        if gewijzigd:
            # Herstelde regels boven het maximum vallen af; open regels blijven
            # altijd staan, ongeacht hoeveel het er zijn.
            gesloten = [a for a in alarmen if isinstance(a, dict) and a.get('hersteld_op')]
            if len(gesloten) > _ALARM_HISTORIE_MAX:
                weg = {id(a) for a in
                       sorted(gesloten, key=lambda a: a.get('gestart_op') or '')[:len(gesloten) - _ALARM_HISTORIE_MAX]}
                alarmen = [a for a in alarmen if id(a) not in weg]
            _write_json('tank_alarmen', alarmen)

    if not notify_jobs:
        return
    with _data_lock:
        notif = _read_json('notificatie_instellingen', {}) or {}
    if not notif.get('enabled') or not notif.get('notify_service'):
        return
    for _naam, bericht in notify_jobs:
        ok = _ha_notify(notif['notify_service'], 'BrewAdmin — tanktemperatuur', bericht)
        _log('tank-bewaking', f"notify: {'ok' if ok else 'mislukt'} — {bericht}",
             level=logging.INFO if ok else logging.ERROR)


# ── Ruimteklimaat: de airco bijzetten als een tank zijn setpoint niet haalt ──
# Haalt een gisttank zijn setpoint niet met zijn eigen koeling of verwarming —
# hij blijft ernaast hangen en komt niet meer dichterbij — dan helpt de ruimte
# eromheen: koeler als de tanks te warm blijven (minder warmte die de koeling
# moet afvoeren), warmer als ze te koud blijven (een ale in een koude ruimte in
# de winter). Deze tick zet daarvoor de airco van die ruimte (één `climate.*`)
# op koelen of verwarmen en zet hem weer uit zodra de tanks op temperatuur zijn.
# Opslagvorm en defaults: src/utils/ruimteklimaat.ts (een pytest houdt de
# defaults gelijk).
#
#  • "Haalt het niet": minstens `start_marge` naast het doel, al `start_min`
#    minuten (nooit gerekend van vóór de laatste setpointwissel), en hij komt
#    niet sneller dan `herstel` °C/uur dichterbij. Een tank die na een
#    stapwissel of in een cold crash netjes zakt, krijgt dus geen hulp.
#  • De airco mag koelen, verwarmen of beide (`richting`). Wil de ene tank
#    koeling en de andere warmte, dan doet de app niets (`tegenstrijdig`).
#  • De app neemt de airco nooit over als hij al aan staat, en blijft er zes
#    uur vanaf zodra iemand hem zelf anders zet.
#  • De andere tanks in de ruimte: koelen nooit kouder dan het warmste
#    tank-setpoint (een tank met alleen koeling kan zichzelf niet opwarmen) en
#    meteen uit als een tank te koud wordt; verwarmen nooit warmer dan het
#    setpoint van de tanks die warmte nodig hebben en meteen uit als een tank
#    te warm wordt. Bij verwarmen telt alleen de tank die warmte vraagt, omdat
#    gisttanks vrijwel altijd koeling hebben (een warmere ruimte vangen ze zelf
#    op) en zelden verwarming.
#  • Uit als alle tanks `stop_min` minuten binnen `stop_marge` van hun doel zijn
#    (na minstens een uur), als er geen bewaakte tank of verse meting meer is,
#    of als de functie uitgaat of er een andere airco gekozen wordt.

_RUIMTEKLIMAAT_DEFAULTS = {
    'start_marge': 1.0,
    'start_min': 60.0,
    'herstel': 0.2,
    'stop_marge': 0.3,
    'stop_min': 30.0,
}
# Deze twee mogen 0 zijn ("elke beweging telt", "pas uit als hij op het doel
# zit"); de rest moet groter dan 0 zijn, anders geldt de default.
_RUIMTEKLIMAAT_NUL_MAG = frozenset(('herstel', 'stop_marge'))
_RK_KOELEN_TOT_DEFAULT = 18.0
_RK_VERWARMEN_TOT_DEFAULT = 20.0
_RK_RICHTINGEN = ('koelen', 'verwarmen', 'beide')
_RK_HVAC = {'koelen': 'cool', 'verwarmen': 'heat'}
_RK_ANDERS = {'koelen': 'verwarmen', 'verwarmen': 'koelen'}
_RK_MIN_AAN_S = _UUR_S          # minstens een uur aan: geen pendelende compressor
_RK_PAUZE_S = 6 * _UUR_S        # na handmatig ingrijpen blijft de app eraf
_RK_TREND_S = 3 * _UUR_S        # venster voor "komt hij nog dichterbij"
_RK_GRENS = 1.0                 # zoveel naast het doel is een tank te koud/te warm
_RK_TERUGBLIK_S = 24 * _UUR_S   # hoe ver de metingen terug meetellen
_RK_STATUS_TIK_S = 900          # ongewijzigde status hooguit elk kwartier schrijven
_RK_TITEL = 'BrewAdmin — airco'


def _rk_getal(waarde) -> float | None:
    """Eindig getal uit een instelling; een boolean telt niet als getal."""
    return None if isinstance(waarde, bool) else _eindig_of_none(waarde)


def _ruimteklimaat_cfg(ha_inst: dict) -> dict:
    """`ha_instellingen.ruimteklimaat` genormaliseerd: alleen een echte `true`
    zet hem aan, onzinwaarden vallen terug op de defaults, een airco zonder
    geldige climate-entity telt niet (`entity` None). Spiegelt
    ruimteklimaatInst() in src/utils/ruimteklimaat.ts."""
    ruw = (ha_inst or {}).get('ruimteklimaat')
    ruw = ruw if isinstance(ruw, dict) else {}
    cfg: dict = {'enabled': ruw.get('enabled') is True}
    for sleutel, default in _RUIMTEKLIMAAT_DEFAULTS.items():
        waarde = _rk_getal(ruw.get(sleutel))
        geldig = waarde is not None and (
            waarde >= 0 if sleutel in _RUIMTEKLIMAAT_NUL_MAG else waarde > 0)
        cfg[sleutel] = waarde if geldig else default
    entity = ruw.get('entity')
    koelen_tot = _rk_getal(ruw.get('koelen_tot'))
    verwarmen_tot = _rk_getal(ruw.get('verwarmen_tot'))
    tanks = ruw.get('tanks') if isinstance(ruw.get('tanks'), list) else []
    cfg.update(
        entity=entity if isinstance(entity, str) and _CLIMATE_ENTITY_RE.match(entity) else None,
        richting=ruw.get('richting') if ruw.get('richting') in _RK_RICHTINGEN else 'koelen',
        koelen_tot=koelen_tot if koelen_tot is not None else _RK_KOELEN_TOT_DEFAULT,
        verwarmen_tot=verwarmen_tot if verwarmen_tot is not None else _RK_VERWARMEN_TOT_DEFAULT,
        tanks=sorted({str(t).strip() for t in tanks
                      if isinstance(t, (str, int)) and not isinstance(t, bool) and str(t).strip()}),
    )
    return cfg


def _rk_mag(cfg: dict, richting: str) -> bool:
    """Mag de airco in deze richting helpen?"""
    return cfg.get('richting') in (richting, 'beide')


def _rk_reeks_sinds(punten: list, past) -> float | None:
    """Begin van de aaneengesloten reeks aan het eind waarvoor `past(temp)`
    geldt, of None als het laatste punt er al niet aan voldoet."""
    sinds = None
    for ts, t in reversed(punten):
        if not past(t):
            break
        sinds = ts
    return sinds


def _rk_tank(doel, doel_sinds, punten: list, now: float, cfg: dict,
             stil_s: float) -> dict:
    """Wat zegt de reeks van één tank over de airco?

    `wil` = 'koelen'/'verwarmen': de tank haalt zijn doel niet aan die kant
    (zie het blok hierboven). `bijna` = hij zit wel buiten de startmarge, maar
    nog niet lang genoeg of hij komt nog dichterbij. `klaar_koelen` = al
    `stop_min` minuten niet meer dan `stop_marge` erboven (`klaar_verwarmen`
    eronder). `te_koud`/`te_warm` = meer dan _RK_GRENS naast het doel: de
    bescherming van de andere tanks. Zonder doel of verse meting (`vers`
    False) zegt de reeks niets."""
    uit = {'vers': False, 'doel': doel, 'temp': None, 'afwijking': None,
           'wil': None, 'bijna': None, 'buiten_min': None, 'trend': None,
           'klaar_koelen': False, 'klaar_verwarmen': False,
           'te_koud': False, 'te_warm': False}
    punten = sorted(punten or [])
    if not punten:
        return uit
    laatste_ts, temp = punten[-1]
    uit['temp'] = temp
    if doel is None or now - laatste_ts > stil_s:
        return uit
    afwijking = temp - doel
    uit.update(vers=True, afwijking=afwijking,
               te_koud=afwijking < -_RK_GRENS, te_warm=afwijking > _RK_GRENS)

    # Van vóór de laatste setpointwissel telt niets: toen gold een ander doel,
    # en direct na een stapwissel hoort het bier er per definitie naast.
    grens = doel_sinds if doel_sinds is not None else float('-inf')
    marge = cfg['start_marge']
    for richting, teken in (('koelen', 1.0), ('verwarmen', -1.0)):
        buiten_sinds = _rk_reeks_sinds(punten, lambda t: (t - doel) * teken > marge)
        if buiten_sinds is None:
            continue
        buiten_min = (now - max(buiten_sinds, grens)) / 60.0
        trend = _trend_per_uur(punten, max(now - _RK_TREND_S, grens), now)
        # Hoe snel komt hij dichterbij? Bij te warm is dat zakken, bij te koud stijgen.
        herstel = -trend * teken if trend is not None else None
        haalt_niet = (buiten_min >= cfg['start_min'] and herstel is not None
                      and herstel < cfg['herstel'])
        uit.update(buiten_min=buiten_min, trend=trend,
                   **({'wil': richting} if haalt_niet else {'bijna': richting}))

    stop = cfg['stop_marge']
    for richting, past in (('koelen', lambda t: t - doel <= stop),
                           ('verwarmen', lambda t: doel - t <= stop)):
        sinds = _rk_reeks_sinds(punten, past)
        uit[f'klaar_{richting}'] = sinds is not None and (now - sinds) / 60.0 >= cfg['stop_min']
    return uit


def _rk_setpoint(cfg: dict, richting: str, tanks: list, staat: dict | None) -> float:
    """Waarop de app de airco zet. Koelen: de ingestelde temperatuur, maar nooit
    kouder dan het warmste tank-setpoint. Verwarmen: de ingestelde
    temperatuur, maar nooit warmer dan het setpoint van de tanks die warmte
    nodig hebben. Afgerond op de stapgrootte van de airco — naar de veilige
    kant — en binnen zijn bereik."""
    staat = staat or {}
    stap = staat.get('stap') if (staat.get('stap') or 0) > 0 else 0.5
    if richting == 'koelen':
        sp = cfg['koelen_tot']
        doelen = [t['doel'] for t in tanks if isinstance(t.get('doel'), (int, float))]
        if doelen:
            sp = max(sp, max(doelen))
        sp = math.ceil(sp / stap - 1e-9) * stap
    else:
        sp = cfg['verwarmen_tot']
        doelen = [t['doel'] for t in tanks if isinstance(t.get('doel'), (int, float))
                  and 'verwarmen' in (t.get('wil'), t.get('bijna'))]
        if doelen:
            sp = min(sp, min(doelen))
        sp = math.floor(sp / stap + 1e-9) * stap
    if staat.get('min') is not None:
        sp = max(sp, staat['min'])
    if staat.get('max') is not None:
        sp = min(sp, staat['max'])
    return round(sp, 2)


def _rk_van_ons(staat: dict | None, regel: dict) -> bool:
    """Staat de airco nog zoals de app hem zette: dezelfde stand (koelen of
    verwarmen), hetzelfde setpoint? Anders heeft iemand hem zelf bijgesteld
    of uitgezet.

    Vergeleken wordt met `gezien_setpoint`: wat de airco zélf meldde in de
    eerste ronde nadat de app hem zette. Een airco die ons setpoint afrondt of
    negeert, lijkt zo niet 'met de hand bijgesteld' — dan liet de app hem
    anders aan staan zonder hem ooit nog uit te zetten."""
    hvac = _RK_HVAC.get(regel.get('richting'))
    if not staat or not hvac or staat.get('stand') != hvac:
        return False
    ref = regel.get('gezien_setpoint')
    if not isinstance(ref, (int, float)) or staat.get('setpoint') is None:
        return True
    stap = staat.get('stap') if (staat.get('stap') or 0) > 0 else 0.5
    return abs(staat['setpoint'] - ref) < max(0.1, stap / 2)


def _rk_besluit(cfg: dict, tanks: list, staat: dict | None, vorige: dict,
                now: float) -> dict:
    """Wat moet er met de airco gebeuren? Puur, zonder I/O.

    `cfg` = _ruimteklimaat_cfg; `tanks` = de analyses (_rk_tank plus
    tank/batch_id/naam) van de bewaakte tanks in de ruimte van de airco;
    `staat` = _ha_climate_staat (None = onbereikbaar); `vorige` = de status
    van de vorige ronde. Geeft {actie: None|'aan'|'uit'|'setpoint', richting,
    stand, reden, setpoint, tank, vrijgeven}; `vrijgeven` = iemand heeft hem
    overgenomen."""
    def zwaarst(lijst):
        return max(lijst, key=lambda t: abs(t.get('afwijking') or 0)) if lijst else None

    vraag = {r: [t for t in tanks if t['wil'] == r] for r in ('koelen', 'verwarmen')}
    wachtend = [t for t in tanks if t['bijna'] and _rk_mag(cfg, t['bijna'])]
    res = {'actie': None, 'richting': None, 'stand': 'uit', 'reden': None,
           'setpoint': None, 'tank': None, 'vrijgeven': False}
    if staat is None:
        return {**res, 'stand': 'onbereikbaar', 'richting': vorige.get('richting'),
                'tank': zwaarst(vraag['koelen'] + vraag['verwarmen'])}

    def beschermd(richting):
        """Een tank die deze richting niet verdraagt."""
        kant = 'te_koud' if richting == 'koelen' else 'te_warm'
        return next((t for t in tanks if t['vers'] and t[kant]), None)

    def tegen(richting):
        """Een tank die juist de andere kant op wil."""
        return zwaarst(vraag[_RK_ANDERS[richting]])

    richting = vorige.get('richting')
    if vorige.get('eigen') is True and richting in _RK_HVAC:
        sp = _rk_setpoint(cfg, richting, tanks, staat)
        res.update(richting=richting, setpoint=sp, tank=zwaarst(
            vraag[richting] or [t for t in tanks if t['bijna'] == richting]))
        if not _rk_van_ons(staat, vorige):
            return {**res, 'stand': 'overgenomen', 'vrijgeven': True}
        if not _rk_mag(cfg, richting):
            return {**res, 'actie': 'uit', 'reden': 'uitgezet'}
        if (t := beschermd(richting)):
            return {**res, 'actie': 'uit', 'reden': 'beschermd', 'tank': t}
        if (t := tegen(richting)):
            return {**res, 'actie': 'uit', 'reden': 'tegenstrijdig', 'tank': t}
        vers = [t for t in tanks if t['vers']]
        if not vers:
            return {**res, 'actie': 'uit', 'reden': 'geen_tanks' if not tanks else 'geen_meting'}
        sinds = _iso_naar_epoch(vorige.get('sinds'))
        lang_genoeg = sinds is None or now - sinds >= _RK_MIN_AAN_S
        if lang_genoeg and not vraag[richting] and all(t[f'klaar_{richting}'] for t in vers):
            return {**res, 'actie': 'uit', 'reden': 'op_temperatuur'}
        eigen_sp = vorige.get('setpoint')
        if not isinstance(eigen_sp, (int, float)) or abs(eigen_sp - sp) >= 0.05:
            return {**res, 'actie': 'setpoint', 'stand': 'aan'}
        return {**res, 'stand': 'aan'}

    gevraagd = [r for r in ('koelen', 'verwarmen') if vraag[r] and _rk_mag(cfg, r)]
    if not gevraagd:
        t = zwaarst(wachtend)
        return {**res, 'stand': 'wacht' if t else 'uit', 'tank': t,
                'richting': t['bijna'] if t else None}
    if len(gevraagd) > 1:
        return {**res, 'stand': 'tegenstrijdig',
                'tank': zwaarst(vraag['koelen'] + vraag['verwarmen'])}
    richting = gevraagd[0]
    sp = _rk_setpoint(cfg, richting, tanks, staat)
    res.update(richting=richting, setpoint=sp, tank=zwaarst(vraag[richting]))
    pauze_tot = _iso_naar_epoch(vorige.get('pauze_tot'))
    if pauze_tot is not None and now < pauze_tot:
        return {**res, 'stand': 'pauze'}
    if staat['stand'] != 'off':
        return {**res, 'stand': 'bezet'}
    if _RK_HVAC[richting] not in staat['modi']:
        return {**res, 'stand': 'geen_stand'}
    if (t := tegen(richting)):
        return {**res, 'stand': 'tegenstrijdig', 'tank': t}
    if (t := beschermd(richting)):
        return {**res, 'stand': 'beschermd', 'tank': t}
    ruimte = staat.get('ruimte')
    if ruimte is not None and (ruimte <= sp if richting == 'koelen' else ruimte >= sp):
        return {**res, 'stand': 'al_op_temp'}
    return {**res, 'actie': 'aan', 'stand': 'aan', 'reden': 'haalt_het_niet'}


def _rk_tank_samenvatting(t: dict | None) -> dict | None:
    """Het deel van een tankanalyse dat in de status komt (afgerond)."""
    if not t:
        return None
    rond = lambda v, n=2: round(v, n) if isinstance(v, (int, float)) else None
    return {'tank': t.get('tank'), 'batch_id': t.get('batch_id'), 'naam': t.get('naam'),
            'temp': rond(t.get('temp')), 'doel': rond(t.get('doel')),
            'trend': rond(t.get('trend')), 'buiten_min': rond(t.get('buiten_min'), 0)}


def _rk_melding(naam: str, soort: str, richting: str | None, reden: str | None,
                sp, tank: dict | None) -> str:
    """Pushtekst bij aan- of uitzetten. Bewust in het Nederlands, net als de
    andere serverpushes."""
    wie = f"{tank.get('naam')} in {tank.get('tank')}" if tank else ''
    if soort == 'aan':
        werkwoord = 'koelt de ruimte op' if richting == 'koelen' else 'verwarmt de ruimte tot'
        beweging = 'zakt' if richting == 'koelen' else 'stijgt'
        if tank and tank.get('temp') is not None and tank.get('doel') is not None:
            return (f"{naam} {werkwoord} {sp:g} °C: {wie} haalt {tank['doel']:.1f} °C "
                    f"niet ({tank['temp']:.1f} °C en {beweging} niet verder).")
        return f"{naam} {werkwoord} {sp:g} °C: een tank haalt zijn setpoint niet."
    if reden == 'beschermd' and tank and tank.get('temp') is not None:
        kant = 'te koud' if richting == 'koelen' else 'te warm'
        return f"{naam} uit: {wie} wordt {kant} ({tank['temp']:.1f} °C)."
    if reden == 'tegenstrijdig' and tank:
        return f"{naam} uit: {wie} heeft juist het omgekeerde nodig."
    if reden == 'geen_tanks':
        return f"{naam} uit: er ligt geen bier meer in een tank die hem nodig heeft."
    if reden == 'geen_meting':
        return f"{naam} uit: er komen geen temperatuurmetingen van de tanks meer binnen."
    if reden == 'uitgezet':
        return f"{naam} uit: de airco voor de tanks staat uit in BrewAdmin."
    return f"{naam} weer uit: de tanks zijn op temperatuur."


def _rk_uitvoeren(entity: str, besluit: dict, staat: dict | None, vorige: dict,
                  now: float) -> tuple:
    """Voer een besluit uit tegen HA. Geeft (nieuwe status, pushtekst of
    None). Een mislukte aanroep laat `eigen` staan zoals hij was, zodat de
    volgende ronde het opnieuw probeert."""
    nu_iso = datetime.datetime.fromtimestamp(now, datetime.timezone.utc).isoformat()
    tank = _rk_tank_samenvatting(besluit.get('tank'))
    eigen = vorige.get('eigen') is True
    regel = {
        'entity': entity,
        'naam': (staat or {}).get('naam') or vorige.get('naam') or entity,
        'eigen': eigen,
        'richting': vorige.get('richting') if eigen else besluit.get('richting'),
        'sinds': vorige.get('sinds'),
        'setpoint': vorige.get('setpoint'),
        'gezien_setpoint': vorige.get('gezien_setpoint'),
        'pauze_tot': vorige.get('pauze_tot'),
        'laatste_actie': vorige.get('laatste_actie'),
        'stand': besluit['stand'],
        'reden': besluit.get('reden'),
        'doel_setpoint': besluit.get('setpoint'),
        'airco_stand': (staat or {}).get('stand'),
        'ruimte': (staat or {}).get('ruimte'),
        'tank': tank,
        'fout': None,
    }
    if besluit.get('vrijgeven'):
        regel.update(eigen=False, sinds=None, setpoint=None, gezien_setpoint=None,
                     pauze_tot=datetime.datetime.fromtimestamp(
                         now + _RK_PAUZE_S, datetime.timezone.utc).isoformat())
        _log('ruimteklimaat', f'{entity}: met de hand bijgesteld — de app blijft er zes uur vanaf')
    actie, sp, naam = besluit.get('actie'), besluit.get('setpoint'), regel['naam']
    richting = besluit.get('richting')
    if actie == 'aan':
        if not _ha_climate_dienst('set_hvac_mode', {'entity_id': entity, 'hvac_mode': _RK_HVAC[richting]}):
            regel.update(stand='fout', fout='dienst')
            return regel, None
        # Staat hij eenmaal in de stand, dan is hij van ons — ook als het
        # setpoint niet lukt: dat probeert de volgende ronde opnieuw.
        temp_ok = _ha_climate_dienst('set_temperature', {'entity_id': entity, 'temperature': sp})
        regel.update(eigen=True, richting=richting, sinds=nu_iso, pauze_tot=None,
                     gezien_setpoint=None,
                     setpoint=sp if temp_ok else (staat or {}).get('setpoint'),
                     fout=None if temp_ok else 'setpoint',
                     laatste_actie={'soort': 'aan', 'richting': richting, 'op': nu_iso,
                                    'reden': besluit.get('reden'), 'setpoint': sp, 'tank': tank})
        _audit_write('ruimteklimaat', 'ruimteklimaat_status', entity=entity,
                     handeling='aan', richting=richting, setpoint=sp,
                     tank=(tank or {}).get('tank'))
        return regel, _rk_melding(naam, 'aan', richting, None, sp, tank)
    if actie == 'setpoint':
        if _ha_climate_dienst('set_temperature', {'entity_id': entity, 'temperature': sp}):
            regel.update(setpoint=sp, gezien_setpoint=None)
        else:
            regel['fout'] = 'setpoint'
        return regel, None
    if actie == 'uit':
        if not _ha_climate_dienst('set_hvac_mode', {'entity_id': entity, 'hvac_mode': 'off'}):
            regel.update(stand='fout', fout='dienst')
            return regel, None
        regel.update(eigen=False, sinds=None, setpoint=None, gezien_setpoint=None, stand='uit',
                     laatste_actie={'soort': 'uit', 'richting': richting, 'op': nu_iso,
                                    'reden': besluit.get('reden'), 'tank': tank})
        _audit_write('ruimteklimaat', 'ruimteklimaat_status', entity=entity,
                     handeling='uit', richting=richting, reden=besluit.get('reden'))
        return regel, _rk_melding(naam, 'uit', richting, besluit.get('reden'), sp, tank)
    # Eerste ronde na het zetten: onthoud wat de airco zelf meldt (zie _rk_van_ons).
    if regel['eigen'] and staat and regel['gezien_setpoint'] is None:
        regel['gezien_setpoint'] = staat.get('setpoint')
    return regel, None


def _rk_kern(regel: dict) -> dict:
    """Wat er in de status écht veranderd moet zijn om hem weg te schrijven —
    zonder de meetwaarden die elke ronde een tiende verschuiven."""
    velden = ('entity', 'eigen', 'richting', 'stand', 'reden', 'setpoint', 'gezien_setpoint',
              'doel_setpoint', 'pauze_tot', 'fout', 'laatste_actie', 'airco_stand')
    regel = regel if isinstance(regel, dict) else {}
    return {**{k: regel.get(k) for k in velden}, 'tank': (regel.get('tank') or {}).get('tank')}


def _ruimteklimaat_tick() -> None:
    """Eén ronde airco voor de tanks (zie het blok hierboven). Draait in
    dezelfde loop als de tankbewaking, maar staat er los van aan of uit."""
    with _data_lock:
        ha_inst = _read_json('ha_instellingen', {}) or {}
        status = _read_json('ruimteklimaat_status', {}) or {}
    status = status if isinstance(status, dict) else {}
    cfg = _ruimteklimaat_cfg(ha_inst)
    aan = cfg['enabled'] and bool(ha_inst.get('enabled')) and bool(cfg['entity'])
    if not aan and not status.get('entity'):
        return  # niets te doen en niets op te ruimen
    now = time.time()
    vorige = status
    regel: dict = {}
    meldingen: list = []

    # Opruimen: de app had een airco aan die hij niet meer stuurt (functie uit,
    # een andere airco gekozen). Zet iemand hem intussen zelf anders, dan laten
    # we hem gewoon los.
    oud = vorige.get('entity')
    if oud and (not aan or oud != cfg['entity']):
        if vorige.get('eigen') is True:
            staat = _ha_climate_staat(oud)
            if staat is None:
                regel = {**_rk_status_zonder_check(vorige), 'stand': 'onbereikbaar'}
            elif _rk_van_ons(staat, vorige):
                besluit = {'actie': 'uit', 'richting': vorige.get('richting'), 'stand': 'uit',
                           'reden': 'uitgezet', 'setpoint': None}
                regel_na, melding = _rk_uitvoeren(oud, besluit, staat, vorige, now)
                if melding:
                    meldingen.append(melding)
                if regel_na.get('eigen'):
                    regel = regel_na  # uitzetten mislukt: volgende ronde opnieuw
        vorige = {}

    # Eén airco tegelijk: staat de oude nog aan (onbereikbaar of uitzetten
    # mislukt), dan eerst die; de nieuwe volgt in een volgende ronde.
    if aan and not regel:
        sensor_tanks = _sensor_tanks(ha_inst)
        with _data_lock:
            batches = _read_json('batches', []) or []
            metingen = _read_json('gist_metingen', []) or [] if batches else []
        actief = _bewaakte_batches(batches, sensor_tanks)
        setpoints = _lees_tank_setpoints(
            ha_inst, {str(b.get('tank')) for b in actief}, now) if actief else []
        per_batch = _temp_punten_per_batch(metingen, now - _RK_TERUGBLIK_S) if actief else {}
        stil_s = _bewaking_cfg(ha_inst)['sensor_stil_min'] * 60
        bediend = set(cfg['tanks']) if cfg['tanks'] else sensor_tanks
        tanks = []
        for b in actief:
            if str(b.get('tank')) not in bediend:
                continue
            doel, doel_sinds, _ramp = _tank_doel(
                b, _setpoint_voor_tank(setpoints, b.get('tank'), now))
            a = _rk_tank(doel, doel_sinds, per_batch.get(b.get('id'), []), now, cfg, stil_s)
            a.update(tank=str(b.get('tank')), batch_id=b.get('id'),
                     naam=b.get('naam') or b.get('biernaam') or f"batch {b.get('id')}")
            tanks.append(a)
        staat = _ha_climate_staat(cfg['entity'])
        besluit = _rk_besluit(cfg, tanks, staat, vorige, now)
        regel, melding = _rk_uitvoeren(cfg['entity'], besluit, staat, vorige, now)
        if melding:
            meldingen.append(melding)

    # Elke ronde wegschrijven zou elke vijf minuten een versiebump geven (en
    # een refetch bij elke open browser). Alleen bij een echte verandering, of
    # na een kwartier stilte.
    vorige_check = _iso_naar_epoch(status.get('laatste_check'))
    if (_rk_kern(regel) != _rk_kern(status) or vorige_check is None
            or now - vorige_check >= _RK_STATUS_TIK_S):
        with _data_lock:
            _write_json('ruimteklimaat_status', {
                **regel,
                'laatste_check': datetime.datetime.fromtimestamp(
                    now, datetime.timezone.utc).isoformat(),
            })

    for m in meldingen:
        _log('ruimteklimaat', m)
    if not meldingen:
        return
    with _data_lock:
        notif = _read_json('notificatie_instellingen', {}) or {}
    if not notif.get('enabled') or not notif.get('notify_service'):
        return
    for m in meldingen:
        if not _ha_notify(notif['notify_service'], _RK_TITEL, m):
            _log('ruimteklimaat', f'notify mislukt — {m}', level=logging.ERROR)


def _rk_status_zonder_check(status: dict) -> dict:
    """De status zonder het tijdstip van de laatste ronde."""
    return {k: v for k, v in (status or {}).items() if k != 'laatste_check'}


def _tank_bewaking_loop(interval: float = 300.0) -> None:
    """Achtergrondloop: beoordeel elke 5 minuten de tanktemperaturen. De
    automatische metingen komen elke 10 minuten binnen, dus vaker kijken heeft
    geen zin — en trager zou een wegloper onnodig lang laten lopen. In dezelfde
    ronde: de airco voor de tanks (bijzetten als een tank zijn setpoint niet
    haalt)."""
    time.sleep(45)  # ná de eerste ronde automatische metingen
    while True:
        try:
            _tank_bewaking_tick()
        except Exception as exc:
            _log('tank-bewaking', f'error: {exc}', level=logging.ERROR)
        try:
            _ruimteklimaat_tick()
        except Exception as exc:
            _log('ruimteklimaat', f'error: {exc}', level=logging.ERROR)
        time.sleep(interval)


def _cold_crash_tick() -> None:
    """Zet voor elke batch in Conditioneren met een actieve cold-crash de
    climate-setpoint één ramp-stap naar beneden zodra er minstens een uur is
    verstreken sinds de vorige stap. Stopt wanneer het target is bereikt."""
    with _data_lock:
        batches = _read_json('batches', []) or []
    active = [b for b in batches
              if b.get('status') == 'Conditioneren' and b.get('cold_crash_datum')]
    if not active:
        return  # niets te doen — blijf stil in de logs

    with _data_lock:
        ha_inst = _read_json('ha_instellingen', {}) or {}
    if not ha_inst.get('climates_enabled'):
        _log('cold-crash', f"{len(active)} actieve batch(es), maar climates_enabled=false in ha_instellingen — skip")
        return
    climates = ha_inst.get('climates', []) or []
    if not climates:
        _log('cold-crash', f"{len(active)} actieve batch(es), maar geen climates geconfigureerd — skip")
        return

    # Gebruik UTC met tzinfo: de frontend slaat `new Date().toISOString()` op
    # (altijd UTC met `Z`), dus `last_dt` is offset-aware. Een naive `now()`
    # zou `can't subtract offset-naive and offset-aware datetimes` opleveren.
    now = datetime.datetime.now(datetime.timezone.utc)
    updated: list[dict] = []

    for batch in active:
        batch_id = batch.get('id')
        # cold_crash_target blijft leidend: zonder target weten we niet waar
        # heen te stappen, dus die batch slaan we over.
        try:
            target = float(batch.get('cold_crash_target'))
        except (TypeError, ValueError):
            _log('cold-crash', f"batch {batch_id}: ongeldig cold_crash_target — skip")
            continue
        try:
            batch_ramp = float(batch.get('cold_crash_ramp') or 1)
        except (TypeError, ValueError):
            batch_ramp = 1.0
        if batch_ramp <= 0:
            _log('cold-crash', f"batch {batch_id}: ramp<=0 — skip")
            continue

        climate = next((c for c in climates if c.get('tank') == batch.get('tank') and c.get('entity')), None)
        if not climate:
            _log('cold-crash', f"batch {batch_id}: geen climate gekoppeld aan tank {batch.get('tank')!r} — skip")
            continue
        entity_id = climate['entity']

        # Tijdstip van de laatste stap: bij de allereerste tick is dat het
        # moment dat de cold-crash werd gestart (frontend heeft dan al één
        # stap lager gezet). Pas daarna volgen uurlijkse stappen.
        last_iso = batch.get('cold_crash_laatste_stap') or batch.get('cold_crash_datum')
        try:
            # `Z`-suffix expliciet vervangen — Python <3.11 slikt dat niet in
            # fromisoformat, en ook oudere records zonder offset normaliseren
            # we naar UTC zodat arithmetiek met `now` (aware) werkt.
            iso_norm = (last_iso or '').replace('Z', '+00:00')
            last_dt = datetime.datetime.fromisoformat(iso_norm)
            if last_dt.tzinfo is None:
                last_dt = last_dt.replace(tzinfo=datetime.timezone.utc)
        except (TypeError, ValueError):
            _log('cold-crash', f"batch {batch_id}: ongeldig timestamp {last_iso!r} — skip")
            continue
        elapsed_h = (now - last_dt).total_seconds() / 3600.0
        if elapsed_h < 1.0:
            # Geen ruis in de logs: alleen één keer per 10 minuten melden dat
            # we wachten. (int(min) % 10 == 0)
            mins = int((now - last_dt).total_seconds() / 60)
            if mins > 0 and mins % 10 == 0:
                _log('cold-crash', f"batch {batch_id}: wacht op volgend uur (elapsed {mins} min)")
            continue

        current_sp = _ha_fetch_climate_setpoint(entity_id)
        if current_sp is None:
            _log('cold-crash', f"batch {batch_id}: kon setpoint van {entity_id} niet lezen — skip")
            continue
        if current_sp <= target + 1e-6:
            _log('cold-crash', f"batch {batch_id}: setpoint {current_sp}°C <= target {target}°C — klaar")
            continue

        # Doe zoveel hele uur-stappen als mogelijk in één tick — voorkomt
        # dat een korte serveronderbreking de ramp uit de pas laat lopen.
        steps = int(elapsed_h)
        if steps < 1:
            continue
        new_sp = max(target, current_sp - batch_ramp * steps)
        # Rond af op één decimaal om gekke floats te vermijden.
        new_sp = round(new_sp, 2)

        if not _ha_set_climate_temperature(entity_id, new_sp):
            _log('cold-crash', f"batch {batch_id}: set_temperature({entity_id}, {new_sp}) faalde — skip", level=logging.ERROR)
            continue

        # Verplaats de "laatste stap"-ijkpunt vooruit per hele uur, zodat
        # fracties van het uur bewaard blijven voor de volgende tick.
        next_last = (last_dt + datetime.timedelta(hours=steps)).isoformat()
        updated.append({
            'id': batch.get('id'),
            'new_sp': new_sp,
            'steps': steps,
            'next_last': next_last,
        })

    if not updated:
        return

    # Her-lees batches onder de lock en merge alleen het cold-crash-tijdpunt
    # terug, zodat we gelijktijdige UI-schrijfacties niet overschrijven.
    step_map = {u['id']: u['next_last'] for u in updated}
    with _data_lock:
        current = _read_json('batches', []) or []
        for b in current:
            nl = step_map.get(b.get('id'))
            if nl is not None:
                b['cold_crash_laatste_stap'] = nl
        _write_json('batches', current)

    for u in updated:
        _log('cold-crash', f"batch {u['id']}: setpoint → {u['new_sp']}°C ({u['steps']} stap(pen))")


def _bijlage_in_gebruik(filename: str) -> str | None:
    """Naam van de data-key die nog naar deze bijlage verwijst, of None.
    Kijkt naar `bijlage.bestand` (inkoopfactuur, item in het postvak met
    facturen per e-mail), `verslag.bestand` (het uitbetalingsverslag van een
    PSP bij een banktransactie), `bijlagen[].bestand` (afboeking,
    verliesregistratie, vernietiging) en `etiket_fotos[].bestand` (de foto's
    van het etiket bij een ingrediëntlot: bewijs voor traceerbaarheid), en de
    foto van het etiket bij CCP 3 (`haccp_etiketcontroles[].bijlagen`)."""
    for key in ('inkoop_facturen', 'inkoop_inbox', 'afboekingen', 'verlies_registraties', 'lots', 'bank_transacties',
                'haccp_etiketcontroles'):
        rijen = _read_json(key, [])
        if not isinstance(rijen, list):
            continue
        for rij in rijen:
            if not isinstance(rij, dict):
                continue
            for veld in ('bijlage', 'verslag'):
                een = rij.get(veld)
                if isinstance(een, dict) and een.get('bestand') == filename:
                    return key
            for veld in ('bijlagen', 'etiket_fotos'):
                lijst = rij.get(veld)
                if not isinstance(lijst, list):
                    continue
                for b in lijst:
                    if isinstance(b, dict) and b.get('bestand') == filename:
                        return key
    return None


def _list_backups() -> list[dict]:
    """Return list of available backups with date and file count."""
    result = []
    for entry in sorted(BACKUP_DIR.iterdir()):
        if not entry.is_dir():
            continue
        try:
            datetime.date.fromisoformat(entry.name)
        except ValueError:
            continue
        files = list(entry.glob('*.json'))
        result.append({'date': entry.name, 'file_count': len(files)})
    return result


def _backup_to_zip(date_str: str) -> bytes | None:
    """ZIP van een backupmap voor de download in de browser (bytes of None).
    Credentials gaan er gemaskeerd in (zelfde sentinel als GET /api/data) en
    de db-kopie blijft weg — die bevat ze onversleuteld. De backup op schijf
    en de offsite-ZIP blijven volledig: /api/backups/restore leest van schijf,
    en die zijn niet via de API bereikbaar."""
    backup_path = BACKUP_DIR / date_str
    if not backup_path.is_dir():
        return None
    db_bestanden = {DB_NAAM, f'{DB_NAAM}-wal', f'{DB_NAAM}-shm'}
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as zf:
        # rglob: sinds de upload-map wordt meegeback-upt bevat de snapshot
        # ook een submap met bijlagen — die moet mee in de download-ZIP.
        for f in sorted(backup_path.rglob('*')):
            if not f.is_file():
                continue
            naam = str(f.relative_to(backup_path))
            if f.parent == backup_path and f.name in db_bestanden:
                continue
            key = f.name[:-len('.json')] if f.name.endswith('.json') else ''
            if f.parent == backup_path and key in _SECURE_FIELDS:
                try:
                    waarde = json.loads(f.read_bytes())
                    if _is_versleuteld(waarde):
                        # Ontsleutelen om de niet-geheime velden (adres,
                        # gebruiker …) te houden; de geheimen gaan gemaskeerd.
                        waarde = _ontsleutel_waarde(waarde)
                    gemaskeerd = _mask_secrets(key, waarde)
                except (OSError, ValueError):
                    continue  # onleesbaar: liever weglaten dan ongemaskeerd
                zf.writestr(naam, json.dumps(gemaskeerd, ensure_ascii=False))
                continue
            zf.write(f, naam)
    return buf.getvalue()


# Server-beheerde keys die /api/backups/restore nooit terugzet: een
# nummerreeks mag niet teruglopen (hergebruik van een uitgegeven nummer), en de
# rest is afgeleide serverdata die vanzelf regenereert (setpoints, import-
# lease, telemetriestand, app-icoon).
_NIET_TERUGZETBAAR = frozenset((
    'nummer_reeksen', 'tank_setpoints', 'wc_import_status',
    'website_telemetrie_status', 'inkoop_inbox_status', 'app_logo_icoon',
    'ruimteklimaat_status', 'website_brouwlog_status',
))


class BrouwerijServer(http.server.ThreadingHTTPServer):
    """ThreadingHTTPServer met een ruimere accept-backlog. De standaard
    request_queue_size van 5 laat gelijktijdige verbindings-bursts (meerdere
    apparaten, de 20-parallelle-clients-test op een drukke CI-runner) in de
    kernel overlopen → ConnectionResetError bij de client vóór er ook maar
    één handler draaide."""
    request_queue_size = 64
    # HTTPS op de directe poort: de handshake gebeurt per verbinding in de
    # worker-thread, met een timeout. Met een ingepakte luistersocket deed
    # accept() hem in de serve_forever-thread zelf — één stille TCP-verbinding
    # legde dan de hele poort stil.
    tls_context = None
    tls_handshake_timeout = 10.0

    def finish_request(self, request, client_address):
        if self.tls_context is None:
            super().finish_request(request, client_address)
            return
        request.settimeout(self.tls_handshake_timeout)
        try:
            tls = self.tls_context.wrap_socket(request, server_side=True)
        except OSError:  # ssl.SSLError, timeout, verbroken verbinding
            return  # process_request_thread ruimt de socket op
        # De handler zet zijn eigen (ruimere) timeout in setup().
        tls.settimeout(None)
        try:
            super().finish_request(tls, client_address)
        finally:
            self.shutdown_request(tls)


class _BrokkenSchrijver:
    """Schrijft een antwoord in brokken. De sockettimeout geldt voor één
    `sendall` als geheel: in één keer zou een grote pagina of backup-ZIP over
    een trage verbinding halverwege afgebroken worden, terwijl er gewoon
    voortgang is."""
    BROK = 64 * 1024

    def __init__(self, wfile):
        self._wfile = wfile

    def write(self, data) -> int:
        view = memoryview(data)
        for i in range(0, len(view), self.BROK):
            self._wfile.write(view[i:i + self.BROK])
        return len(view)

    def __getattr__(self, naam):
        return getattr(self._wfile, naam)


def _foutgrens(methode):
    """Vangnet om een do_*-methode. Een onverwachte fout sloot de verbinding
    zonder antwoord: de app zag "netwerkfout" en probeerde het opnieuw. Nu komt
    er een 500 en een regel in het log. Een verbroken of stilgevallen verbinding
    is geen fout van de server."""
    @functools.wraps(methode)
    def omhuld(self):
        try:
            methode(self)
        except (ConnectionError, TimeoutError, ssl.SSLError):
            self.close_connection = True
        except Exception as exc:
            _log('server', f'{self.command} {self.path.split("?")[0][:120]} mislukt: '
                           f'{type(exc).__name__}: {str(exc)[:200]}', level=logging.ERROR)
            self.close_connection = True
            if self._kop_verstuurd:
                return
            self._headers_buffer = []
            try:
                self._json(500, {'error': 'internal error'})
            except OSError:
                pass
    return omhuld


class BrouwerijHandler(http.server.BaseHTTPRequestHandler):

    # Hoe lang een verbinding stil mag vallen (per lees- of schrijfactie).
    # Zonder grens hield elke half verstuurde aanvraag een thread vast, op de
    # directe poort ook zonder in te loggen.
    timeout = 60
    _kop_verstuurd = False
    # Geen Python-versie in de Server-kop (ook op de loginpagina te lezen).
    server_version = 'BrewAdmin'
    sys_version = ''

    def setup(self):
        super().setup()
        self.wfile = _BrokkenSchrijver(self.wfile)

    def flush_headers(self):
        if getattr(self, '_headers_buffer', None):
            self._kop_verstuurd = True
        super().flush_headers()

    # ── helpers ────────────────────────────────────────────────────────────

    def _add_security_headers(self, csp: str = '') -> None:
        """`csp` = dit is een pagina (`_csp_voor`)."""
        for name, value in _SEC_HEADERS:
            self.send_header(name, value)
        if csp:
            self.send_header('Content-Security-Policy', csp)
            for name, value in _HTML_EXTRA:
                self.send_header(name, value)
        # Restrict CORS to trusted origins only (removes the old wildcard *)
        origin = self.headers.get('Origin', '')
        allowed = _trusted_origin(origin)
        if allowed:
            self.send_header('Access-Control-Allow-Origin', allowed)
            self.send_header('Access-Control-Expose-Headers', 'X-Data-Version, Retry-After')
            self.send_header('Vary', 'Origin')
        # Verse sessiecookie (glijdende verlenging, hooguit eens per dag).
        # Hier omdat élk antwoord langs deze headers komt; daarna leegmaken,
        # want een keep-alive-verbinding hergebruikt dit handler-object.
        cookie = getattr(self, '_verse_cookie', '')
        if cookie:
            self.send_header('Set-Cookie', cookie)
            self._verse_cookie = ''

    def _is_direct(self) -> bool:
        """True wanneer dit request via de directe-toegangspoort binnenkwam
        (HA-login met sessiecookie i.p.v. ingress)."""
        return bool(getattr(self.server, 'brewadmin_direct', False))

    def _sessie_token(self) -> str:
        """Sessietoken uit het Cookie-header, of ''."""
        try:
            jar = http.cookies.SimpleCookie(self.headers.get('Cookie', ''))
            morsel = jar.get(SESSIE_COOKIE)
            return morsel.value if morsel else ''
        except http.cookies.CookieError:
            return ''

    def _ingress_user(self) -> str:
        """Gebruikersnaam van dit request. Via ingress: de door de
        HA-ingress-proxy meegegeven headers. Via de directe poort: de
        sessiegebruiker — de X-Remote-User-headers zijn daar spoofbaar en
        worden volledig genegeerd. Leeg buiten HA of zonder sessie."""
        if self._is_direct():
            return _sessie_gebruiker(self._sessie_token()) or ''
        # Supervisor-ingress stuurt (bij een sessie mét gebruikersdata):
        # X-Remote-User-Name = login-gebruikersnaam, -Display-Name =
        # weergavenaam, -Id = intern id. Voorkeursvolgorde: gebruikersnaam
        # (zelfde identiteit als de directe-poort-login), dan weergavenaam,
        # dan id.
        return (self.headers.get('X-Remote-User-Name')
                or self.headers.get('X-Remote-User-Display-Name')
                or self.headers.get('X-Remote-User-Id')
                or '')

    def _rol(self) -> str:
        """Rol van de huidige gebruiker (ERP-plan 4.2)."""
        return _gebruiker_rol(self._ingress_user())

    def _rol_geweigerd(self, rol: str, key: str = '') -> None:
        """403 + audit-regel voor een door de rol geweigerde actie."""
        _audit_write('rol_geweigerd', key or self.path.split('?')[0][:120],
                     ip=self.client_address[0], rol=rol,
                     gebruiker=self._ingress_user())
        antwoord = {'error': 'forbidden', 'reden': 'rol', 'rol': rol}
        if key:
            antwoord['key'] = key
        self._json(403, antwoord)

    def _rate_check(self) -> bool:
        ip = self.client_address[0]
        # De directe poort accepteert per definitie clients buiten de
        # ingress-gateway — daar beschermt de sessielogin (_direct_auth);
        # de algemene rate-limit blijft ook daar gelden.
        if not self._is_direct() and not _client_allowed(ip):
            self._json(403, {'error': 'forbidden'})
            return False
        if not _check_rate(ip):
            self._json(429, {'error': 'too many requests'}, extra_headers=[('Retry-After', str(_retry_after(ip)))])
            return False
        return True

    def _vernieuw_sessiecookie(self) -> None:
        """Zet zo nodig een verse sessiecookie klaar voor dit antwoord, zodat de
        browsercookie de glijdende sessie volgt (_add_security_headers stuurt
        hem mee)."""
        token = self._sessie_token()
        duur = _sessie_cookie_vernieuwing(token)
        if duur is None:
            return
        self._verse_cookie = _sessie_cookie_header(
            token, duur, bool(getattr(self.server, 'brewadmin_ssl', False)))

    def _direct_auth(self, path: str) -> bool:
        """Poortwachter voor de directe-toegangspoort. True = request mag
        door naar de normale routing; False = er is al geantwoord (login-
        pagina, login-/logout-afhandeling of 401)."""
        if LOGIN_PATH in path:
            if self.command == 'POST':
                self._handle_login()
            else:
                self._json(405, {'error': 'method not allowed'})
            return False
        # Het app-icoon is pre-auth toegankelijk: het staat toch al op de
        # loginpagina, en iOS moet het kunnen ophalen voor het
        # home-screen-icoon.
        if APP_ICOON_PATH in path and self.command == 'GET':
            self._handle_app_icoon()
            return False
        if _sessie_gebruiker(self._sessie_token()):
            if LOGOUT_PATH in path:
                # Geen verse cookie meesturen: die zou de uitlog-cookie
                # (Max-Age=0) in hetzelfde antwoord weer ongedaan maken.
                self._handle_logout()
                return False
            self._vernieuw_sessiecookie()
            return True
        # Geen (geldige) sessie: API-calls krijgen 401, elke andere GET de
        # loginpagina; mutaties zijn hoe dan ook geblokkeerd.
        if '/api/' in path or self.command != 'GET':
            self._json(401, {'error': 'login required'})
            return False
        body = _login_pagina()
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', len(body))
        self._add_security_headers(csp=_csp_voor(body))
        self.end_headers()
        self.wfile.write(body)
        return False

    def _handle_login(self):
        """POST /api/login (alleen directe poort) — valideer HA-credentials
        via de Supervisor en geef een sessiecookie uit."""
        ip = self.client_address[0]
        raw = self._read_body(max_len=4096)
        if raw is None:
            return
        try:
            body = json.loads(raw)
            gebruiker = str(body.get('username', '')).strip()
            wachtwoord = str(body.get('password', ''))
            onthoud = bool(body.get('onthoud', False))
        except (json.JSONDecodeError, AttributeError):
            self._json(400, {'error': 'invalid json'})
            return
        if not gebruiker or not wachtwoord:
            self._json(400, {'error': 'missing credentials'})
            return
        if not os.environ.get('SUPERVISOR_TOKEN'):
            self._json(503, {'error': 'HA auth not available'})
            return
        # Reserveer de poging vóór de wachtwoordcontrole (atomair), zodat een
        # burst gelijktijdige verzoeken de limiet niet voorbijloopt.
        stempel = _login_poging_reserveer(ip)
        if stempel is None:
            _audit_write('login_geblokkeerd', '-', ip=ip, gebruiker=gebruiker)
            self._json(429, {'error': 'too many attempts'},
                       extra_headers=[('Retry-After', str(_LOGIN_RATE_WINDOW))])
            return
        uitkomst = 'fout'
        try:
            uitkomst = _ha_auth_check(gebruiker, wachtwoord)
        finally:
            # Alleen échte verkeerde credentials blijven meetellen voor de
            # brute-force-limiet; een geslaagde login en backend-fouten niet.
            if uitkomst != 'ongeldig':
                _login_poging_vrijgeven(ip, stempel)
        if uitkomst != 'ok':
            _audit_write('login_mislukt', '-', ip=ip, gebruiker=gebruiker,
                         reden=uitkomst)
            if uitkomst == 'ongeldig':
                self._json(401, {'error': 'invalid credentials'})
            else:
                # Backend-probleem (auth_api niet actief / Supervisor
                # onbereikbaar) — duidelijk onderscheiden van een verkeerd
                # wachtwoord zodat de gebruiker weet wáár hij moet kijken.
                self._json(502, {'error': 'auth backend', 'detail': uitkomst})
            return
        # HA vergelijkt gebruikersnamen hoofdletterongevoelig: 'Jan' logt in
        # op het account 'jan'. De sessie krijgt de genormaliseerde naam, zodat
        # rol en audit dezelfde identiteit zien als via ingress.
        gebruiker = _normaliseer_gebruiker(gebruiker)
        token = _sessie_maak(gebruiker, lang=onthoud)
        _audit_write('login', '-', ip=ip, gebruiker=gebruiker,
                     rol=_gebruiker_rol(gebruiker), onthoud=onthoud)
        # De cookie-levensduur volgt de sessieduur ('onthoud mij' = 30 dagen,
        # anders 24 uur) en wordt bij gebruik dagelijks ververst.
        cookie = _sessie_cookie_header(
            token, SESSIE_DUUR_LANG if onthoud else SESSIE_DUUR,
            bool(getattr(self.server, 'brewadmin_ssl', False)))
        self._json(200, {'ok': True, 'gebruiker': gebruiker,
                         'rol': _gebruiker_rol(gebruiker)},
                   extra_headers=[('Set-Cookie', cookie)])

    def _handle_logout(self):
        """POST /api/logout (alleen directe poort) — beëindig de sessie."""
        token = self._sessie_token()
        gebruiker = _sessie_gebruiker(token) or ''
        _sessie_verwijder(token)
        _audit_write('logout', '-', ip=self.client_address[0], gebruiker=gebruiker)
        cookie = f'{SESSIE_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'
        self._json(200, {'ok': True}, extra_headers=[('Set-Cookie', cookie)])

    def _json(self, status: int, data, extra_headers: list | None = None) -> None:
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', len(body))
        self.send_header('Cache-Control', 'no-store')
        if extra_headers:
            for name, value in extra_headers:
                self.send_header(name, value)
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(body)

    def _read_body(self, max_len: int = MAX_CONTENT_LENGTH) -> bytes | None:
        """Lees de body, begrensd op max_len. None = er is al geantwoord.
        Content-Length wordt strikt gelezen: alleen gewone cijfers. Een
        negatieve waarde liet rfile.read(-1) tot het einde van de stream lezen
        (geen limiet meer, ook vóór het inloggen op de directe poort). Een
        ontbrekende header = lege body (urllib stuurt hem niet bij een lege
        POST)."""
        raw = self.headers.get('Content-Length')
        if raw is None:
            return b''
        raw = raw.strip()
        if not (raw.isascii() and raw.isdigit()):
            # Body niet gelezen: de verbinding kan niet hergebruikt worden.
            self.close_connection = True
            self._json(400, {'error': 'invalid content-length'})
            return None
        length = int(raw)
        if length > max_len:
            self.close_connection = True
            self._json(413, {'error': 'request too large'})
            return None
        return self.rfile.read(length)

    # ── request routing ────────────────────────────────────────────────────

    @_foutgrens
    def do_HEAD(self):
        """Alleen voor het app-icoon: sommige clients (icoon-fetchers)
        checken eerst met HEAD; zonder handler gaf dat een 501."""
        if not self._rate_check():
            return
        if APP_ICOON_PATH in self.path.split('?')[0]:
            self._handle_app_icoon()
            return
        self.send_response(405)
        self._add_security_headers()
        self.end_headers()

    @_foutgrens
    def do_OPTIONS(self):
        if not self._is_direct() and not _client_allowed(self.client_address[0]):
            self._json(403, {'error': 'forbidden'})
            return
        origin = self.headers.get('Origin', '')
        allowed = _trusted_origin(origin)
        self.send_response(204)
        if allowed:
            self.send_header('Access-Control-Allow-Origin', allowed)
            self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
            self.send_header('Access-Control-Allow-Headers', 'Content-Type, X-Data-Version')
            self.send_header('Vary', 'Origin')
        for name, value in _SEC_HEADERS:
            self.send_header(name, value)
        self.end_headers()

    @_foutgrens
    def do_GET(self):
        if not self._rate_check():
            return
        path = self.path.split('?')[0]

        if self._is_direct() and not self._direct_auth(path):
            return

        if HEALTH_PATH in path:
            self._handle_health()
            return

        if BULK_PATH in path:
            self._handle_bulk()
            return

        if APP_ICOON_PATH in path:
            self._handle_app_icoon()
            return

        if WHOAMI_PATH in path:
            gebruiker = self._ingress_user()
            # `sessie: true` = ingelogd via de directe poort (HA-login met
            # sessiecookie) — de UI toont dan een uitlogknop.
            self._json(200, {'gebruiker': gebruiker,
                             'rol': _gebruiker_rol(gebruiker),
                             'sessie': self._is_direct()})
            return

        if HA_GEBRUIKERS_PATH in path:
            # Gebruikerslijst hoort bij het rollenbeheer → beheer-only.
            rol = self._rol()
            if rol != 'beheer':
                self._rol_geweigerd(rol)
                return
            if not os.environ.get('SUPERVISOR_TOKEN'):
                self._json(503, {'error': 'ha not available'})
                return
            gebruikers = _ha_gebruikerslijst()
            if gebruikers is None:
                self._json(502, {'error': 'could not fetch users'})
                return
            self._json(200, {'gebruikers': gebruikers})
            return

        if BF_PROXY_PREFIX in path:
            self._bf_proxy_get()
            return

        if WC_PING_PATH in path:
            self._json(200, {'ok': True, 'server': 'wc-ready'})
            return

        if WC_PROXY_PREFIX in path and WC_PUT_PREFIX not in path and WC_POST_PREFIX not in path:
            self._wc_proxy_get()
            return

        if BACKUPS_PREFIX in path and BACKUPS_TRIGGER_PATH not in path:
            # Backup-ZIP's bevatten de complete administratie (credentials
            # gemaskeerd, zonder db-kopie — zie _backup_to_zip) — alleen
            # beheer mag ze ophalen.
            rol = self._rol()
            if rol != 'beheer':
                self._rol_geweigerd(rol)
                return
            self._handle_backups_get()
            return

        if FILE_PREFIX in path:
            self._serve_upload()
            return

        if DOWNLOAD_BIJLAGEN_PREFIX in path:
            rol = self._rol()
            if rol not in ('beheer', 'boekhouding'):
                self._rol_geweigerd(rol)
                return
            self._serve_bijlagen_zip()
            return

        if HA_PROXY_PREFIX in path:
            self._ha_proxy(path)
            return

        key = extract_key(path)
        if key is not None:
            gelezen = _lees_key_bytes(key)
            if gelezen is not None:
                # Versie altijd die van de RUWE opgeslagen inhoud, ook wanneer
                # gemaskeerd wordt geserveerd — de POST-conflictcheck vergelijkt
                # met dezelfde ruwe inhoud.
                body, version = gelezen
                if key in _SECURE_FIELDS:
                    try:
                        masked = _mask_secrets(key, json.loads(body))
                        body = json.dumps(masked, ensure_ascii=False).encode('utf-8')
                    except (json.JSONDecodeError, UnicodeDecodeError):
                        pass
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Content-Length', len(body))
                self.send_header('Cache-Control', 'no-store')
                self.send_header('X-Data-Version', version)
                self._add_security_headers()
                self.end_headers()
                self.wfile.write(body)
            else:
                self._json(404, None, extra_headers=[('X-Data-Version', '0')])
            return

        # Serve the SPA for all other GET requests — met het opgeslagen thema
        # al in de <head> (statusbalk van een iOS-home-screen-app).
        try:
            cache = _laad_static(_read_json('nav_theme', _THEMA_STANDAARD))
            etag = cache['etag']
            # Sterke ETag-match; If-None-Match kan een komma-lijst zijn.
            ontvangen = [w.strip() for w in self.headers.get('If-None-Match', '').split(',')]
            if etag and etag in ontvangen:
                self.send_response(304)
                self.send_header('ETag', etag)
                self.send_header('Vary', 'Accept-Encoding')
                self._add_security_headers(csp=cache['csp'])
                self.end_headers()
                return
            gzip_ok = 'gzip' in self.headers.get('Accept-Encoding', '')
            body = cache['gzip'] if gzip_ok else cache['body']
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', len(body))
            self.send_header('ETag', etag)
            self.send_header('Vary', 'Accept-Encoding')
            if gzip_ok:
                self.send_header('Content-Encoding', 'gzip')
            self._add_security_headers(csp=cache['csp'])
            self.end_headers()
            self.wfile.write(body)
        except FileNotFoundError:
            self.send_response(500)
            self.end_headers()

    @_foutgrens
    def do_POST(self):
        if not self._rate_check():
            return
        path = self.path.split('?')[0]

        if self._is_direct() and not self._direct_auth(path):
            return

        # Rollen (ERP-plan 4.2): alleen-lezen mag geen enkel mutatie-endpoint
        # aanraken; test-/backup-endpoints zijn beheer-only en de Mollie-
        # betaallink hoort bij boekhouding. Nummeruitgifte en bijlagen worden
        # per reeks resp. bestandsnaam gecontroleerd (_handle_nextnr,
        # _upload_rol_ok): productie mag een bestelnummer en de bijlagen bij
        # een afboeking/vernietiging. Data-keys worden verderop per key
        # gecontroleerd (_rol_mag_key).
        rol = self._rol()
        if rol == 'alleen_lezen':
            self._rol_geweigerd(rol)
            return
        if rol != 'beheer' and any(p in path for p in (
                MAIL_TEST_PATH, BF_TEST_PATH, WC_TEST_PATH, MOLLIE_TEST_PATH,
                BACKUPS_TRIGGER_PATH, BACKUPS_RESTORE_PATH,
                WEBSITE_VOORBEELD_PATH, WEBSITE_TEST_PATH, WEBSITE_VERSTUUR_PATH,
                BROUWLOG_VOORBEELD_PATH, BROUWLOG_TEST_PATH, BROUWLOG_VERSTUUR_PATH,
                INBOX_TEST_PATH)):
            self._rol_geweigerd(rol)
            return
        if rol not in ('beheer', 'boekhouding') and (
                MOLLIE_PAYMENT_PATH in path or INBOX_OPHALEN_PATH in path):
            self._rol_geweigerd(rol)
            return

        # Tweede slot op de schrijfroutes: alleen een echt JSON-verzoek. De
        # app stuurt dat altijd. Een verzoek dat door een omweg op deze route
        # belandt (een adres waarin `..` de route verlegde, een formulier op
        # een andere site) komt als text/plain of form-data binnen en strandt
        # hier — zo kon "bijlage verwijderen" de rollentabel leegmaken.
        if (API_DATA_PREFIX in path or COMMIT_PATH in path or DELTA_PREFIX in path):
            soort = (self.headers.get('Content-Type') or '').split(';')[0].strip().lower()
            if soort != 'application/json':
                self._json(415, {'error': 'content-type', 'expected': 'application/json'})
                return

        # Brewfather PATCH proxy (voorraad push)
        if BF_PATCH_PREFIX in path:
            self._bf_proxy_patch()
            return

        # Brewfather credential test endpoint
        if BF_TEST_PATH in path:
            self._bf_test()
            return

        # WooCommerce test + PUT proxy
        if WC_TEST_PATH in path:
            self._wc_test()
            return

        if WC_PUT_PREFIX in path:
            self._wc_proxy_put()
            return

        # Brouwlog (beheer): voorbeeld, verbindingstest, nu versturen
        if BROUWLOG_VOORBEELD_PATH in path:
            self._brouwlog_voorbeeld()
            return

        if BROUWLOG_TEST_PATH in path:
            self._brouwlog_test()
            return

        if BROUWLOG_VERSTUUR_PATH in path:
            self._brouwlog_nu_versturen()
            return

        # Website-telemetrie (beheer): voorbeeld, verbindingstest, nu versturen
        if WEBSITE_VOORBEELD_PATH in path:
            self._website_voorbeeld()
            return

        if WEBSITE_TEST_PATH in path:
            self._website_test()
            return

        if WEBSITE_VERSTUUR_PATH in path:
            self._website_nu_versturen()
            return

        if WC_POST_PREFIX in path:
            self._wc_proxy_post()
            return

        if CLAUDE_PROXY_PREFIX in path:
            self._claude_proxy()
            return

        # Mollie: key-test (beheer) + betaling aanmaken (boekhouding)
        if MOLLIE_TEST_PATH in path:
            self._mollie_test()
            return

        if MOLLIE_PAYMENT_PATH in path:
            self._mollie_payment()
            return

        if MAIL_TEST_PATH in path:
            self._mail_test()
            return

        if MAIL_SEND_PATH in path:
            self._mail_send()
            return

        # Facturen per e-mail: verbindingstest (beheer) + nu ophalen (boekhouding)
        if INBOX_TEST_PATH in path:
            self._inbox_test()
            return

        if INBOX_OPHALEN_PATH in path:
            self._inbox_nu_ophalen()
            return

        if NEXTNR_PATH in path:
            self._handle_nextnr()
            return

        if COMMIT_PATH in path:
            self._handle_commit()
            return

        if DELTA_PREFIX in path:
            self._handle_delta()
            return

        if HA_PROXY_PREFIX in path:
            self._ha_proxy(path)
            return

        if BACKUPS_TRIGGER_PATH in path:
            self._handle_backup_trigger()
            return

        if BACKUPS_RESTORE_PATH in path:
            self._handle_backup_restore()
            return

        if UPLOAD_PREFIX in path:
            self._handle_upload()
            return

        if DELETE_UPLOAD_PREFIX in path:
            self._handle_delete_upload()
            return

        key = extract_key(path)
        if key is not None:
            body = self._read_body()
            if body is None:
                return
            try:
                parsed = _json_laden_strikt(body)  # validate JSON (geen NaN/Infinity)
            except ValueError:
                self._json(400, {'error': 'invalid json'})
                return
            if not _payload_geldig(key, parsed):
                self._json(422, {'error': 'invalid payload', 'key': key,
                                 'expected': _KEY_TYPES.get(key)})
                return
            if not _rol_mag_key(rol, key):
                self._rol_geweigerd(rol, key)
                return
            guard = _key_guard_fout(key, parsed, self._ingress_user())
            if guard:
                self._json(422, guard)
                return
            # Onder _data_lock zodat de achtergrondthreads (cold-crash,
            # auto-metingen) die read-modify-write doen op dezelfde keys
            # geen halve merge overschrijven.
            # Optimistic locking: stuurt de client een X-Data-Version mee die
            # niet overeenkomt met de opgeslagen versie, dan heeft een
            # andere client tussentijds geschreven → 409, niets overschrijven.
            # Zonder header (oude frontend) blijft het gedrag last-write-wins.
            expected = self.headers.get('X-Data-Version')
            with _data_lock:
                conn = _db()
                vorige = _data_version(key)
                if expected is not None and expected != vorige:
                    self._json(409, {'error': 'conflict', 'version': vorige})
                    return
                if not _append_only_ok(key, parsed):
                    self._json(422, {'error': 'append-only', 'key': key})
                    return
                lotcode_fout = _lotcode_guard_fout(key, parsed)
                if lotcode_fout:
                    self._json(422, lotcode_fout)
                    return
                if key in _SECURE_FIELDS:
                    # Sentinel-waarden terugvervangen door de opgeslagen
                    # geheimen (de client kent die bewust niet) — niet als de
                    # bestemming gewijzigd is (ERP-plan 5.1).
                    try:
                        parsed = _unmask_secrets(key, parsed)
                    except SecretBestemmingGewijzigd:
                        self._json(400, {'error': 'secret_opnieuw_invoeren', 'key': key})
                        return
                try:
                    with conn:
                        nieuwe_versie, nbytes = _schrijf_key(conn, key, parsed)
                except sqlite3.Error:
                    self._json(500, {'error': 'write failed'})
                    return
                if key in _SECURE_FIELDS:
                    _chmod_db_bestanden()
            _audit_write('data_post', key, ip=self.client_address[0],
                         bytes=nbytes, versie_van=vorige,
                         versie_naar=nieuwe_versie, gebruiker=self._ingress_user())
            self._json(200, {'ok': True, 'version': nieuwe_versie})
            return

        self._json(404, {'error': 'not found'})

    # ── Brewfather proxy ───────────────────────────────────────────────────

    def _bf_proxy_get(self):
        """Proxy a GET request to the Brewfather API using stored credentials."""
        full = self.path
        idx = full.find(BF_PROXY_PREFIX)
        if idx < 0:
            self._json(400, {'error': 'invalid path'})
            return

        bf_subpath = full[idx + len(BF_PROXY_PREFIX):]  # includes query string
        if not _valid_bf_path(bf_subpath):
            self._json(400, {'error': 'invalid path'})
            return

        uit = _bf_richting_fout(bf_subpath, 'GET', None, _load_bf_richting())
        if uit is not None:
            self._json(403, {'error': 'brewfather_uit', 'onderdeel': uit})
            return

        creds = _load_bf_creds()
        if creds is None:
            self._json(401, {'error': 'no credentials configured'})
            return

        uid, api_key = creds
        status, data, retry = _bf_request(uid, api_key, f'{BF_API_BASE}/{bf_subpath}')
        self._bf_antwoord(status, data, retry)

    def _bf_antwoord(self, status: int, data: bytes, retry: str | None):
        """Het antwoord van Brewfather doorgeven, met `Retry-After` erbij."""
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', len(data))
        if retry is not None:
            self.send_header('Retry-After', retry)
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(data)

    def _bf_proxy_patch(self):
        """Proxy a PATCH request to Brewfather, delivered as browser POST.

        Alleen wat `_bf_patch_toegestaan` toelaat (de voorraad van één
        ingrediënt, de status en meetwaarden van één batch) en wat in de
        instellingen op schrijven staat (`_bf_richting_fout`); de rest krijgt
        403 en een auditregel."""
        full = self.path
        idx = full.find(BF_PATCH_PREFIX)
        bf_subpath = full[idx + len(BF_PATCH_PREFIX):]
        if not _valid_bf_path(bf_subpath):
            self._json(400, {'error': 'invalid path'})
            return
        body = self._read_body()
        if body is None:
            return
        try:
            geparsed = _json_laden_strikt(body)
        except (json.JSONDecodeError, ValueError):
            self._json(400, {'error': 'invalid json'})
            return
        if not _bf_patch_toegestaan(bf_subpath, geparsed):
            _audit_write('brewfather_geweigerd', bf_subpath[:120],
                         ip=self.client_address[0], rol=self._rol(),
                         gebruiker=self._ingress_user())
            self._json(403, {'error': 'brewfather_niet_toegestaan'})
            return
        # Wat in de instellingen niet op schrijven staat gaat ook langs een
        # omweg niet naar Brewfather.
        uit = _bf_richting_fout(bf_subpath, 'PATCH', geparsed, _load_bf_richting())
        if uit is not None:
            _audit_write('brewfather_uit', f'{uit}: {bf_subpath[:100]}',
                         ip=self.client_address[0], rol=self._rol(),
                         gebruiker=self._ingress_user())
            self._json(403, {'error': 'brewfather_uit', 'onderdeel': uit})
            return
        creds = _load_bf_creds()
        if creds is None:
            self._json(401, {'error': 'no credentials configured'})
            return
        uid, api_key = creds
        status, data, retry = _bf_request(uid, api_key, f'{BF_API_BASE}/{bf_subpath}', 'PATCH', body)
        self._bf_antwoord(status, data, retry)

    def _bf_test(self):
        """Test Brewfather credentials supplied in the POST body."""
        raw = self._read_body(max_len=4096)
        if raw is None:
            return
        try:
            body = _unmask_secrets('brewfather_creds', json.loads(raw))
            uid = str(body.get('userId', '')).strip()
            key = str(body.get('apiKey', '')).strip()
        except Exception:
            self._json(400, {'error': 'invalid json'})
            return

        if not uid or not key:
            self._json(400, {'error': 'missing credentials'})
            return

        # Validate userId characters to prevent header injection
        if not all(c.isalnum() or c in '-_' for c in uid):
            self._json(400, {'error': 'invalid userId'})
            return

        status, _, _ = _bf_request(uid, key, f'{BF_API_BASE}/batches?limit=1')
        self._json(200, {'ok': status == 200})

    # ── WooCommerce proxy ──────────────────────────────────────────────────

    def _wc_pad_ok(self, methode: str, subpad: str) -> bool:
        """Controleer het pad van een winkelaanroep; False = er is geantwoord.
        Wat de app zelf nooit doet (`_WC_TOEGESTAAN`) krijgt 403 + een
        auditregel."""
        if not _valid_wc_path(subpad):
            self._json(400, {'error': 'invalid path'})
            return False
        if not _wc_toegestaan(methode, subpad):
            _audit_write('woocommerce_geweigerd', f'{methode} {subpad[:110]}',
                         ip=self.client_address[0], rol=self._rol(),
                         gebruiker=self._ingress_user())
            self._json(403, {'error': 'woocommerce_niet_toegestaan'})
            return False
        return True

    def _wc_proxy_get(self):
        """Proxy a GET request to the WooCommerce REST API."""
        full = self.path
        idx  = full.find(WC_PROXY_PREFIX)
        wc_subpath = full[idx + len(WC_PROXY_PREFIX):]
        if not self._wc_pad_ok('GET', wc_subpath):
            return
        creds = _load_wc_creds()
        if creds is None:
            self._json(401, {'error': 'no woocommerce credentials configured'})
            return
        status, data = _wc_request(creds, 'GET', wc_subpath)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', len(data))
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(data)

    def _wc_proxy_put(self):
        """Proxy a PUT request to WooCommerce, delivered as browser POST."""
        self._wc_proxy_write(WC_PUT_PREFIX, 'PUT', herkansing=True)

    def _wc_proxy_post(self):
        """Proxy a POST (aanmaken) request to WooCommerce.

        Aanmaken is niet idempotent — bij een timeout wordt er dus níét
        herkanst; de client meldt de storing en de gebruiker controleert de
        winkel voordat hij het opnieuw probeert."""
        self._wc_proxy_write(WC_POST_PREFIX, 'POST', herkansing=False)

    def _wc_proxy_write(self, prefix: str, method: str, herkansing: bool):
        """Gedeelde afhandeling van een schrijvende WooCommerce-proxycall."""
        full = self.path
        idx  = full.find(prefix)
        wc_subpath = full[idx + len(prefix):]
        if not self._wc_pad_ok(method, wc_subpath):
            return
        creds = _load_wc_creds()
        if creds is None:
            self._json(401, {'error': 'no woocommerce credentials configured'})
            return
        body = self._read_body()
        if body is None:
            return
        try:
            json.loads(body)
        except json.JSONDecodeError:
            self._json(400, {'error': 'invalid json'})
            return
        status, data = _wc_request(creds, method, wc_subpath, body, herkansing=herkansing)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', len(data))
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(data)

    def _wc_test(self):
        """Test WooCommerce credentials from POST body."""
        raw = self._read_body(max_len=4096)
        if raw is None:
            return
        try:
            body   = _unmask_secrets('woocommerce_creds', json.loads(raw))
            url    = str(body.get('storeUrl', '')).strip().rstrip('/')
            key    = str(body.get('consumerKey', '')).strip()
            secret = str(body.get('consumerSecret', '')).strip()
        except SecretBestemmingGewijzigd:
            # Opgeslagen sleutels nooit naar een ander winkeladres sturen.
            self._json(400, {'error': 'secret_opnieuw_invoeren', 'key': 'woocommerce_creds'})
            return
        except Exception:
            self._json(400, {'error': 'invalid json'})
            return
        if not (url and key and secret):
            self._json(400, {'error': 'missing credentials'})
            return
        if not url.startswith('https://') and not url.startswith('http://'):
            self._json(400, {'error': 'storeUrl must start with https:// or http://'})
            return
        if _is_private_url(url):
            self._json(400, {'error': 'storeUrl must not point to a private/internal address'})
            return
        creds = {'url': url, 'key': key, 'secret': secret}
        # Use products endpoint — works with any read-capable API key (no admin required)
        status, body = _wc_request(creds, 'GET', 'products?per_page=1&_fields=id')
        detail = ''
        antwoord = {'ok': status in (200, 201), 'status': status}
        try:
            parsed = json.loads(body)
            if isinstance(parsed, dict) and parsed.get('message'):
                detail = parsed['message']
            # Netwerkfout richting de winkel: de oorzaakscode van
            # _wc_request doorgeven (timeout, dns, certificaat …), anders ziet
            # de gebruiker alleen 'HTTP 502' zonder te weten wát er misgaat.
            if isinstance(parsed, dict) and parsed.get('oorzaak') in _WC_TEST_OORZAKEN:
                antwoord['oorzaak'] = parsed['oorzaak']
                antwoord['timeout'] = WC_TIMEOUT
        except Exception:
            pass
        antwoord['detail'] = detail
        self._json(200, antwoord)

    # ── Website-telemetrie ─────────────────────────────────────────────────

    def _website_body_instellingen(self) -> dict | None:
        """Instellingen voor voorbeeld/versturen: die van het scherm als de app
        ze meestuurt (zo loopt het voorbeeld niet achter op een schakelaar die
        net is omgezet), anders de opgeslagen. Altijd door dezelfde validatie.
        None = het antwoord is al verstuurd (fout in de invoer)."""
        raw = self._read_body(max_len=4096)
        if raw is None:
            return None
        body: dict = {}
        if raw.strip():
            try:
                body = json.loads(raw)
            except (ValueError, UnicodeDecodeError):
                self._json(400, {'error': 'invalid json'})
                return None
            if not isinstance(body, dict):
                self._json(400, {'error': 'invalid json'})
                return None
        ruw = body.get('instellingen')
        if ruw is None:
            with _data_lock:
                ruw = _read_json('website_telemetrie', {})
        elif not isinstance(ruw, dict):
            self._json(400, {'error': 'invalid instellingen'})
            return None
        return _website_instellingen(ruw)

    def _website_voorbeeld(self):
        """POST /api/website/voorbeeld — het bericht dat er nu verstuurd zou
        worden, opgebouwd door dezelfde code als de echte verzending."""
        inst = self._website_body_instellingen()
        if inst is None:
            return
        bericht = _website_bericht_nu(inst)
        self._json(200, {'bericht': bericht, 'bytes': len(_website_json(bericht)),
                         'max_bytes': WEBSITE_MAX_BYTES})

    def _website_test(self):
        """POST /api/website/test — GET op de plugin-route: versie, laatst
        ontvangen en of het vers is. Verandert niets op de site."""
        if self._read_body(max_len=4096) is None:
            return
        creds = _load_wc_creds()
        if not creds:
            self._json(200, {'ok': False, 'fout': {'code': 'geen_wc', 'http': None}})
            return
        status, ruw = _wc_request(creds, 'GET', WEBSITE_SUBPATH, api_pad=WEBSITE_API_PATH)
        if 200 <= status < 300:
            self._json(200, {'ok': True, 'antwoord': _website_antwoord(ruw)})
        else:
            fout = _website_fout(status, ruw)
            _log('website', f"verbindingstest mislukt: {fout['code']} — HTTP {status}",
                 level=logging.WARNING)
            self._json(200, {'ok': False, 'fout': fout})

    def _website_nu_versturen(self):
        """POST /api/website/verstuur — meteen versturen, buiten het interval
        om. Alleen als de koppeling aan staat en er iets aan staat."""
        inst = self._website_body_instellingen()
        if inst is None:
            return
        if not (inst['enabled'] and any(inst['onderdelen'].values())):
            self._json(409, {'error': 'uit'})
            return
        creds = _load_wc_creds()
        if not creds:
            self._json(200, {'ok': False, 'fout': {'code': 'geen_wc', 'http': None}})
            return
        bericht = _website_bericht_nu(inst)
        uitkomst = _website_verstuur(creds, bericht, handmatig=True)
        _audit_write('website_verstuur', 'website_telemetrie', ip=self.client_address[0],
                     gebruiker=self._ingress_user(), ok=uitkomst.get('ok'),
                     bytes=len(_website_json(bericht)))
        self._json(200, {**uitkomst, 'bericht': bericht})

    # ── Brouwlog (beheer) ──────────────────────────────────────────────────

    def _brouwlog_body_instellingen(self) -> dict | None:
        """Instellingen voor voorbeeld/versturen: die van het scherm als de app
        ze meestuurt (een schakelaar die net is omgezet), anders de opgeslagen.
        None = het antwoord is al verstuurd (fout in de invoer)."""
        raw = self._read_body(max_len=4096)
        if raw is None:
            return None
        body: dict = {}
        if raw.strip():
            try:
                body = json.loads(raw)
            except (ValueError, UnicodeDecodeError):
                self._json(400, {'error': 'invalid json'})
                return None
            if not isinstance(body, dict):
                self._json(400, {'error': 'invalid json'})
                return None
        ruw = body.get('instellingen')
        if ruw is None:
            with _data_lock:
                ruw = _read_json('website_brouwlog', {})
        elif not isinstance(ruw, dict):
            self._json(400, {'error': 'invalid instellingen'})
            return None
        return _brouwlog_instellingen(ruw)

    def _brouwlog_voorbeeld(self):
        """POST /api/website/brouwlog/voorbeeld — het bericht dat er nu
        verstuurd zou worden (door dezelfde code als de echte verzending), met
        per aangevinkte batch die niet meegaat de reden."""
        inst = self._brouwlog_body_instellingen()
        if inst is None:
            return
        bericht, overgeslagen = _brouwlog_samenstellen(
            _brouwlog_gegevens(), f'BrewAdmin {_app_versie()}'.strip(), time.time())
        self._json(200, {'bericht': bericht, 'bytes': len(_website_json(bericht)),
                         'max_bytes': BROUWLOG_MAX_BYTES, 'aantal': len(bericht['batches']),
                         'max_batches': BROUWLOG_MAX_BATCHES, 'overgeslagen': overgeslagen,
                         'enabled': inst['enabled']})

    def _brouwlog_test(self):
        """POST /api/website/brouwlog/test — GET op de brouwlogroute: versie,
        laatst ontvangen, aantal batches en de pagina. Verandert niets."""
        if self._read_body(max_len=4096) is None:
            return
        creds = _load_wc_creds()
        if not creds:
            self._json(200, {'ok': False, 'fout': {'code': 'geen_wc', 'http': None}})
            return
        status, ruw = _wc_request(creds, 'GET', BROUWLOG_SUBPATH, api_pad=WEBSITE_API_PATH)
        if 200 <= status < 300:
            self._json(200, {'ok': True, 'antwoord': _brouwlog_antwoord(ruw)})
        else:
            fout = _website_fout(status, ruw)
            _log('website', f"brouwlog verbindingstest mislukt: {fout['code']} — HTTP {status}",
                 level=logging.WARNING)
            self._json(200, {'ok': False, 'fout': fout})

    def _brouwlog_nu_versturen(self):
        """POST /api/website/brouwlog/verstuur — meteen versturen, ook als er
        niets veranderd is. Alleen als de brouwlog aan staat."""
        inst = self._brouwlog_body_instellingen()
        if inst is None:
            return
        if not inst['enabled']:
            self._json(409, {'error': 'uit'})
            return
        creds = _load_wc_creds()
        if not creds:
            self._json(200, {'ok': False, 'fout': {'code': 'geen_wc', 'http': None}})
            return
        bericht = _brouwlog_bericht_nu()
        uitkomst = _brouwlog_verstuur(creds, bericht, handmatig=True)
        _audit_write('website_brouwlog_verstuur', 'website_brouwlog', ip=self.client_address[0],
                     gebruiker=self._ingress_user(), ok=uitkomst.get('ok'),
                     batches=len(bericht['batches']), bytes=len(_website_json(bericht)))
        self._json(200, {**uitkomst, 'bericht': bericht})

    # ── Bijlagen (file uploads) ────────────────────────────────────────────

    def _serve_upload(self):
        """Serve an uploaded attachment from UPLOAD_DIR."""
        filename = _extract_upload_filename(self.path.split('?')[0], FILE_PREFIX)
        if filename is None:
            self._json(400, {'error': 'invalid filename'})
            return
        filepath = UPLOAD_DIR / filename
        if not filepath.exists():
            self._json(404, {'error': 'not found'})
            return
        body = filepath.read_bytes()
        ext = filename.rsplit('.', 1)[-1].lower()
        ct = _CONTENT_TYPES.get(ext, 'application/octet-stream')
        self.send_response(200)
        self.send_header('Content-Type', ct)
        self.send_header('Content-Length', len(body))
        self.send_header('Content-Disposition', f'inline; filename="{filename}"')
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(body)

    def _ha_proxy(self, path: str):
        """Router voor /api/homeassistant/* requests:
          GET  <prefix>_list?domain=<x>             → lijst entity-states
          POST <prefix>_service/<domain>/<service>  → service-call
          GET  <prefix><entity_id>                  → enkele entity-state
        """
        idx = path.find(HA_PROXY_PREFIX)
        tail = path[idx + len(HA_PROXY_PREFIX):]
        qs = ''
        if '?' in tail:
            tail, qs = tail.split('?', 1)
        tail = tail.strip('/')

        if not tail:
            self._json(400, {'error': 'entity_id required'})
            return

        # Listing endpoint (vereist HA-token, bevat alleen gefilterde domeinen).
        if tail == '_list':
            if self.command != 'GET':
                self._json(405, {'error': 'method not allowed'})
                return
            domain = ''
            for part in qs.split('&'):
                if part.startswith('domain='):
                    domain = part[len('domain='):]
                    break
            self._ha_list_states(domain)
            return

        # Service-call endpoint.
        if tail.startswith('_service/'):
            if self.command != 'POST':
                self._json(405, {'error': 'method not allowed'})
                return
            parts = tail[len('_service/'):].split('/')
            if len(parts) != 2 or not parts[0] or not parts[1]:
                self._json(400, {'error': 'expected _service/<domain>/<service>'})
                return
            self._ha_call_service(parts[0], parts[1])
            return

        # Lijst van beschikbare notify-services (voor de meldingsinstellingen).
        if tail == '_notify_list':
            if self.command != 'GET':
                self._json(405, {'error': 'method not allowed'})
                return
            self._ha_notify_list()
            return

        # Verstuur een notify-melding (test-knop / app-trigger).
        if tail == '_notify':
            if self.command != 'POST':
                self._json(405, {'error': 'method not allowed'})
                return
            self._ha_notify_endpoint()
            return

        # Geschiedenis van één sensor over een tijdvak (retoursensor).
        if tail.startswith('_history/'):
            if self.command != 'GET':
                self._json(405, {'error': 'method not allowed'})
                return
            entity_id = tail[len('_history/'):]
            # do_GET geeft het pad zonder query door: lees hem uit self.path.
            params = urllib.parse.parse_qs(qs or (self.path.split('?', 1)[1] if '?' in self.path else ''))
            venster = _ha_history_venster((params.get('start') or [''])[0], (params.get('end') or [''])[0])
            if not _HA_ENTITY_RE.match(entity_id) or venster is None:
                self._json(400, {'error': 'ongeldige_invoer'})
                return
            self._ha_history(entity_id, venster)
            return

        # Anders: enkele entity-state ophalen.
        entity_id = tail
        if not re.match(r'^[a-z][a-z0-9_]*\.[a-z0-9][a-z0-9_-]*$', entity_id):
            self._json(400, {'error': f'Ongeldig entity_id formaat. Gebruik bijv. sensor.tank1_temperatuur (alleen kleine letters, cijfers en underscores, met een punt als scheiding)'})
            return
        token = os.environ.get('SUPERVISOR_TOKEN', '')
        if not token:
            self._json(503, {'error': 'SUPERVISOR_TOKEN not available — app must run as HA addon'})
            return
        try:
            req = urllib.request.Request(
                f'{HA_SUPERVISOR_BASE}/states/{entity_id}',
                headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
            )
            with urllib.request.urlopen(req, timeout=5) as r:
                data = json.loads(r.read())
                self._json(200, {'state': data.get('state'), 'unit': data.get('attributes', {}).get('unit_of_measurement', ''), 'attributes': data.get('attributes', {})})
        except urllib.error.HTTPError as e:
            try:
                err_body = json.loads(e.read().decode())
                msg = err_body.get('message') or err_body.get('error') or f'HA API returned {e.code}'
            except Exception:
                msg = f'HA API returned {e.code}'
            self._json(e.code, {'error': msg})
        except Exception:
            self._json(502, {'error': 'could not reach Home Assistant API'})

    def _ha_history(self, entity_id: str, venster):
        """GET op HA /history/period voor één entiteit, alleen lezen."""
        token = os.environ.get('SUPERVISOR_TOKEN', '')
        if not token:
            self._json(503, {'error': 'SUPERVISOR_TOKEN not available — app must run as HA addon'})
            return
        start, eind = venster
        url = (f'{HA_SUPERVISOR_BASE}/history/period/{urllib.parse.quote(start)}'
               f'?filter_entity_id={urllib.parse.quote(entity_id)}'
               f'&end_time={urllib.parse.quote(eind)}&minimal_response&no_attributes')
        try:
            req = urllib.request.Request(url, headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'})
            with urllib.request.urlopen(req, timeout=10) as r:
                raw = json.loads(r.read())
            self._json(200, {'punten': _ha_history_punten(raw)})
        except urllib.error.HTTPError as e:
            self._json(e.code, {'error': f'HA API returned {e.code}'})
        except Exception:
            self._json(502, {'error': 'could not reach Home Assistant API'})

    def _ha_list_states(self, domain: str):
        """Haalt alle HA-states op en filtert optioneel op domein. Wordt door de
        Instellingen-pagina gebruikt om entity-dropdowns te vullen. Geeft alleen
        `entity_id`, `state`, `attributes.friendly_name` en `unit_of_measurement`
        terug — ruwe attributes worden niet doorgestuurd om payloads klein te
        houden en lekken van onnodige metadata te voorkomen."""
        if domain and domain not in HA_ALLOWED_LIST_DOMAINS:
            self._json(400, {'error': f'domain not allowed: {domain}'})
            return
        token = os.environ.get('SUPERVISOR_TOKEN', '')
        if not token:
            self._json(503, {'error': 'SUPERVISOR_TOKEN not available — app must run as HA addon'})
            return
        try:
            req = urllib.request.Request(
                f'{HA_SUPERVISOR_BASE}/states',
                headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
            )
            with urllib.request.urlopen(req, timeout=10) as r:
                raw = json.loads(r.read())
        except urllib.error.HTTPError as e:
            self._json(e.code, {'error': f'HA API returned {e.code}'})
            return
        except Exception:
            self._json(502, {'error': 'could not reach Home Assistant API'})
            return

        result = []
        for st in raw if isinstance(raw, list) else []:
            eid = st.get('entity_id') or ''
            if '.' not in eid:
                continue
            if domain and not eid.startswith(domain + '.'):
                continue
            attrs = st.get('attributes') or {}
            result.append({
                'entity_id': eid,
                'state': st.get('state'),
                'friendly_name': attrs.get('friendly_name', ''),
                'unit': attrs.get('unit_of_measurement', ''),
                # Domein-specifieke attributen die de UI nodig heeft om
                # slim te kunnen renderen (min/max temp, beschikbare modes,
                # brightness-ondersteuning). Laat lege waarden weg.
                'hvac_modes':     attrs.get('hvac_modes') or [],
                'preset_modes':   attrs.get('preset_modes') or [],
                'min_temp':       attrs.get('min_temp'),
                'max_temp':       attrs.get('max_temp'),
                'current_temperature': attrs.get('current_temperature'),
                'temperature':    attrs.get('temperature'),
                'supported_color_modes': attrs.get('supported_color_modes') or [],
                'brightness':     attrs.get('brightness'),
                'device_class':   attrs.get('device_class', ''),
            })
        self._json(200, {'states': result})

    def _ha_call_service(self, domain: str, service: str):
        """Voert een whitelisted HA service-call uit. Body = JSON met minimaal
        `entity_id` plus service-specifieke velden (bv. `temperature`,
        `brightness_pct`, `hvac_mode`). Het entity_id wordt gevalideerd tegen
        hetzelfde regex-patroon als bij de state-ophaling."""
        if (domain, service) not in HA_ALLOWED_SERVICES:
            self._json(403, {'error': f'service not allowed: {domain}.{service}'})
            return
        body = self._read_body(max_len=8 * 1024)
        if body is None:
            return
        try:
            payload = json.loads(body) if body else {}
        except Exception:
            self._json(400, {'error': 'invalid JSON body'})
            return
        if not isinstance(payload, dict):
            self._json(400, {'error': 'body must be a JSON object'})
            return
        entity_id = payload.get('entity_id', '')
        if not isinstance(entity_id, str) or not re.match(r'^[a-z][a-z0-9_]*\.[a-z0-9][a-z0-9_-]*$', entity_id):
            self._json(400, {'error': 'invalid or missing entity_id'})
            return
        # Domein van entity_id moet overeenkomen met service-domein — voorkomt
        # bv. een `light.turn_on` op een switch-entity.
        if not entity_id.startswith(domain + '.'):
            self._json(400, {'error': f'entity_id domain mismatch: expected {domain}.*'})
            return
        # Alleen de velden die bij deze service horen, en alleen losse waarden.
        velden = HA_ALLOWED_SERVICES[(domain, service)]
        vreemd = sorted(str(k) for k, v in payload.items()
                        if k != 'entity_id' and (k not in velden or not _ha_veld_ok(v)))
        if vreemd:
            self._json(400, {'error': f'field not allowed: {", ".join(vreemd)[:120]}'})
            return
        token = os.environ.get('SUPERVISOR_TOKEN', '')
        if not token:
            self._json(503, {'error': 'SUPERVISOR_TOKEN not available — app must run as HA addon'})
            return
        try:
            req = urllib.request.Request(
                f'{HA_SUPERVISOR_BASE}/services/{domain}/{service}',
                data=json.dumps(payload).encode('utf-8'),
                headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'},
                method='POST',
            )
            with urllib.request.urlopen(req, timeout=10) as r:
                try:
                    resp = json.loads(r.read())
                except Exception:
                    resp = []
                self._json(200, {'ok': True, 'result': resp})
        except urllib.error.HTTPError as e:
            try:
                err_body = json.loads(e.read().decode())
                msg = err_body.get('message') or err_body.get('error') or f'HA API returned {e.code}'
            except Exception:
                msg = f'HA API returned {e.code}'
            self._json(e.code, {'error': msg})
        except Exception:
            self._json(502, {'error': 'could not reach Home Assistant API'})

    def _ha_notify_list(self):
        """Haal de beschikbare notify-services op (domein `notify`) zodat de
        meldingsinstellingen een keuzelijst kunnen tonen. Geeft alleen de
        service-namen terug (zonder `notify.`-prefix)."""
        token = os.environ.get('SUPERVISOR_TOKEN', '')
        if not token:
            self._json(503, {'error': 'SUPERVISOR_TOKEN not available — app must run as HA addon'})
            return
        try:
            req = urllib.request.Request(
                f'{HA_SUPERVISOR_BASE}/services',
                headers={'Authorization': f'Bearer {token}', 'Content-Type': 'application/json'}
            )
            with urllib.request.urlopen(req, timeout=10) as r:
                raw = json.loads(r.read())
        except urllib.error.HTTPError as e:
            self._json(e.code, {'error': f'HA API returned {e.code}'})
            return
        except Exception:
            self._json(502, {'error': 'could not reach Home Assistant API'})
            return
        services: list[str] = []
        for dom in raw if isinstance(raw, list) else []:
            if dom.get('domain') == 'notify':
                services = sorted((dom.get('services') or {}).keys())
                break
        self._json(200, {'services': services})

    def _ha_notify_endpoint(self):
        """Verstuur een notify-melding op verzoek van de frontend. Body = JSON
        met `service` (zonder prefix), `title` en `message`."""
        body = self._read_body(max_len=8 * 1024)
        if body is None:
            return
        try:
            payload = json.loads(body) if body else {}
        except Exception:
            self._json(400, {'error': 'invalid JSON body'})
            return
        if not isinstance(payload, dict):
            self._json(400, {'error': 'body must be a JSON object'})
            return
        service = payload.get('service', '')
        if not isinstance(service, str) or not re.match(r'^[a-z0-9_]+$', service):
            self._json(400, {'error': 'invalid or missing service'})
            return
        title = str(payload.get('title', ''))[:200]
        message = str(payload.get('message', ''))[:1000]
        if _ha_notify(service, title, message):
            self._json(200, {'ok': True})
        else:
            self._json(502, {'error': 'notify failed'})

    def _handle_app_icoon(self):
        """GET /api/app_icoon — het app-logo als echt afbeeldingsbestand.
        iOS accepteert geen data-URL als apple-touch-icon (home-screen-
        icoon) en de header kan hiermee het logo uit de HTTP-cache tonen
        vóór de data geladen is. Voorkeur: het door de client gegenereerde
        vierkante 180×180-PNG-icoon (app_logo_icoon — iOS weigert SVG en
        rendert transparantie zwart); anders het ruwe logo. ETag = de
        versie-hash van de gebruikte key, met 304-afhandeling zodat
        herhaalde starts de cache gebruiken."""
        icoon_conf = _read_json('app_logo_icoon')
        logo = icoon_conf.get('icoon') if isinstance(icoon_conf, dict) else None
        bron_key = 'app_logo_icoon'
        if not (isinstance(logo, str) and len(logo) <= _LOGIN_AFB_MAX
                and _DATA_IMG_RE.match(logo)):
            # Ruwe-logo-fallback met een ruimere limiet dan de loginpagina
            # (grote PNG-uploads komen voor; het icoon-endpoint hoeft ze
            # alleen te serveren, niet inline in HTML te embedden).
            logo = _read_json('app_logo')
            bron_key = 'app_logo'
            if not (isinstance(logo, str) and len(logo) <= 8_000_000
                    and _DATA_IMG_RE.match(logo)):
                self.send_response(404)
                self._add_security_headers()
                self.end_headers()
                return
        kop, _, b64 = logo.partition(';base64,')
        try:
            inhoud = base64.b64decode(b64)
        except (ValueError, TypeError):
            self.send_response(404)
            self._add_security_headers()
            self.end_headers()
            return
        etag = f'"{_data_version(bron_key)}"'
        if self.headers.get('If-None-Match') == etag:
            self.send_response(304)
            self.send_header('ETag', etag)
            self._add_security_headers()
            self.end_headers()
            return
        self.send_response(200)
        self.send_header('Content-Type', kop[len('data:'):] or 'image/png')
        self.send_header('Content-Length', len(inhoud))
        # Een SVG-logo is een document: rechtstreeks geopend zou een script erin
        # op onze eigen origin draaien (deze route is zonder inloggen te openen).
        self.send_header('Content-Security-Policy',
                         "default-src 'none'; style-src 'unsafe-inline'; sandbox")
        self.send_header('Cache-Control', 'public, max-age=3600')
        self.send_header('ETag', etag)
        self._add_security_headers()
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(inhoud)

    def _handle_bulk(self):
        """GET /api/bulk — alle data-keys + versies in één antwoord.
        De app laadt bij het opstarten ~100 keys; door de ingress-keten
        (core → supervisor → addon) en de gedeelde rate-limit maakte dat de
        eerste synchronisatie traag. Deze bulk vervangt al die losse GETs
        door één request. Zelfde regels als de losse GET: secrets
        gemaskeerd, versies identiek aan de X-Data-Version-headers."""
        with _data_lock:
            conn = _db()
            keys = [r[0] for r in conn.execute('SELECT key FROM versies ORDER BY key')]
            data: dict = {}
            versions: dict = {}
            for key in keys:
                gelezen = _lees_key_bytes(key)
                if gelezen is None:
                    continue
                raw, versie = gelezen
                try:
                    waarde = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                if key in _SECURE_FIELDS:
                    waarde = _mask_secrets(key, waarde)
                data[key] = waarde
                versions[key] = versie
        self._json(200, {'data': data, 'versions': versions})

    def _handle_health(self):
        """GET /api/health — status van server, achtergrondthreads en backup
        (ERP-plan 3.6). `threads` is None wanneer de server niet via __main__
        draait (dan zijn er geen threads gestart, bv. onder pytest)."""
        threads = {naam: t.is_alive() for naam, t in _threads.items()} or None
        data_ok = DATA_DIR.is_dir()
        ok = data_ok and (threads is None or all(threads.values()))
        wc_check = (datetime.datetime.fromtimestamp(_wc_orders_laatste_check, datetime.timezone.utc)
                    .isoformat(timespec='seconds') if _wc_orders_laatste_check else None)
        inbox_check = (datetime.datetime.fromtimestamp(_inbox_laatste_check, datetime.timezone.utc)
                       .isoformat(timespec='seconds') if _inbox_laatste_check else None)
        self._json(200, {
            'ok': ok,
            'threads': threads,
            'laatste_backup': _laatste_backup_datum(),
            'data_dir': data_ok,
            'uptime_s': int(time.monotonic() - _start_tijd),
            # Servercontrole op nieuwe webshoporders (_wc_orders_tick).
            'wc_orders': {'laatste_check': wc_check, 'laatste_fout': _wc_orders_laatste_fout},
            # Postvak met inkoopfacturen (_inbox_tick).
            'inkoop_inbox': {'laatste_check': inbox_check, 'laatste_fout': _inbox_laatste_fout},
            # Hoe de credentials in de serverbackup versleuteld worden.
            'backup_versleuteling': _backup_versleuteling_status(),
        })

    def _upload_rol_ok(self, filename: str) -> bool:
        """Mag de huidige rol deze bijlage uploaden/verwijderen? Beheer en
        boekhouding alles; productie alleen de bijlagen bij een afboeking of
        vernietiging (_PRODUCTIE_UPLOAD_PREFIXEN). False = er is al 403
        geantwoord (body niet gelezen, dus de verbinding sluit)."""
        rol = self._rol()
        if rol in ('beheer', 'boekhouding') or filename.startswith(_PRODUCTIE_UPLOAD_PREFIXEN):
            return True
        self.close_connection = True
        self._rol_geweigerd(rol)
        return False

    def _handle_upload(self):
        """Accept a base64-encoded file upload and save it to UPLOAD_DIR."""
        filename = _extract_upload_filename(self.path.split('?')[0], UPLOAD_PREFIX)
        if filename is None:
            self._json(400, {'error': 'invalid filename'})
            return
        if not self._upload_rol_ok(filename):
            return
        body = self._read_body(max_len=MAX_CONTENT_LENGTH)
        if body is None:
            return
        try:
            data = json.loads(body)
            b64 = data.get('data', '')
            content = base64.b64decode(b64)
        except Exception:
            self._json(400, {'error': 'invalid data'})
            return
        # Nooit stil over een bestaande bijlage heen schrijven: dat bestand
        # hoort bij een geboekte factuur en valt onder de bewaarplicht. Bij
        # een botsing wijken we uit naar een vrije naam en zeggen we welke;
        # de client bewaart die naam op de factuur.
        # Exclusief aanmaken ('x'): "bestaat hij al?" en "schrijf hem" zijn dan
        # één stap. Met een losse exists()-check konden twee gelijktijdige
        # uploads onder dezelfde naam elkaar alsnog overschrijven.
        stam, punt, ext = filename.rpartition('.')
        stam = stam or filename
        for n in range(0, 1000):
            kandidaat = filename if n == 0 else (f'{stam}-{n}{punt}{ext}' if punt else f'{filename}-{n}')
            try:
                with open(UPLOAD_DIR / kandidaat, 'xb') as f:
                    f.write(content)
            except FileExistsError:
                continue
            except OSError:
                # Half geschreven bestand (schijf vol) niet laten staan.
                try:
                    (UPLOAD_DIR / kandidaat).unlink()
                except OSError:
                    pass
                self._json(507, {'error': 'opslag'})
                return
            self._json(200, {'ok': True, 'bestand': kandidaat})
            return
        self._json(409, {'error': 'filename in use'})

    def _handle_delete_upload(self):
        """Delete an uploaded attachment from UPLOAD_DIR."""
        filename = _extract_upload_filename(self.path.split('?')[0], DELETE_UPLOAD_PREFIX)
        if filename is None:
            self._json(400, {'error': 'invalid filename'})
            return
        if not self._upload_rol_ok(filename):
            return
        body = self._read_body(max_len=256)
        if body is None:
            return
        # Een bijlage waar nog een boeking naar verwijst is het bewijsstuk bij
        # die boeking (7 jaar bewaarplicht). Weigeren i.p.v. verwijderen: de
        # factuur zou anders zonder bewijsstuk achterblijven en de ZIP-export
        # slaat een ontbrekend bestand stilzwijgend over.
        gebruikt_door = _bijlage_in_gebruik(filename)
        if gebruikt_door:
            self._json(409, {'error': 'attachment in use', 'key': gebruikt_door})
            return
        filepath = UPLOAD_DIR / filename
        if filepath.exists():
            filepath.unlink()
        self._json(200, {'ok': True})

    def _claude_proxy(self):
        """Proxy a POST request to the Anthropic Claude messages API."""
        api_key = _load_claude_creds()
        if api_key is None:
            self._json(401, {'error': 'no Claude credentials configured'})
            return
        body = self._read_body(max_len=CLAUDE_MAX_CONTENT)
        if body is None:
            return
        try:
            json.loads(body)  # validate JSON
        except json.JSONDecodeError:
            self._json(400, {'error': 'invalid json'})
            return
        req = urllib.request.Request(
            f'{ANTHROPIC_API_BASE}/v1/messages',
            data=body,
            headers=_claude_headers(api_key),
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=CLAUDE_TIMEOUT) as resp:
                data = resp.read()
                status = resp.status
        except urllib.error.HTTPError as e:
            status, data = e.code, e.read() or b'{}'
        except Exception:
            status, data = 502, json.dumps({'error': 'upstream request failed'}).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', len(data))
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(data)

    # ── Mollie (betaallink op facturen) ────────────────────────────────

    def _mollie_test(self):
        """Test een Mollie API-key uit de POST body (slaat niets op). De key
        mag de sentinel `__SECRET__` zijn — dan wordt de opgeslagen key
        gebruikt. Antwoord: {ok, detail?}."""
        raw = self._read_body(max_len=4 * 1024)
        if raw is None:
            return
        try:
            body = _unmask_secrets('mollie_creds', json.loads(raw))
        except Exception:
            self._json(400, {'error': 'invalid json'})
            return
        key = str((body or {}).get('apiKey', '')).strip() if isinstance(body, dict) else ''
        if not (key.startswith('test_') or key.startswith('live_')):
            self._json(200, {'ok': False, 'detail': 'format'})
            return
        # Lichtgewicht geauthenticeerde call: de betaalmethoden opvragen.
        req = urllib.request.Request(
            f'{MOLLIE_API_BASE}/methods',
            headers={'Authorization': f'Bearer {key}'},
            method='GET',
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                resp.read()
                self._json(200, {'ok': resp.status == 200})
        except urllib.error.HTTPError as e:
            detail = 'auth' if e.code in (401, 403) else str(e.code)
            self._json(200, {'ok': False, 'detail': detail})
        except Exception as e:
            self._json(200, {'ok': False, 'detail': type(e).__name__})

    def _mollie_payment(self):
        """Maak een Mollie **betaallink** (Payment Links API) aan voor een
        verkoopfactuur en geef de deelbare betaal-URL terug. Body:
        {amountCent, description, redirectUrl}. De API-key wordt server-side
        toegevoegd.

        Bewust de Payment Links API en niet de Payments API: een
        Payments-checkout is kortlevend en leidt na het verlopen naar de
        redirectUrl (de website). Een betaallink verloopt standaard niet en
        blijft geldig tot de klant betaalt."""
        creds = _load_mollie_creds()
        if creds is None:
            self._json(401, {'error': 'no mollie credentials configured'})
            return
        if not creds.get('enabled'):
            self._json(403, {'error': 'mollie not enabled'})
            return
        raw = self._read_body(max_len=16 * 1024)
        if raw is None:
            return
        try:
            body = json.loads(raw)
        except json.JSONDecodeError:
            self._json(400, {'error': 'invalid json'})
            return
        if not isinstance(body, dict):
            self._json(400, {'error': 'body must be a JSON object'})
            return
        amount = _mollie_amount(body.get('amountCent'))
        if amount is None:
            self._json(400, {'error': 'invalid amount'})
            return
        description = str(body.get('description', '')).strip()
        if not description or len(description) > 255:
            self._json(400, {'error': 'invalid description'})
            return
        redirect_url = str(body.get('redirectUrl', '')).strip()
        if not redirect_url.startswith(('http://', 'https://')) or len(redirect_url) > 2000:
            self._json(400, {'error': 'invalid redirectUrl'})
            return
        payload = {
            'amount':      {'currency': 'EUR', 'value': amount},
            'description': description,
            'redirectUrl': redirect_url,
        }
        data = json.dumps(payload).encode()
        req = urllib.request.Request(
            MOLLIE_PAYMENT_LINKS_URL,
            data=data,
            headers={
                'Authorization': f'Bearer {creds["apiKey"]}',
                'Content-Type':  'application/json',
            },
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                resp_data = json.loads(resp.read() or b'{}')
        except urllib.error.HTTPError as e:
            # Mollie geeft een JSON-foutobject; geef alleen een korte
            # classificatie terug (geen key, geen volledige body).
            detail = str(e.code)
            try:
                err = json.loads(e.read() or b'{}')
                detail = str(err.get('detail') or err.get('title') or e.code)[:200]
            except Exception:
                pass
            self._json(502, {'ok': False, 'error': 'mollie_error', 'detail': detail})
            return
        except Exception:
            self._json(502, {'ok': False, 'error': 'upstream request failed'})
            return
        checkout = _mollie_link_url(resp_data)
        if not checkout:
            self._json(502, {'ok': False, 'error': 'no checkout url'})
            return
        self._json(200, {
            'ok':          True,
            'checkoutUrl': checkout,
            'id':          resp_data.get('id'),
            'expiresAt':   resp_data.get('expiresAt'),
        })

    # ── Mail (SMTP) ────────────────────────────────────────────────────

    def _mail_test(self):
        """Test SMTP-credentials uit POST body. Probeert te verbinden + inloggen."""
        raw = self._read_body(max_len=8 * 1024)
        if raw is None:
            return
        try:
            body = _unmask_secrets('smtp_creds', json.loads(raw))
        except SecretBestemmingGewijzigd:
            # Het opgeslagen wachtwoord nooit naar een andere server/poort/
            # gebruiker of onversleuteld sturen.
            self._json(400, {'error': 'secret_opnieuw_invoeren', 'key': 'smtp_creds'})
            return
        except Exception:
            self._json(400, {'error': 'invalid json'})
            return
        # Bouw tijdelijke creds op uit de body (sla nog niets op).
        host = str(body.get('host', '')).strip()
        try:
            port = int(body.get('port', 0))
        except (TypeError, ValueError):
            self._json(400, {'error': 'invalid port'})
            return
        if not host or port < 1 or port > 65535:
            self._json(400, {'error': 'missing host or invalid port'})
            return
        security = str(body.get('security', 'starttls')).strip().lower()
        if security not in MAIL_SECURITY_VALUES:
            security = 'starttls'
        creds = {
            'host':     host,
            'port':     port,
            'username': str(body.get('username', '')),
            'password': str(body.get('password', '')),
            'security': security,
        }
        try:
            client = _smtp_connect(creds, timeout=10.0)
            client.quit()
            self._json(200, {'ok': True})
        except smtplib.SMTPAuthenticationError:
            self._json(200, {'ok': False, 'detail': 'auth'})
        except (smtplib.SMTPException, ssl.SSLError, socket.timeout, OSError) as e:
            # Stuur korte foutclassificatie terug — geen volledige traceback,
            # geen credentials.
            kind = type(e).__name__
            self._json(200, {'ok': False, 'detail': kind})

    def _mail_send(self):
        """Verstuur een e-mail via de opgeslagen SMTP-credentials."""
        creds = _load_smtp_creds()
        if creds is None:
            self._json(401, {'error': 'no smtp credentials configured'})
            return
        if not creds.get('enabled'):
            self._json(403, {'error': 'smtp not enabled'})
            return
        body = self._read_body(max_len=MAIL_MAX_CONTENT)
        if body is None:
            return
        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            self._json(400, {'error': 'invalid json'})
            return
        if not isinstance(payload, dict):
            self._json(400, {'error': 'body must be a JSON object'})
            return
        built = _build_email(creds, payload)
        if built is None:
            self._json(400, {'error': 'invalid mail payload'})
            return
        msg, recipients = built
        try:
            client = _smtp_connect(creds, timeout=30.0)
            try:
                client.send_message(msg, to_addrs=recipients)
            finally:
                try: client.quit()
                except Exception: pass
            self._json(200, {'ok': True})
        except smtplib.SMTPAuthenticationError:
            self._json(502, {'ok': False, 'detail': 'auth'})
        except smtplib.SMTPRecipientsRefused:
            self._json(400, {'ok': False, 'detail': 'recipients_refused'})
        except (smtplib.SMTPException, ssl.SSLError, socket.timeout, OSError) as e:
            self._json(502, {'ok': False, 'detail': type(e).__name__})

    # ── Facturen per e-mail (IMAP) ─────────────────────────────────────

    def _inbox_test(self):
        """POST /api/inbox/test — met de ingevulde instellingen verbinden,
        inloggen en de map openen (alleen lezen). Slaat niets op en haalt niets
        op. Antwoord: {ok, berichten, mailbox} of {ok: false, fout: {code}}."""
        raw = self._read_body(max_len=8 * 1024)
        if raw is None:
            return
        try:
            body = _unmask_secrets('imap_creds', json.loads(raw))
        except SecretBestemmingGewijzigd:
            # Het opgeslagen wachtwoord nooit naar een andere server/poort/
            # gebruiker of onversleuteld sturen.
            self._json(400, {'error': 'secret_opnieuw_invoeren', 'key': 'imap_creds'})
            return
        except Exception:
            self._json(400, {'error': 'invalid json'})
            return
        creds = _inbox_instellingen(body)
        if creds is None:
            self._json(400, {'error': 'missing host, port or username'})
            return
        client = None
        try:
            if not INBOX_MAP_RE.match(creds['mailbox']):
                raise InboxFout('map')
            client = _inbox_verbind(creds, timeout=10.0)
            aantal, _uidvalidity = _inbox_open_map(client, creds['mailbox'])
            uitkomst = {'ok': True, 'berichten': aantal, 'mailbox': creds['mailbox']}
        except InboxFout as e:
            uitkomst = {'ok': False, 'fout': e.als_dict()}
        except Exception as e:
            uitkomst = {'ok': False, 'fout': _inbox_uit_uitzondering(e, 'ophalen').als_dict()}
        finally:
            _inbox_sluit(client)
        self._json(200, uitkomst)

    def _inbox_nu_ophalen(self):
        """POST /api/inbox/ophalen — nu de nieuwe berichten ophalen, buiten het
        interval om. Body `{"opnieuw": true}` laat de waterlijn los en loopt de
        nieuwste berichten van de map weer door (na een teruggezette backup, een
        aangepast afzenderfilter of een per ongeluk verwijderde factuur).
        409 als de koppeling uit staat of nog niet ingevuld is; `te_snel`
        (binnen 10 s na de vorige ronde) en `bezig` (er loopt al een ronde)
        komen als fout in het antwoord."""
        raw = self._read_body(max_len=1024)
        if raw is None:
            return
        try:
            verzoek = json.loads(raw) if raw.strip() else {}
        except ValueError:
            self._json(400, {'error': 'invalid json'})
            return
        opnieuw = isinstance(verzoek, dict) and verzoek.get('opnieuw') is True
        uitkomst = _inbox_tick(force=True, handmatig=True, opnieuw=opnieuw)
        if uitkomst is None:
            self._json(409, {'ok': False, 'fout': {'code': 'uit'}})
            return
        _audit_write('inbox_ophalen', 'inkoop_inbox', ip=self.client_address[0],
                     gebruiker=self._ingress_user(), ok=uitkomst.get('ok'),
                     nieuw=uitkomst.get('nieuw'), opnieuw=opnieuw)
        self._json(200, uitkomst)

    # ── Backup endpoints ────────────────────────────────────────────────

    def _handle_backups_get(self):
        """GET /api/backups — list backups; GET /api/backups/<date> — download ZIP."""
        path = self.path.split('?')[0]
        idx = path.find(BACKUPS_PREFIX)
        suffix = path[idx + len(BACKUPS_PREFIX):].strip('/')
        if not suffix:
            # List all available backups
            self._json(200, _list_backups())
            return
        # Expect a date like YYYY-MM-DD
        if not re.match(r'^\d{4}-\d{2}-\d{2}$', suffix):
            self._json(400, {'error': 'invalid date format, use YYYY-MM-DD'})
            return
        data = _backup_to_zip(suffix)
        if data is None:
            self._json(404, {'error': 'backup not found'})
            return
        self.send_response(200)
        self.send_header('Content-Type', 'application/zip')
        self.send_header('Content-Length', len(data))
        self.send_header('Content-Disposition',
                         f'attachment; filename="backup_{suffix}.zip"')
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(data)

    def _handle_nextnr(self):
        """POST /api/nextnr — geef atomair het volgende factuur-/creditnota-
        nummer uit. Body: {"reeks": "factuur"|"creditnota", "jaar": 2026}.
        Antwoord: {"jaar", "nr", "nummer"} (bv. "F2026-0012")."""
        body = self._read_body(max_len=1024)
        if body is None:
            return
        try:
            req = json.loads(body)
        except json.JSONDecodeError:
            self._json(400, {'error': 'invalid json'})
            return
        reeks = req.get('reeks') if isinstance(req, dict) else None
        jaar = req.get('jaar') if isinstance(req, dict) else None
        if reeks not in _NUMMER_REEKSEN or not isinstance(jaar, int) or not 2000 <= jaar <= 2200:
            self._json(400, {'error': 'invalid reeks/jaar'})
            return
        # Factuur-/creditnotanummers horen bij boekhouding; het M-nummer van
        # een handmatige bestelling mag productie ook trekken.
        rol = self._rol()
        if reeks in _REEKS_FINANCIEEL and rol not in ('beheer', 'boekhouding'):
            self._rol_geweigerd(rol)
            return
        try:
            resultaat = _volgend_nummer(reeks, jaar)
            _audit_write('nextnr', 'nummer_reeksen', ip=self.client_address[0],
                         reeks=reeks, nummer=resultaat['nummer'],
                         gebruiker=self._ingress_user())
            self._json(200, resultaat)
        except OSError:
            self._json(500, {'error': 'could not persist counter'})

    def _handle_commit(self):
        """POST /api/commit — schrijf meerdere data-keys atomair (ERP-plan 1.1).
        Body: {"data": {key: waarde, ...}, "versions": {key: versie, ...}}.
        Optioneel {"deltas": {key: {"upsert": [records], "delete": [ids]}}}: alleen
        de gewijzigde records van een lijst, met verplichte versie. De app gebruikt
        dat als de pagina sluit (een `keepalive`-verzoek mag niet groot zijn). De
        nieuwe stand wordt onder het slot berekend en gaat daarna door precies
        dezelfde controles als een hele key.
        Alle meegegeven versies moeten kloppen (optimistic locking), anders
        409 met de conflicterende keys en niets geschreven. Het schrijven is
        één SQLite-transactie (ERP-plan 4.1): een fout halverwege rolt
        volledig terug en laat nooit een half-toegepaste commit achter."""
        body = self._read_body()
        if body is None:
            return
        try:
            req = _json_laden_strikt(body)  # geen NaN/Infinity in de opslag
        except ValueError:
            self._json(400, {'error': 'invalid json'})
            return
        data = req.get('data') if isinstance(req, dict) else None
        versions = req.get('versions') if isinstance(req, dict) else None
        deltas = (req.get('deltas') if isinstance(req, dict) else None) or {}
        if not isinstance(data, dict) or not isinstance(deltas, dict) or not (data or deltas):
            self._json(400, {'error': 'invalid commit: data ontbreekt'})
            return
        if not isinstance(versions, dict):
            versions = {}
        for key, delta in deltas.items():
            if key in data or not _valid_key(key) or key in _SECURE_FIELDS \
                    or not isinstance(versions.get(key), str) or not _delta_vorm_ok(delta):
                self._json(400, {'error': 'invalid delta', 'key': key})
                return
        if len(data) + len(deltas) > COMMIT_MAX_KEYS:
            self._json(400, {'error': f'too many keys (max {COMMIT_MAX_KEYS})'})
            return
        rol = self._rol()
        for key in deltas:
            if not _rol_mag_key(rol, key):
                self._rol_geweigerd(rol, key)
                return
        for key, value in data.items():
            if not _valid_key(key):
                self._json(400, {'error': f'invalid key: {key}'})
                return
            if not _payload_geldig(key, value):
                self._json(422, {'error': 'invalid payload', 'key': key,
                                 'expected': _KEY_TYPES.get(key)})
                return
            if not _rol_mag_key(rol, key):
                self._rol_geweigerd(rol, key)
                return
            guard = _key_guard_fout(key, value, self._ingress_user())
            if guard:
                self._json(422, guard)
                return
        with _data_lock:
            conn = _db()
            conflicts = {}
            vorige_versies = {}
            for key in (*data, *deltas):
                current = _data_version(key)
                vorige_versies[key] = current
                expected = versions.get(key)
                if expected is not None and expected != current:
                    conflicts[key] = current
            if conflicts:
                self._json(409, {'error': 'conflict', 'conflicts': conflicts})
                return
            for key, delta in deltas.items():
                value = _pas_delta_toe(_read_json(key), delta)
                if value is None:
                    self._json(400, {'error': 'delta not supported for this key', 'key': key})
                    return
                if not _payload_geldig(key, value):
                    self._json(422, {'error': 'invalid payload', 'key': key,
                                     'expected': _KEY_TYPES.get(key)})
                    return
                guard = _key_guard_fout(key, value, self._ingress_user())
                if guard:
                    self._json(422, guard)
                    return
                data[key] = value
            for key, value in data.items():
                if not _append_only_ok(key, value):
                    self._json(422, {'error': 'append-only', 'key': key})
                    return
                lotcode_fout = _lotcode_guard_fout(key, value)
                if lotcode_fout:
                    self._json(422, lotcode_fout)
                    return
            # Sentinels vóór de transactie terugvullen: een gewijzigde
            # bestemming weigert de hele commit zonder iets half te schrijven.
            te_schrijven = {}
            for key, value in data.items():
                try:
                    te_schrijven[key] = (_unmask_secrets(key, value)
                                         if key in _SECURE_FIELDS else value)
                except SecretBestemmingGewijzigd:
                    self._json(400, {'error': 'secret_opnieuw_invoeren', 'key': key})
                    return
            # Eén databasetransactie: alles-of-niets. Een sqlite-fout rolt
            # alle keys terug (verving de twee-fasen tempfile-aanpak).
            resultaten: dict[str, tuple[str, int]] = {}
            try:
                with conn:
                    for key, value in te_schrijven.items():
                        resultaten[key] = _schrijf_key(conn, key, value)
            except sqlite3.Error:
                self._json(500, {'error': 'commit failed'})
                return
            if any(k in _SECURE_FIELDS for k in data):
                _chmod_db_bestanden()
            new_versions = {key: versie for key, (versie, _n) in resultaten.items()}
        commit_id = hashlib.sha256(repr(sorted(new_versions.items())).encode()).hexdigest()[:12]
        for key, (versie, nbytes) in resultaten.items():
            _audit_write('commit', key, ip=self.client_address[0],
                         commit=commit_id, bytes=nbytes,
                         versie_van=vorige_versies.get(key),
                         versie_naar=versie,
                         gebruiker=self._ingress_user())
        self._json(200, {'ok': True, 'versions': new_versions})

    def _handle_delta(self):
        """POST /api/delta/<key> — delta-sync per record (ERP-plan 4.3).
        Body: {"upsert": [records], "delete": [ids]}; X-Data-Version verplicht.
        Werkt alleen op array-keys waarvan elk record een id heeft (de
        rij-per-record-opslag uit 4.1). Alles wat delta niet aankan
        beantwoordt de server met 400/404 — de client valt dan stil terug op
        de volledige POST, die het laatste woord houdt. 409 blijft een echt
        versieconflict (zelfde afhandeling als bij een volledige POST)."""
        path = self.path.split('?')[0]
        idx = path.find(DELTA_PREFIX)
        key = path[idx + len(DELTA_PREFIX):].strip('/')
        if not _valid_key(key):
            self._json(400, {'error': 'invalid key'})
            return
        rol = self._rol()
        if not _rol_mag_key(rol, key):
            self._rol_geweigerd(rol, key)
            return
        # Rollenbeheer heeft extra validatie (lockout) — alleen via volledige POST.
        if key == 'gebruikers_rollen':
            self._json(400, {'error': 'delta not supported for this key'})
            return
        body = self._read_body()
        if body is None:
            return
        try:
            req = _json_laden_strikt(body)  # geen NaN/Infinity in de opslag
        except ValueError:
            self._json(400, {'error': 'invalid json'})
            return
        upserts = req.get('upsert') if isinstance(req, dict) else None
        deletes = req.get('delete') if isinstance(req, dict) else None
        if not isinstance(upserts, list) or not isinstance(deletes, list):
            self._json(400, {'error': 'invalid delta: upsert/delete ontbreekt'})
            return
        for rec in upserts:
            if not isinstance(rec, dict) or rec.get('id') is None:
                self._json(400, {'error': 'invalid delta: record zonder id'})
                return
        if any(isinstance(d, (dict, list)) or d is None for d in deletes):
            self._json(400, {'error': 'invalid delta: ongeldige delete-id'})
            return
        # Twee records met dezelfde id in één upsert leverden twee rijen op
        # (de primaire sleutel is (key, seq), niet record_id). De key stond
        # daarna met een dubbel record in de opslag, verloor permanent
        # delta-ondersteuning via de teller-check verderop, en bij een
        # append-only key was die dubbel niet meer weg te krijgen.
        upsert_ids = [_record_id_tekst(rec['id']) for rec in upserts]
        if len(set(upsert_ids)) != len(upsert_ids):
            self._json(400, {'error': 'invalid delta: dubbele id in upsert'})
            return
        if set(upsert_ids) & {_record_id_tekst(d) for d in deletes}:
            self._json(400, {'error': 'invalid delta: id in upsert én delete'})
            return
        expected = self.headers.get('X-Data-Version')
        if expected is None:
            # Zonder basisversie zijn delta-semantiek en conflictdetectie
            # niet te garanderen — volledige POST gebruiken.
            self._json(400, {'error': 'X-Data-Version required for delta'})
            return
        with _data_lock:
            conn = _db()
            rij = conn.execute('SELECT versie, soort FROM versies WHERE key=?',
                               (key,)).fetchone()
            if rij is None or rij[1] != 'array':
                # Onbekende key of geen array: client valt terug op volledige
                # POST (zelfde fallback als een oude server zonder dit endpoint).
                self._json(404, {'error': 'not found'})
                return
            if expected != rij[0]:
                self._json(409, {'error': 'conflict', 'version': rij[0]})
                return
            # Delta vereist unieke, aanwezige record-id's in de opslag.
            tellers = conn.execute(
                'SELECT COUNT(*), COUNT(record_id), COUNT(DISTINCT record_id) '
                'FROM records WHERE key=?', (key,)).fetchone()
            if tellers[0] != tellers[1] or tellers[0] != tellers[2]:
                self._json(400, {'error': 'delta not supported for this key'})
                return
            bestaand = {r[0] for r in conn.execute(
                'SELECT record_id FROM records WHERE key=?', (key,))}
            if key in _APPEND_ONLY:
                # Append-only: alleen nieuwe records; wijzigen/verwijderen
                # loopt via de volledige POST die het canonieke 422 geeft.
                if deletes or any(_record_id_tekst(rec['id']) in bestaand for rec in upserts):
                    self._json(400, {'error': 'append-only'})
                    return
            if key in _LOTCODE_KEYS:
                # Toets de stand ná deze delta, niet de delta zelf: de dubbele
                # code staat meestal al in een record dat hier niet meekomt.
                huidig_rec = [(r[0], json.loads(r[1])) for r in conn.execute(
                    'SELECT record_id, data FROM records WHERE key=? ORDER BY seq', (key,))]
                weg = {_record_id_tekst(d) for d in deletes}
                per_id = {_record_id_tekst(rec['id']): rec for rec in upserts}
                na = [per_id.pop(rid, rec) for rid, rec in huidig_rec if rid not in weg]
                na.extend(per_id.values())
                lotcode_fout = _lotcode_guard_fout(key, na, [rec for _rid, rec in huidig_rec])
                if lotcode_fout:
                    self._json(422, lotcode_fout)
                    return
            try:
                with conn:
                    for d in deletes:
                        conn.execute('DELETE FROM records WHERE key=? AND record_id=?',
                                     (key, _record_id_tekst(d)))
                    volgende_seq = conn.execute(
                        'SELECT COALESCE(MAX(seq), -1) + 1 FROM records WHERE key=?',
                        (key,)).fetchone()[0]
                    for rec in upserts:
                        rid = _record_id_tekst(rec['id'])
                        data_json = _json_compact(rec)
                        if rid in bestaand and rid not in {_record_id_tekst(d) for d in deletes}:
                            conn.execute(
                                'UPDATE records SET data=? WHERE key=? AND record_id=?',
                                (data_json, key, rid))
                        else:
                            conn.execute(
                                'INSERT INTO records(key, seq, record_id, data) '
                                'VALUES(?,?,?,?)', (key, volgende_seq, rid, data_json))
                            volgende_seq += 1
                    delen = [r[0] for r in conn.execute(
                        'SELECT data FROM records WHERE key=? ORDER BY seq', (key,))]
                    payload = ('[' + ','.join(delen) + ']').encode('utf-8')
                    nieuwe_versie = hashlib.sha256(payload).hexdigest()[:16]
                    conn.execute('UPDATE versies SET versie=? WHERE key=?',
                                 (nieuwe_versie, key))
            except sqlite3.Error:
                self._json(500, {'error': 'delta failed'})
                return
        _audit_write('delta', key, ip=self.client_address[0],
                     upserts=len(upserts), deletes=len(deletes),
                     versie_van=expected, versie_naar=nieuwe_versie,
                     gebruiker=self._ingress_user())
        self._json(200, {'ok': True, 'version': nieuwe_versie, 'records': len(delen)})

    def _handle_backup_trigger(self):
        """POST /api/backups/trigger — run an immediate manual backup."""
        # Read (and discard) body if any; None = er is al geantwoord (400/413)
        if self._read_body(max_len=256) is None:
            return
        try:
            date_str = _run_backup()
            self._json(200, {'ok': True, 'date': date_str})
        except Exception:
            self._json(500, {'error': 'backup failed'})

    def _handle_backup_restore(self):
        """POST /api/backups/restore — zet één data-key terug uit een
        serverbackup. Body: {"date": "YYYY-MM-DD", "key": "producten"}.

        Bewust één sleutel en niet de hele snapshot: wie één sleutel kwijt is
        (zoals de producten na de migratiefout van 1.12.59) wil de rest van de
        administratie — bestellingen, facturen, metingen van ná de backup —
        houden. Beheer-only (gate in do_POST). Geweigerd voor append-only
        keys (bewijs richting de NVWA/journaal wordt nooit teruggedraaid), voor
        credentials (die staan onmaskeerd in de backup) en voor server-beheerde
        keys (_NIET_TERUGZETBAAR). De schrijfweg is dezelfde als /api/data:
        schemavalidatie, key-bewaking (rollenvalidatie + lockout-guard),
        versie-hash, audit."""
        body = self._read_body(max_len=1024)
        if body is None:
            return
        try:
            verzoek = json.loads(body)
        except json.JSONDecodeError:
            self._json(400, {'error': 'invalid json'})
            return
        datum = verzoek.get('date') if isinstance(verzoek, dict) else None
        key = verzoek.get('key') if isinstance(verzoek, dict) else None
        if not isinstance(datum, str) or not re.match(r'^\d{4}-\d{2}-\d{2}$', datum):
            self._json(400, {'error': 'invalid date format, use YYYY-MM-DD'})
            return
        if not isinstance(key, str) or not _valid_key(key) or key not in _KEY_TYPES:
            self._json(400, {'error': 'invalid key'})
            return
        if key in _APPEND_ONLY or key in _SECURE_FIELDS or key in _NIET_TERUGZETBAAR:
            self._json(422, {'error': 'key not restorable', 'key': key})
            return
        bron = BACKUP_DIR / datum / f'{key}.json'
        if not (BACKUP_DIR / datum).is_dir() or not bron.is_file():
            self._json(404, {'error': 'backup not found'})
            return
        try:
            parsed = json.loads(bron.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            self._json(422, {'error': 'invalid payload', 'key': key})
            return
        if not _payload_geldig(key, parsed):
            self._json(422, {'error': 'invalid payload', 'key': key,
                             'expected': _KEY_TYPES.get(key)})
            return
        # Zelfde key-specifieke bewaking als /api/data: een oude rollentabel
        # mag de terugzettende beheerder niet buitensluiten.
        guard = _key_guard_fout(key, parsed, self._ingress_user())
        if guard:
            self._json(422, guard)
            return
        with _data_lock:
            conn = _db()
            vorige = _data_version(key)
            try:
                with conn:
                    nieuwe_versie, nbytes = _schrijf_key(conn, key, parsed)
                    if key == 'inkoop_inbox':
                        # De waterlijn hoort bij de lijst: berichten die na deze backup
                        # binnenkwamen moeten er opnieuw in kunnen komen.
                        _inbox_waterlijn_vrijgeven(conn)
            except sqlite3.Error:
                self._json(500, {'error': 'write failed'})
                return
        _audit_write('backup_restore', key, ip=self.client_address[0],
                     bytes=nbytes, versie_van=vorige, versie_naar=nieuwe_versie,
                     backup=datum, gebruiker=self._ingress_user())
        _log('backup', f'key {key} teruggezet uit backup {datum}')
        aantal = len(parsed) if isinstance(parsed, list) else None
        self._json(200, {'ok': True, 'key': key, 'date': datum,
                         'version': nieuwe_versie, 'count': aantal})

    def _serve_bijlagen_zip(self):
        """Serve a ZIP of all invoice attachments for the requested year."""
        path = self.path.split('?')[0]
        idx = path.find(DOWNLOAD_BIJLAGEN_PREFIX)
        year_str = path[idx + len(DOWNLOAD_BIJLAGEN_PREFIX):].strip('/')
        if not re.match(r'^\d{4}$', year_str):
            self._json(400, {'error': 'invalid year'})
            return

        facturen = _read_json('inkoop_facturen', [])
        if not isinstance(facturen, list):
            facturen = []

        buf = io.BytesIO()
        count = 0
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as zf:
            for f in facturen:
                datum = str(f.get('datum', ''))
                if not datum.startswith(year_str):
                    continue
                bijlage = f.get('bijlage')
                if not bijlage or not bijlage.get('bestand'):
                    continue
                bestand = bijlage['bestand']
                if not _valid_upload_filename(bestand):
                    continue
                filepath = UPLOAD_DIR / bestand
                if not filepath.exists():
                    continue
                # Build a human-readable name inside the zip
                leverancier = re.sub(r'[^\w\s-]', '', str(f.get('leverancier', ''))).strip()[:40]
                factuur_nr  = re.sub(r'[^\w\s-]', '', str(f.get('factuurnummer', ''))).strip()[:30]
                ext = bestand.rsplit('.', 1)[-1] if '.' in bestand else 'bin'
                parts = [p for p in [datum, leverancier, factuur_nr] if p]
                zip_name = '_'.join(parts) + '.' + ext
                zf.write(filepath, zip_name)
                count += 1

        if count == 0:
            self._json(200, {'ok': False, 'error': 'no_bijlagen'})
            return

        body = buf.getvalue()
        self.send_response(200)
        self.send_header('Content-Type', 'application/zip')
        self.send_header('Content-Length', len(body))
        self.send_header('Content-Disposition',
                         f'attachment; filename="bijlagen_{year_str}.zip"')
        self._add_security_headers()
        self.end_headers()
        self.wfile.write(body)

    # ── logging ────────────────────────────────────────────────────────────

    def log_message(self, format, *args):
        # Only log non-routine status codes
        if args and len(args) >= 2 and str(args[1]) not in ('200', '404', '204'):
            _log('http', f'{self.address_string()} {format % args}', level=logging.WARNING)


if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8099))
    _log('server', f'Brouwerij Admin gestart op poort {port}', data_dir=str(DATA_DIR))

    # SQLite-opslag initialiseren (schema + eenmalige JSON-migratie) vóór de
    # eerste request en vóór de achtergrondthreads starten (ERP-plan 4.1).
    _db()
    _log('server', f'SQLite-opslag gereed ({DB_NAAM}, WAL)')

    _harden_secure_files()

    # Teruggezette db-kopie of backup-JSON met versleutelde credentials:
    # ontsleutelen met het backup-wachtwoord of het sleutelbestand.
    _herstel_versleutelde_geheimen()

    # Herstel opgeslagen sessies (directe-toegangspoort) zodat een addon-herstart
    # niet uitlogt; verlopen sessies vallen bij het laden meteen af.
    _sessies_laad()

    # Threadreferenties in _threads zodat /api/health hun status kan melden.
    _threads['backup'] = threading.Thread(target=_backup_loop, daemon=True)
    _threads['backup'].start()
    _log('server', f'Backup-thread gestart (dagelijks naar {BACKUP_DIR})')

    # Start background auto-measurement thread (every 10 minutes)
    _threads['auto_metingen'] = threading.Thread(target=_auto_metingen_loop, daemon=True)
    _threads['auto_metingen'].start()
    _log('server', 'Auto-metingen-thread gestart (elke 10 minuten)')

    # Start background cold-crash thread (every minute — ramp-steps are hourly)
    _threads['cold_crash'] = threading.Thread(target=_cold_crash_loop, daemon=True)
    _threads['cold_crash'].start()
    _log('server', 'Cold-crash-thread gestart (elke minuut)')

    # Start background CO₂-carbonisatie-bewakingsthread (every minute)
    _threads['carbonatie_co2'] = threading.Thread(target=_carbonatie_co2_loop, daemon=True)
    _threads['carbonatie_co2'].start()
    _log('server', 'Carbonisatie-CO₂-bewakingsthread gestart (elke minuut)')

    # Start background vergistingsstap-melding-thread (every 5 minutes — dag-precisie)
    _threads['vergisting_stap'] = threading.Thread(target=_vergisting_stap_loop, daemon=True)
    _threads['vergisting_stap'].start()
    _log('server', 'Vergistingsstap-melding-thread gestart (elke 5 minuten)')

    # Start background tanktemperatuur-bewakingsthread (elke 5 minuten)
    _threads['tank_bewaking'] = threading.Thread(target=_tank_bewaking_loop, daemon=True)
    _threads['tank_bewaking'].start()
    _log('server', 'Tanktemperatuur-bewakingsthread gestart (elke 5 minuten)')

    # Start background sluitcontrole-herinnering-thread (CCP 2, elke 2 minuten)
    _threads['sluitcontrole'] = threading.Thread(target=_sluitcontrole_loop, daemon=True)
    _threads['sluitcontrole'].start()
    _log('server', 'Sluitcontrole-herinnering-thread gestart (elke 2 minuten)')

    # Nieuwe webshoporders opmerken + HA-melding (interval uit de instellingen)
    _threads['wc_orders'] = threading.Thread(target=_wc_orders_loop, daemon=True)
    _threads['wc_orders'].start()
    _log('server', 'WooCommerce-ordercontrole-thread gestart (interval uit woocommerce_creds.importInterval)')

    # Website-telemetrie: elk uur brouwerijcijfers naar de plugin Craftery
    # Brouwerij op de webshop. Standaard uit; de tick doet dan niets.
    _threads['website'] = threading.Thread(target=_website_loop, daemon=True)
    _threads['website'].start()

    # Facturen per e-mail: het postvak (IMAP) controleren op PDF-facturen die
    # de brouwer heeft doorgestuurd. Standaard uit; de tick doet dan niets.
    _threads['inbox'] = threading.Thread(target=_inbox_loop, daemon=True)
    _threads['inbox'].start()
    _log('server', 'Postvak-thread gestart (interval uit imap_creds.interval)')

    # Directe-toegangspoort met HA-login (sessiecookie). Alleen bereikbaar
    # van buitenaf wanneer de gebruiker de poort bewust publiceert in de
    # addon-netwerkconfig (config.yaml ports: null = uit). Met de
    # addon-optie `ssl: true` draait de poort HTTPS met certificaten uit
    # /ssl (eigen domein via de Let's Encrypt-/DuckDNS-addon); faalt het
    # certificaat, dan start de poort NIET (nooit stil onversleuteld).
    opties = _addon_opties()
    direct_ctx = None
    direct_ok = True
    if opties.get('ssl'):
        certfile = str(opties.get('certfile') or 'fullchain.pem')
        keyfile = str(opties.get('keyfile') or 'privkey.pem')
        direct_ctx = _ssl_context(certfile, keyfile)
        if direct_ctx is None:
            direct_ok = False
            _log('server', f'Directe-toegangspoort NIET gestart: ssl aan maar '
                           f'certificaat onbruikbaar (zie ssl-log)', level=logging.ERROR)
    if direct_ok:
        direct_server = BrouwerijServer(('0.0.0.0', DIRECT_PORT), BrouwerijHandler)
        direct_server.brewadmin_direct = True
        if direct_ctx is not None:
            # Handshake per verbinding in de worker (zie BrouwerijServer);
            # _ssl_reload_loop herlaadt ditzelfde context-object.
            direct_server.tls_context = direct_ctx
            direct_server.brewadmin_ssl = True
            _threads['ssl_reload'] = threading.Thread(
                target=_ssl_reload_loop,
                args=(direct_ctx, str(opties.get('certfile') or 'fullchain.pem'),
                      str(opties.get('keyfile') or 'privkey.pem')),
                daemon=True)
            _threads['ssl_reload'].start()
        _threads['direct_poort'] = threading.Thread(target=direct_server.serve_forever, daemon=True)
        _threads['direct_poort'].start()
        _threads['sessies'] = threading.Thread(target=_sessie_controle_loop, daemon=True)
        _threads['sessies'].start()
        _log('server', f'Directe-toegangspoort gestart op {DIRECT_PORT} '
                       f'({"HTTPS" if direct_ctx else "HTTP"}, HA-login vereist)')

    # ThreadingHTTPServer: één trage upstream-call (Claude 90s, Brewfather 30s,
    # SMTP 30s) mag niet alle andere requests — UI laden, data-saves — blokkeren.
    server = BrouwerijServer(('0.0.0.0', port), BrouwerijHandler)
    server.serve_forever()
