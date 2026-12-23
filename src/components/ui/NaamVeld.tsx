import React from 'react'

/**
 * Een naam die ook een sleutel is (type, kostensoort): typen verandert alleen
 * het veld, bewaren gebeurt één keer bij Enter of het verlaten van het veld.
 * Geeft `onBewaar` `false` terug, dan komt de oude naam weer in beeld.
 */
const NaamVeld: React.FC<{
  waarde: string
  onBewaar: (nieuw: string) => boolean | void
  label: string
  vast?: boolean
  title?: string
  cls?: string
}> = ({ waarde, onBewaar, label, vast = false, title, cls = '' }) => {
  const [v, setV] = React.useState(waarde)
  React.useEffect(() => { setV(waarde) }, [waarde])
  const bewaar = () => {
    const n = v.trim()
    if (!n || n === waarde || onBewaar(n) === false) setV(waarde)
  }
  return (
    <input type="text" aria-label={label} title={title} value={v} readOnly={vast}
      onChange={e => setV(e.target.value)}
      onBlur={bewaar}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setV(waarde)
      }}
      className={`flex-1 min-w-0 border rounded px-2 py-1.5 text-sm t-input ${vast ? 'bg-gray-50 text-gray-600' : ''} ${cls}`} />
  )
}

export default NaamVeld
