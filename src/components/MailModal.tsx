/**
 * MailModal.tsx
 * Generieke modal voor het versturen van een e-mail via de SMTP-server.
 * - Mailbody wordt automatisch verpakt in een HTML-template met het brouwerij-
 *   logo (CID-inline) bovenaan en een signature met brouwerijgegevens.
 * - De gebruiker bewerkt alleen de platte tekst; de HTML-versie wordt ernaast
 *   getoond als preview en als `html`-alternative meegestuurd.
 * - Optionele PDF-bijlagen worden ongewijzigd doorgegeven.
 */
import React from 'react'
import Modal from './ui/Modal'
import Btn from './ui/Btn'
import { MailAttachment } from '../utils/api'
import { buildMailHtml, MailBrewery } from '../utils/mailTemplate'
import { MailKnop } from '../utils/levering'
import { verzendMail, logoAlsInline, LOGO_CID, MailFout, MollieMailContext } from '../utils/mailVerzenden'
import { WHATSAPP_CID, WHATSAPP_LOGO_PNG } from '../utils/whatsappLogo'
import { mailUitnodiging } from '../utils/mailUitnodiging'
import { t } from '../i18n'

export type { MollieMailContext }

interface Props {
  title: string
  initialTo: string
  initialSubject: string
  initialText: string
  attachments?: MailAttachment[]
  /** Brouwerijgegevens voor de signature in de HTML-mailbody. */
  brewery?: MailBrewery
  /** Brouwerijlogo als data:-URI (factuur- of app-logo). */
  logoDataUri?: string | null
  replyTo?: string
  smtpReady: boolean
  /** Optionele Mollie-betaalcontext; als aanwezig verschijnt een checkbox
   *  "betaallink toevoegen" die vóór verzenden een Mollie-betaling aanmaakt. */
  mollie?: MollieMailContext | null
  /** Bouwt de bijlagen opnieuw met de Mollie-betaallink erin verwerkt (QR +
   *  link op de factuur-PDF). Alleen aangeroepen als er een betaallink is
   *  aangemaakt; faalt dit, dan wordt de oorspronkelijke PDF verstuurd. */
  regenerateAttachments?: (payUrl: string) => Promise<MailAttachment[] | null>
  /** Knoppen naar pagina's van de klant (afhaalmoment kiezen, "Bekijk je
   *  bestelling"): in de HTML knoppen, in de platte tekst per knop
   *  `textLine` + de kale link eronder. */
  linkButtons?: MailKnop[] | null
  /** Begint de uitnodiging onder de mail aangevinkt (standaard ja; een
   *  betalingsherinnering geeft `false`). Alleen zichtbaar als er een link is
   *  ingesteld (`brewery.mail_uitnodiging`, utils/mailUitnodiging.ts). */
  uitnodiging?: boolean
  onClose: () => void
  /** Aangeroepen na succesvol verzenden, met het werkelijk gebruikte
   *  ontvanger-adres (zoals in de modal bewerkt) — zodat de aanroeper het
   *  juiste adres logt en niet het oorspronkelijke klant-adres. */
  onSent?: (to: string) => void
}

export default function MailModal({
  title, initialTo, initialSubject, initialText, attachments,
  brewery, logoDataUri, replyTo, smtpReady, mollie, regenerateAttachments, linkButtons, uitnodiging = true, onClose, onSent,
}: Props) {
  const [to, setTo] = React.useState(initialTo || '')
  const [subject, setSubject] = React.useState(initialSubject || '')
  const [text, setText] = React.useState(initialText || '')
  const [showPreview, setShowPreview] = React.useState(true)
  const [sending, setSending] = React.useState(false)
  const [status, setStatus] = React.useState<{type:'ok'|'err', msg:string} | null>(null)
  const [addMollie, setAddMollie] = React.useState(true)
  const [metUitnodiging, setMetUitnodiging] = React.useState(uitnodiging)
  const uitnodigingInst = React.useMemo(() => mailUitnodiging(brewery), [brewery])
  // Een in deze modal al aangemaakte link: een tweede druk op "verzenden" na
  // een mislukte SMTP-poging gebruikt hem opnieuw i.p.v. een nieuwe te maken.
  const aangemaakteLink = React.useRef('')

  // Betaallink alleen mogelijk als er een geldige redirect-URL is (Mollie
  // vereist die). Zonder URL blijft de checkbox uitgeschakeld met een hint.
  const mollieRedirectOk = !!mollie?.redirectUrl
  const wantMollie = !!mollie && addMollie && mollieRedirectOk

  // Logo wordt — indien aanwezig — als CID-inline attachment meegestuurd zodat
  // het in elk mailclient (Gmail, Outlook, Apple Mail) wordt gerenderd.
  const inlineLogo = React.useMemo(() => logoAlsInline(logoDataUri), [logoDataUri])

  // Voor de preview tonen we de betaalknop met een dummy-link (#); de echte
  // Mollie-checkout-URL wordt pas bij het verzenden aangemaakt.
  const htmlBody = React.useMemo(
    () => buildMailHtml(text, brewery || {}, {
      logoCid: inlineLogo ? LOGO_CID : undefined,
      linkButtons: linkButtons || undefined,
      payButton: wantMollie ? {url: '#', label: t('mollie_pay_button')} : undefined,
      uitnodiging: metUitnodiging ? uitnodigingInst : null,
      whatsappCid: metUitnodiging && uitnodigingInst?.whatsapp ? WHATSAPP_CID : undefined,
    }),
    [text, brewery, inlineLogo, wantMollie, linkButtons, metUitnodiging, uitnodigingInst],
  )
  // Voor de iframe-preview gebruiken we een variant met data:-URI logo, omdat
  // `cid:`-verwijzingen in een browser-iframe niet werken.
  const previewHtml = React.useMemo(() => {
    const metWhatsapp = htmlBody.replace(new RegExp(`cid:${WHATSAPP_CID}`, 'g'), WHATSAPP_LOGO_PNG)
    if (!logoDataUri || !inlineLogo) return metWhatsapp
    return metWhatsapp.replace(
      new RegExp(`cid:${LOGO_CID}`, 'g'),
      logoDataUri,
    )
  }, [htmlBody, logoDataUri, inlineLogo])

  const inputCls = 'border border-gray-300 rounded px-3 py-2 text-sm w-full t-input'

  // Het verzenden zelf (betaallink, HTML, bijlagen) is gedeeld met de
  // automatische mails: utils/mailVerzenden.ts.
  const send = async () => {
    if (!to.trim()) { setStatus({type:'err', msg: t('mail_no_recipient')}); return }
    if (!subject.trim()) { setStatus({type:'err', msg: t('mail_no_subject')}); return }
    setSending(true); setStatus(null)
    try {
      await verzendMail({
        to, subject, text, attachments, linkButtons, regenerateAttachments,
        uitnodiging: metUitnodiging,
        mollie: wantMollie && mollie ? {
          ...mollie,
          bestaandeLink: mollie.bestaandeLink || (aangemaakteLink.current ? {url: aangemaakteLink.current} : null),
          onLinkAangemaakt: (l) => { aangemaakteLink.current = l.url; mollie.onLinkAangemaakt?.(l) },
        } : null,
      }, {brewery, logoDataUri, replyTo})
      setStatus({type:'ok', msg: t('mail_send_success')})
      if (onSent) onSent(to.trim())
      setTimeout(() => onClose(), 1200)
    } catch (e: any) {
      const betaallink = e instanceof MailFout && e.stap === 'betaallink'
      setStatus({type:'err', msg: `${t(betaallink ? 'mollie_link_failed' : 'mail_send_failed')}: ${e?.message || ''}`})
    }
    setSending(false)
  }

  return (
    <Modal title={title} onClose={onClose} wide>
      {!smtpReady && (
        <div className="mb-4 px-3 py-2 rounded bg-orange-50 border border-orange-200 text-sm text-orange-800">
          {t('mail_no_smtp')}
        </div>
      )}

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">{t('mail_to')}</label>
          <input aria-label={t('mail_to')} type="text" value={to} onChange={e => setTo(e.target.value)} className={inputCls}
            placeholder="naam@example.com" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">{t('mail_subject')}</label>
          <input aria-label={t('mail_subject')} type="text" value={subject} onChange={e => setSubject(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className="block text-xs font-semibold text-gray-500 mb-1">{t('mail_body')}</label>
          <textarea aria-label={t('mail_body')} value={text} onChange={e => setText(e.target.value)} rows={8}
            className={inputCls + ' font-mono'} />
        </div>

        {attachments && attachments.length > 0 && (
          <div className="text-xs text-gray-500">
            <span className="font-semibold">{t('mail_attachments')}: </span>
            {attachments.map(a => a.filename).join(', ')}
          </div>
        )}

        {mollie && (
          <label
            className={`flex items-start gap-2 text-sm rounded px-3 py-2 border ${
              mollieRedirectOk
                ? 'border-gray-200 bg-gray-50 cursor-pointer'
                : 'border-orange-200 bg-orange-50 cursor-not-allowed'}`}
            title={mollieRedirectOk ? '' : t('mollie_no_redirect')}
          >
            <input
              type="checkbox"
              className="t-checkbox mt-0.5"
              checked={wantMollie}
              disabled={!mollieRedirectOk}
              onChange={e => setAddMollie(e.target.checked)}
            />
            <span>
              <span className="font-medium text-gray-700">{t('mollie_add_link')}</span>
              <span className="block text-xs text-gray-500">
                {mollieRedirectOk ? t('mollie_add_link_hint') : t('mollie_no_redirect')}
              </span>
            </span>
          </label>
        )}

        {uitnodigingInst && (
          <label className="flex items-start gap-2 text-sm rounded px-3 py-2 border border-gray-200 bg-gray-50 cursor-pointer">
            <input
              type="checkbox"
              className="t-checkbox mt-0.5"
              checked={metUitnodiging}
              onChange={e => setMetUitnodiging(e.target.checked)}
            />
            <span className="min-w-0">
              <span className="font-medium text-gray-700">{t('mail_uitnodiging_meesturen')}</span>
              <span className="block text-xs text-gray-500 break-words">{uitnodigingInst.tekst}</span>
            </span>
          </label>
        )}

        <div>
          <button
            type="button"
            onClick={() => setShowPreview(s => !s)}
            className="text-xs font-medium text-gray-500 hover:text-gray-700 underline"
          >
            {showPreview ? t('mail_hide_preview') : t('mail_show_preview')}
          </button>
          {showPreview && (
            <iframe
              title={t('mail_show_preview')}
              sandbox=""
              srcDoc={previewHtml}
              className="mt-2 w-full h-96 border border-gray-200 rounded bg-white"
            />
          )}
        </div>

        {status && (
          <div className={`text-sm font-medium ${status.type === 'ok' ? 'text-green-600' : 'text-red-600'}`}>
            {status.msg}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gray-100">
          <Btn onClick={send} disabled={sending || !smtpReady || status?.type === 'ok'}>
            {sending ? t('mail_sending') : t('mail_send_btn')}
          </Btn>
          <Btn v="secondary" onClick={onClose} disabled={sending}>{t('btn_cancel')}</Btn>
        </div>
      </div>
    </Modal>
  )
}
