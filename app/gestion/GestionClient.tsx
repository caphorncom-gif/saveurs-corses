'use client'

import { useCallback, useEffect, useState } from 'react'
import MessagesPanel, { type Message } from './MessagesPanel'

type Expo = {
  id: string
  nom: string
  detail: string
  debut: string
  fin: string | null
  type: string
  visible: boolean
}

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

function formatDate(iso: string) {
  if (!iso) return ''
  const j = parseInt(iso.slice(8, 10), 10)
  return `${j} ${MOIS[parseInt(iso.slice(5, 7), 10) - 1]}`
}

function plage(e: Expo) {
  if (!e.fin || e.fin === e.debut) return formatDate(e.debut)
  return `${formatDate(e.debut)} → ${formatDate(e.fin)}`
}

const vide = { nom: '', detail: '', debut: '', fin: '', type: 'Marché' }

export default function GestionClient() {
  const [code, setCode] = useState('')
  const [codeVisible, setCodeVisible] = useState(false)
  const [codeValide, setCodeValide] = useState<string | null>(null)
  const [erreurEntree, setErreurEntree] = useState<string | null>(null)
  const [expos, setExpos] = useState<Expo[] | null>(null)
  const [form, setForm] = useState(vide)
  const [enEdition, setEnEdition] = useState<Expo | null>(null)
  const [duplicationDe, setDuplicationDe] = useState<string | null>(null)
  const [statut, setStatut] = useState<'repos' | 'envoi' | 'erreur'>('repos')
  const [suppressionEnCours, setSuppressionEnCours] = useState<string | null>(null)
  const [onglet, setOnglet] = useState<'agenda' | 'messages'>('agenda')
  const [messages, setMessages] = useState<Message[] | null>(null)

  /** Messages du formulaire de contact. Silencieux en cas d'échec : l'agenda doit rester utilisable. */
  const chargerMessages = useCallback(async (c: string) => {
    try {
      const res = await fetch('/api/admin/messages', { headers: { 'x-admin-code': encodeURIComponent(c) } })
      if (res.ok) setMessages((await res.json()).messages)
    } catch { /* réseau : on laisse l'écran en chargement */ }
  }, [])

  const charger = useCallback(async (c: string) => {
    let res: Response
    try {
      res = await fetch('/api/admin/expos', { headers: { 'x-admin-code': encodeURIComponent(c) } })
    } catch {
      setErreurEntree('Erreur réseau — vérifiez la connexion et réessayez.')
      return
    }
    if (res.status === 401) {
      localStorage.removeItem('sc-code')
      setCodeValide(null)
      setErreurEntree('Code incorrect, réessayez.')
      return
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}))
      setErreurEntree(`Erreur serveur : ${data.error ?? res.status}. Prévenez Kévin.`)
      setStatut('erreur')
      return
    }
    const data = await res.json()
    setExpos(data.expos)
    setCodeValide(c)
    setErreurEntree(null)
    localStorage.setItem('sc-code', c)
    chargerMessages(c)
  }, [chargerMessages])

  useEffect(() => {
    const c = localStorage.getItem('sc-code')
    if (!c) return
    const t = setTimeout(() => charger(c), 0)
    return () => clearTimeout(t)
  }, [charger])

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!codeValide) return
    setStatut('envoi')
    const res = await fetch(enEdition ? `/api/admin/expos/${enEdition.id}` : '/api/admin/expos', {
      method: enEdition ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json', 'x-admin-code': encodeURIComponent(codeValide) },
      body: JSON.stringify({ ...form, fin: form.fin || null }),
    })
    if (res.ok) {
      setForm(vide)
      setEnEdition(null)
      setDuplicationDe(null)
      setStatut('repos')
      charger(codeValide)
    } else setStatut('erreur')
  }

  const modifier = (expo: Expo) => {
    setEnEdition(expo)
    setDuplicationDe(null)
    setForm({ nom: expo.nom, detail: expo.detail, debut: expo.debut, fin: expo.fin ?? '', type: expo.type })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  /** Reprend le nom, le lieu et le type d'une date existante ; les dates restent à saisir. */
  const dupliquer = (expo: Expo) => {
    setEnEdition(null)
    setDuplicationDe(expo.nom)
    setForm({ nom: expo.nom, detail: expo.detail, debut: '', fin: '', type: expo.type })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const annulerEdition = () => {
    setEnEdition(null)
    setDuplicationDe(null)
    setForm(vide)
    setStatut('repos')
  }

  const supprimer = async (expo: Expo) => {
    if (!codeValide) return
    if (!window.confirm(`Supprimer « ${expo.nom} » (${plage(expo)}) ?`)) return
    setSuppressionEnCours(expo.id)
    const res = await fetch(`/api/admin/expos/${expo.id}`, {
      method: 'DELETE',
      headers: { 'x-admin-code': encodeURIComponent(codeValide) },
    })
    setSuppressionEnCours(null)
    if (res.ok) charger(codeValide)
    else setStatut('erreur')
  }

  const aujourdhui = new Date().toISOString().slice(0, 10)
  const aTraiter = (messages ?? []).filter(m => !m.traite).length

  // ------- Écran code d'accès -------
  if (!codeValide) {
    return (
      <section style={{ background: 'var(--ardoise)', minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
        <form
          onSubmit={e => { e.preventDefault(); setErreurEntree(null); charger(code.trim()) }}
          style={{ width: '100%', maxWidth: '360px', textAlign: 'center', color: 'var(--creme)' }}
        >
          <img src="/images/logo.png" alt="" width={72} height={72} style={{ margin: '0 auto 16px', objectFit: 'contain' }} />
          <h1 className="serif" style={{ fontSize: '26px', fontWeight: 600, marginBottom: '6px' }}>Gestion de l’agenda</h1>
          <p style={{ fontSize: '14px', color: 'rgba(246,238,222,.6)', marginBottom: '24px' }}>Espace réservé — Saveurs Corses</p>
          <div style={{ position: 'relative', marginBottom: '12px' }}>
            <input
              type={codeVisible ? 'text' : 'password'}
              placeholder="Code d’accès"
              value={code}
              onChange={e => setCode(e.target.value)}
              className="champ"
              style={{ textAlign: 'center', fontSize: '18px', letterSpacing: '.25em', paddingRight: '52px' }}
              autoFocus
            />
            <button
              type="button"
              onClick={() => setCodeVisible(v => !v)}
              aria-label={codeVisible ? 'Masquer le code' : 'Afficher le code'}
              style={{
                position: 'absolute', right: '6px', top: '50%', transform: 'translateY(-50%)',
                width: '42px', height: '42px', borderRadius: '8px', cursor: 'pointer',
                background: 'none', border: 'none', fontSize: '20px',
                opacity: codeVisible ? 1 : .55,
              }}
            >{codeVisible ? '🙈' : '👁️'}</button>
          </div>
          {erreurEntree && <p style={{ fontSize: '13px', color: '#f0958b', marginBottom: '12px' }}>{erreurEntree}</p>}
          <button type="submit" className="btn btn-rouge" style={{ width: '100%' }}>Entrer</button>
          <p style={{ fontSize: '12px', color: 'rgba(246,238,222,.4)', marginTop: '16px' }}>
            Le code est mémorisé sur cet appareil après la première connexion.
          </p>
        </form>
      </section>
    )
  }

  // ------- Écran gestion -------
  const aVenir = (expos ?? []).filter(e => (e.fin ?? e.debut) >= aujourdhui)
  const passees = (expos ?? []).filter(e => (e.fin ?? e.debut) < aujourdhui)

  return (
    <section style={{ background: 'var(--creme)', minHeight: '80vh', paddingBottom: '64px' }}>
      <div style={{ maxWidth: '560px', margin: '0 auto', padding: '28px 18px 0' }}>
        <h1 className="serif" style={{ fontSize: '26px', fontWeight: 640, marginBottom: '4px' }}>
          {onglet === 'agenda' ? 'Agenda des expositions' : 'Messages reçus'}
        </h1>
        <p style={{ fontSize: '14px', color: 'var(--brun-doux)', marginBottom: '18px' }}>
          {onglet === 'agenda'
            ? 'Les dates ajoutées ici apparaissent immédiatement sur le site.'
            : 'Tout message envoyé depuis le site est enregistré ici, même si l’email n’arrive pas.'}
        </p>

        {/* Onglets */}
        <div style={{ display: 'flex', gap: '8px', marginBottom: '26px' }}>
          {([['agenda', 'Agenda'], ['messages', 'Messages']] as const).map(([cle, libelle]) => (
            <button key={cle} type="button" onClick={() => setOnglet(cle)} style={{
              flex: 1, padding: '11px 0', borderRadius: '999px', cursor: 'pointer',
              fontSize: '12px', fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase',
              border: onglet === cle ? '2px solid var(--rouge)' : '1px solid rgba(43,28,14,.25)',
              background: onglet === cle ? 'rgba(156,33,33,.08)' : 'transparent',
              color: onglet === cle ? 'var(--rouge)' : 'var(--brun-doux)',
            }}>
              {libelle}
              {cle === 'messages' && aTraiter > 0 && (
                <span style={{
                  display: 'inline-block', marginLeft: '7px', minWidth: '19px', padding: '0 5px',
                  borderRadius: '999px', background: 'var(--rouge)', color: 'var(--creme)',
                  fontSize: '11px', lineHeight: '19px', letterSpacing: 0,
                }}>{aTraiter}</span>
              )}
            </button>
          ))}
        </div>

        {/* ===== Onglet Messages ===== */}
        {onglet === 'messages' && codeValide && (
          <MessagesPanel code={codeValide} messages={messages} onRecharger={() => chargerMessages(codeValide)} />
        )}

        {/* ===== Onglet Agenda ===== */}
        {onglet === 'agenda' && (<>

        {/* Formulaire d'ajout / modification */}
        <form onSubmit={soumettre} style={{
          background: '#fdf8ee',
          border: enEdition || duplicationDe ? '2px solid var(--rouge)' : '1px solid rgba(43,28,14,.12)',
          borderRadius: '14px',
          padding: '20px 18px', marginBottom: '32px',
          display: 'flex', flexDirection: 'column', gap: '10px',
        }}>
          <h2 className="serif" style={{ fontSize: '18px', fontWeight: 640 }}>
            {enEdition ? `Modifier « ${enEdition.nom} »` : duplicationDe ? `Nouvelle date — copie de « ${duplicationDe} »` : 'Ajouter une date'}
          </h2>
          {duplicationDe && (
            <p style={{ fontSize: '13px', color: 'var(--brun-doux)', marginTop: '-4px' }}>
              Indiquez simplement les nouvelles dates ci-dessous.
            </p>
          )}
          <input type="text" placeholder="Nom (ex. Marché de Compiègne)" required value={form.nom}
            onChange={e => setForm({ ...form, nom: e.target.value })}
            className="champ champ-clair" />
          <input type="text" placeholder="Lieu / précision (ex. Centre-ville)" value={form.detail}
            onChange={e => setForm({ ...form, detail: e.target.value })}
            className="champ champ-clair" />
          <div style={{ display: 'flex', gap: '10px' }}>
            <label style={{ flex: 1, minWidth: 0, fontSize: '12px', color: 'var(--brun-doux)', fontWeight: 700 }}>
              Du
              <input type="date" required value={form.debut}
                onChange={e => setForm({ ...form, debut: e.target.value })}
                className="champ champ-clair" style={{ marginTop: '4px', minWidth: 0 }} />
            </label>
            <label style={{ flex: 1, minWidth: 0, fontSize: '12px', color: 'var(--brun-doux)', fontWeight: 700 }}>
              Au (facultatif)
              <input type="date" value={form.fin} min={form.debut}
                onChange={e => setForm({ ...form, fin: e.target.value })}
                className="champ champ-clair" style={{ marginTop: '4px', minWidth: 0 }} />
            </label>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            {['Marché', 'Exposition', 'Salon'].map(t => (
              <button key={t} type="button" onClick={() => setForm({ ...form, type: t })} style={{
                flex: 1, padding: '10px 0', borderRadius: '999px', cursor: 'pointer',
                fontSize: '12px', fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase',
                border: form.type === t ? '2px solid var(--rouge)' : '1px solid rgba(43,28,14,.25)',
                background: form.type === t ? 'rgba(156,33,33,.08)' : 'transparent',
                color: form.type === t ? 'var(--rouge)' : 'var(--brun-doux)',
              }}>{t}</button>
            ))}
          </div>
          {statut === 'erreur' && (
            <p style={{ fontSize: '13px', color: '#b3392f' }}>Erreur — réessayez ou appelez Kévin.</p>
          )}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="submit" disabled={statut === 'envoi'} className="btn btn-rouge" style={{ flex: 1, opacity: statut === 'envoi' ? .6 : 1 }}>
              {statut === 'envoi'
                ? (enEdition ? 'Enregistrement…' : 'Ajout…')
                : (enEdition ? 'Enregistrer les modifications' : 'Ajouter au site')}
            </button>
            {(enEdition || duplicationDe) && (
              <button type="button" onClick={annulerEdition} className="btn btn-ghost-clair">
                Annuler
              </button>
            )}
          </div>
        </form>

        {/* Dates à venir */}
        <h2 className="serif" style={{ fontSize: '18px', fontWeight: 640, marginBottom: '12px' }}>
          À venir ({aVenir.length})
        </h2>
        {expos === null && <p style={{ color: 'var(--brun-doux)' }}>Chargement…</p>}
        {expos !== null && aVenir.length === 0 && <p style={{ color: 'var(--brun-doux)' }}>Aucune date à venir.</p>}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '32px' }}>
          {aVenir.map(e => (
            <div key={e.id} style={{
              display: 'flex', alignItems: 'center', gap: '12px',
              background: '#fff', border: '1px solid rgba(43,28,14,.12)', borderRadius: '10px',
              padding: '12px 14px',
            }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontWeight: 700, fontSize: '15px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{e.nom}</p>
                <p style={{ fontSize: '13px', color: 'var(--brun-doux)' }}>
                  {plage(e)}{e.detail ? ` · ${e.detail}` : ''} · {e.type}
                </p>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                <button onClick={() => modifier(e)} aria-label={`Modifier ${e.nom}`} title="Modifier" style={{
                  width: '38px', height: '38px', borderRadius: '10px', cursor: 'pointer',
                  border: enEdition?.id === e.id ? '2px solid var(--rouge)' : '1px solid rgba(43,28,14,.25)',
                  background: enEdition?.id === e.id ? 'rgba(156,33,33,.08)' : 'transparent',
                  color: 'var(--encre)', fontSize: '16px',
                }}>✎</button>
                <button onClick={() => dupliquer(e)} aria-label={`Dupliquer ${e.nom}`} title="Dupliquer" style={{
                  width: '38px', height: '38px', borderRadius: '10px', cursor: 'pointer',
                  border: '1px solid rgba(43,28,14,.25)', background: 'transparent',
                  color: 'var(--encre)', fontSize: '15px',
                }}>⧉</button>
                <button onClick={() => supprimer(e)} disabled={suppressionEnCours === e.id} aria-label={`Supprimer ${e.nom}`} title="Supprimer" style={{
                  width: '38px', height: '38px', borderRadius: '10px', cursor: 'pointer',
                  border: '1px solid rgba(179,57,47,.35)', background: 'rgba(179,57,47,.07)',
                  color: '#b3392f', fontSize: '17px', opacity: suppressionEnCours === e.id ? .4 : 1,
                }}>✕</button>
              </div>
            </div>
          ))}
        </div>

        {/* Dates passées */}
        {passees.length > 0 && (
          <>
            <h2 className="serif" style={{ fontSize: '16px', fontWeight: 640, marginBottom: '10px', color: 'var(--brun-doux)' }}>
              Passées ({passees.length}) — plus affichées sur le site
            </h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', opacity: .6 }}>
              {passees.map(e => (
                <div key={e.id} style={{
                  display: 'flex', alignItems: 'center', gap: '12px',
                  background: 'transparent', border: '1px dashed rgba(43,28,14,.2)', borderRadius: '10px',
                  padding: '10px 14px',
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontWeight: 700, fontSize: '14px' }}>{e.nom}</p>
                    <p style={{ fontSize: '12.5px', color: 'var(--brun-doux)' }}>{plage(e)}</p>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    <button onClick={() => dupliquer(e)} aria-label={`Dupliquer ${e.nom}`} title="Reprogrammer cette date" style={{
                      width: '34px', height: '34px', borderRadius: '8px', cursor: 'pointer',
                      border: '1px solid rgba(43,28,14,.2)', background: 'transparent',
                      color: 'var(--brun-doux)', fontSize: '13px',
                    }}>⧉</button>
                    <button onClick={() => supprimer(e)} aria-label={`Supprimer ${e.nom}`} title="Supprimer" style={{
                      width: '34px', height: '34px', borderRadius: '8px', cursor: 'pointer',
                      border: '1px solid rgba(43,28,14,.2)', background: 'transparent',
                      color: 'var(--brun-doux)', fontSize: '14px',
                    }}>✕</button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        </>)}
      </div>
    </section>
  )
}
