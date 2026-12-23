import React from 'react'
import { t } from '../../i18n'
import Btn from './Btn'

/**
 * De laatste foutgrens, om de hele app. `PageErrorBoundary` (App.tsx) vangt een
 * fout in een pagina; een fout in App zelf (de tellingen, de schil) liet een wit
 * scherm achter zonder uitleg en zonder weg terug.
 */
class AppFout extends React.Component<{ children: React.ReactNode }, { fout: string | null }> {
  state = { fout: null as string | null }
  static getDerivedStateFromError(e: unknown) { return { fout: (e as Error)?.message || String(e) } }
  render() {
    if (this.state.fout === null) return this.props.children
    return (
      <main role="alert" className="max-w-lg mx-auto mt-16 px-5">
        <h1 className="text-2xl font-bold text-gray-800">{t('app_fout_titel')}</h1>
        <p className="mt-2 text-base text-gray-700">{t('app_fout_tekst')}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Btn onClick={() => window.location.reload()}>{t('app_fout_herladen')}</Btn>
          {/* Naar het beginscherm: een fout die bij één pagina hoort is daar weg. */}
          <Btn v="secondary" onClick={() => { window.location.hash = ''; window.location.reload() }}>{t('app_fout_start')}</Btn>
        </div>
        <p className="mt-6 text-xs text-gray-600 font-mono break-words">{this.state.fout}</p>
      </main>
    )
  }
}

export default AppFout
