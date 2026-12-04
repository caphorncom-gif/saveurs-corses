'use client'

import { useState } from 'react'

export type Message = {
  id: string
  nom: string
  email: string
  telephone: string
  sujet: string
  message: string
  recuLe: string
  envoi: string
  erreur: string
  traite: boolean
}

/** « 4 déc. à 14:45 » */
function quand(iso: string) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('fr-FR', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    timeZone: 'Europe/Paris',
  }).replace(',', ' à')
}

export default function MessagesPanel({
  code, messages, onRecharger,
}: {
  code: string
  messages: Message[] | null
  onRecharger: () => void
}) {
  const [enCours, setEnCours] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [ouvert, setOuvert] = useState<string | null>(null)

  const appeler = async (id: string, methode: 'PATCH' | 'DELETE', corps?: unknown) => {
    setEnCours(id)
    setErreur(null)
    try {
      const res = await fetch(`/api/admin/messages/${id}`, {
        method: methode,
        headers: { 'Content-Type': 'application/json', 'x-admin-code': encodeURIComponent(code) },
        ...(corps ? { body: JSON.stringify(corps) } : {}),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        setErreur(`Erreur : ${data.error ?? res.status}`)
      } else onRecharger()
    } catch {
      setErreur('Erreur réseau — réessayez.')
    }
    setEnCours(null)
  }

  const supprimer = (m: Message) => {
    if (!window.confirm(`Supprimer définitivement le message de ${m.nom || 'ce visiteur'} ?`)) return
    appeler(m.id, 'DELETE')
  }

  if (messages === null) return <p style={{ color: 'var(--brun-doux)' }}>Chargement…</p>

  const aTraiter = messages.filter(m => !m.traite)
  const traites = messages.filter(m => m.traite)
  const echecs = messages.filter(m => m.envoi === 'Échec')

  const carte = (m: Message) => {
    const deplie = ouvert === m.id
    return (
      <div key={m.id} style={{
        background: m.traite ? 'transparent' : '#fff',
        border: m.envoi === 'Échec'
          ? '1px solid rgba(179,57,47,.45)'
          : m.traite ? '1px dashed rgba(43,28,14,.2)' : '1px solid rgba(43,28,14,.12)',
        borderRadius: '10px', padding: '12px 14px',
        opacity: m.traite ? .62 : 1,
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
          <button
            onClick={() => setOuvert(deplie ? null : m.id)}
            aria-expanded={deplie}
            style={{
              flex: 1, minWidth: 0, textAlign: 'left', cursor: 'pointer',
              background: 'none', border: 'none', padding: 0, font: 'inherit', color: 'inherit',
            }}
          >
            <p style={{ fontWeight: 700, fontSize: '15px' }}>
              {m.sujet || '(sans sujet)'}
              {m.envoi === 'Échec' && (
                <span style={{ color: '#b3392f', fontWeight: 800, fontSize: '12px', marginLeft: '8px' }}>
                  ⚠ email non parti
                </span>
              )}
            </p>
            <p style={{ fontSize: '13px', color: 'var(--brun-doux)' }}>
              {m.nom || '—'} · {quand(m.recuLe)} {deplie ? '▴' : '▾'}
            </p>
          </button>
          <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
            <button
              onClick={() => appeler(m.id, 'PATCH', { traite: !m.traite })}
              disabled={enCours === m.id}
              aria-label={m.traite ? 'Remettre à traiter' : 'Marquer comme traité'}
              title={m.traite ? 'Remettre à traiter' : 'Marquer comme traité'}
              style={{
                width: '38px', height: '38px', borderRadius: '10px', cursor: 'pointer',
                border: m.traite ? '1px solid rgba(43,28,14,.2)' : '1px solid rgba(43,28,14,.25)',
                background: m.traite ? 'transparent' : 'rgba(43,120,60,.08)',
                color: m.traite ? 'var(--brun-doux)' : '#2f7a3f',
                fontSize: '16px', opacity: enCours === m.id ? .4 : 1,
              }}
            >{m.traite ? '↺' : '✓'}</button>
            <button
              onClick={() => supprimer(m)}
              disabled={enCours === m.id}
              aria-label="Supprimer le message"
              title="Supprimer (spam)"
              style={{
                width: '38px', height: '38px', borderRadius: '10px', cursor: 'pointer',
                border: '1px solid rgba(179,57,47,.35)', background: 'rgba(179,57,47,.07)',
                color: '#b3392f', fontSize: '17px', opacity: enCours === m.id ? .4 : 1,
              }}
            >✕</button>
          </div>
        </div>

        {deplie && (
          <div style={{ marginTop: '12px', borderTop: '1px solid rgba(43,28,14,.12)', paddingTop: '12px' }}>
            <p style={{ whiteSpace: 'pre-wrap', fontSize: '14.5px', lineHeight: 1.55, marginBottom: '14px' }}>
              {m.message || '(message vide)'}
            </p>
            {m.erreur && (
              <p style={{ fontSize: '12.5px', color: '#b3392f', marginBottom: '12px' }}>
                Échec de l’envoi par email : {m.erreur}
              </p>
            )}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {m.email && (
                <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re : ${m.sujet}`)}`}
                  className="btn btn-rouge" style={{ flex: '1 1 140px', textAlign: 'center' }}>
                  Répondre par mail
                </a>
              )}
              {m.telephone && (
                <a href={`tel:${m.telephone.replace(/\s/g, '')}`}
                  className="btn btn-ghost-clair" style={{ flex: '1 1 110px', textAlign: 'center' }}>
                  {m.telephone}
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {echecs.length > 0 && (
        <div style={{
          background: 'rgba(179,57,47,.08)', border: '1px solid rgba(179,57,47,.35)',
          borderRadius: '12px', padding: '14px 16px', marginBottom: '20px',
        }}>
          <p style={{ fontWeight: 800, fontSize: '14px', color: '#b3392f', marginBottom: '4px' }}>
            {echecs.length === 1
              ? '1 message n’a pas pu être envoyé par email'
              : `${echecs.length} messages n’ont pas pu être envoyés par email`}
          </p>
          <p style={{ fontSize: '13px', color: 'var(--brun-doux)' }}>
            Ils sont bien enregistrés ici, rien n’est perdu — mais prévenez Kévin, l’envoi est en panne.
          </p>
        </div>
      )}

      {erreur && <p style={{ fontSize: '13px', color: '#b3392f', marginBottom: '12px' }}>{erreur}</p>}

      <h2 className="serif" style={{ fontSize: '18px', fontWeight: 640, marginBottom: '12px' }}>
        À traiter ({aTraiter.length})
      </h2>
      {aTraiter.length === 0 && (
        <p style={{ color: 'var(--brun-doux)', marginBottom: '28px' }}>Aucun message en attente.</p>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '32px' }}>
        {aTraiter.map(carte)}
      </div>

      {traites.length > 0 && (
        <>
          <h2 className="serif" style={{ fontSize: '16px', fontWeight: 640, marginBottom: '10px', color: 'var(--brun-doux)' }}>
            Traités ({traites.length})
          </h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {traites.map(carte)}
          </div>
        </>
      )}
    </>
  )
}
