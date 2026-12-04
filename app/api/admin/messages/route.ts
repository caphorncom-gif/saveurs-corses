import { NextResponse } from 'next/server'
import { AIRTABLE_API_MESSAGES, autorise, codeConfigure } from '../../../lib/admin'

export async function GET(req: Request) {
  if (!codeConfigure()) return NextResponse.json({ error: 'ADMIN_CODE non configuré sur le serveur' }, { status: 500 })
  if (!autorise(req)) return NextResponse.json({ error: 'Code invalide' }, { status: 401 })
  const token = process.env.AIRTABLE_TOKEN
  if (!token) return NextResponse.json({ error: 'AIRTABLE_TOKEN manquant' }, { status: 500 })

  const params = new URLSearchParams({
    pageSize: '100',
    'sort[0][field]': 'Reçu le',
    'sort[0][direction]': 'desc',
  })

  const res = await fetch(`${AIRTABLE_API_MESSAGES}?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  })
  if (!res.ok) {
    const detail = res.status === 401 || res.status === 403
      ? `Airtable refuse le jeton (${res.status}) — ajouter la base au scope du token`
      : `Erreur Airtable (${res.status})`
    return NextResponse.json({ error: detail }, { status: 502 })
  }

  const data = await res.json()
  const messages = (data.records as { id: string; fields: Record<string, unknown> }[]).map(r => ({
    id: r.id,
    nom: (r.fields['Nom'] as string) ?? '',
    email: (r.fields['Email'] as string) ?? '',
    telephone: (r.fields['Téléphone'] as string) ?? '',
    sujet: (r.fields['Sujet'] as string) ?? '',
    message: (r.fields['Message'] as string) ?? '',
    recuLe: (r.fields['Reçu le'] as string) ?? '',
    envoi: (r.fields['Envoi email'] as string) ?? '',
    erreur: (r.fields['Détail erreur'] as string) ?? '',
    traite: Boolean(r.fields['Traité']),
  }))
  return NextResponse.json({ messages })
}
