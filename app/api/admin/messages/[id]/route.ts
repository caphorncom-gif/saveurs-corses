import { NextResponse } from 'next/server'
import { AIRTABLE_API_MESSAGES, autorise } from '../../../../lib/admin'

/** Marque un message comme traité (ou le remet à traiter). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!autorise(req)) return NextResponse.json({ error: 'Code invalide' }, { status: 401 })
  const token = process.env.AIRTABLE_TOKEN
  if (!token) return NextResponse.json({ error: 'AIRTABLE_TOKEN manquant' }, { status: 500 })

  const { id } = await params
  if (!/^rec[a-zA-Z0-9]{14}$/.test(id)) return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 })

  const { traite } = await req.json()

  const res = await fetch(`${AIRTABLE_API_MESSAGES}/${id}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { 'Traité': Boolean(traite) } }),
  })
  if (!res.ok) return NextResponse.json({ error: `Erreur Airtable à la modification (${res.status})` }, { status: 502 })

  return NextResponse.json({ success: true })
}

/** Supprime un message (spam passé à travers le honeypot). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!autorise(req)) return NextResponse.json({ error: 'Code invalide' }, { status: 401 })
  const token = process.env.AIRTABLE_TOKEN
  if (!token) return NextResponse.json({ error: 'AIRTABLE_TOKEN manquant' }, { status: 500 })

  const { id } = await params
  if (!/^rec[a-zA-Z0-9]{14}$/.test(id)) return NextResponse.json({ error: 'Identifiant invalide' }, { status: 400 })

  const res = await fetch(`${AIRTABLE_API_MESSAGES}/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) return NextResponse.json({ error: 'Erreur Airtable à la suppression' }, { status: 502 })

  return NextResponse.json({ success: true })
}
