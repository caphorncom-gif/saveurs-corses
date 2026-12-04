import { Resend } from 'resend'
import { NextResponse } from 'next/server'
import { AIRTABLE_API_MESSAGES } from '../../lib/admin'

// Expéditeur. Tant que saveurs-corses.fr n'est pas vérifié chez Resend, on reste
// sur le domaine de test « onboarding@resend.dev », qui n'autorise l'envoi qu'à
// l'adresse du titulaire du compte (saveurs.corses60@gmail.com) : tout autre
// destinataire, y compris en copie, fait refuser l'envoi entier (403).
// Une fois le domaine vérifié : définir CONTACT_FROM (ex. « Saveurs Corses
// <contact@saveurs-corses.fr> ») puis CONTACT_CC, sans toucher au code.
const FROM = process.env.CONTACT_FROM || 'Saveurs Corses <onboarding@resend.dev>'
const CC = process.env.CONTACT_CC

// Les valeurs saisies partent dans un email HTML : on neutralise les balises.
function echapper(valeur: string) {
  return String(valeur)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

type Soumission = {
  nom: string
  email: string
  telephone: string
  sujet: string
  message: string
}

/** Tronque pour qu'un champ démesuré ne fasse pas refuser l'enregistrement. */
function borne(valeur: unknown, max: number) {
  return String(valeur ?? '').slice(0, max)
}

/**
 * Enregistre la soumission dans la table Airtable « Messages », AVANT l'envoi de l'email :
 * c'est le filet qui a manqué pendant la panne du 25/08 au 04/12/2026, où trois mois de
 * demandes ont été perdues parce que l'email était le seul débouché.
 * Renvoie l'identifiant du record, ou null si l'enregistrement a échoué (jamais bloquant).
 */
async function enregistrer(s: Soumission): Promise<string | null> {
  const token = process.env.AIRTABLE_TOKEN
  if (!token) {
    console.error('Message NON enregistré (AIRTABLE_TOKEN manquant) :', s.email)
    return null
  }
  try {
    const res = await fetch(AIRTABLE_API_MESSAGES, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        records: [{
          fields: {
            'Sujet': borne(s.sujet, 255),
            'Nom': borne(s.nom, 255),
            'Email': borne(s.email, 255),
            'Téléphone': borne(s.telephone, 60),
            'Message': borne(s.message, 20000),
            'Reçu le': new Date().toISOString(),
          },
        }],
        typecast: true,
      }),
    })
    if (!res.ok) {
      console.error(`Message NON enregistré dans Airtable (${res.status}) :`, await res.text())
      return null
    }
    const data = (await res.json()) as { records?: { id: string }[] }
    return data.records?.[0]?.id ?? null
  } catch (error) {
    console.error('Message NON enregistré dans Airtable :', error)
    return null
  }
}

/** Note sur le record le résultat de l'envoi. Silencieux : ne doit jamais faire échouer la requête. */
async function noterEnvoi(id: string | null, statut: 'Envoyé' | 'Échec', erreur?: string) {
  const token = process.env.AIRTABLE_TOKEN
  if (!id || !token) return
  try {
    await fetch(`${AIRTABLE_API_MESSAGES}/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({
        fields: { 'Envoi email': statut, 'Détail erreur': borne(erreur ?? '', 255) },
        typecast: true,
      }),
    })
  } catch (error) {
    console.error('Statut d’envoi non noté dans Airtable :', error)
  }
}

export async function POST(req: Request) {
  const { nom, email, telephone, sujet, message, societe } = await req.json()

  // Honeypot : le champ « societe » est invisible pour les humains ; s'il est rempli,
  // c'est un robot — on répond « succès » sans rien envoyer ni enregistrer.
  if (societe) return NextResponse.json({ success: true })

  if (!nom || !email || !telephone || !sujet || !message) {
    return NextResponse.json({ error: 'Champs obligatoires manquants' }, { status: 400 })
  }

  // 1. Le message est mis à l'abri d'abord : même si l'envoi échoue, il reste consultable dans /gestion.
  const recordId = await enregistrer({ nom, email, telephone, sujet, message })

  // 2. Puis on tente l'email.
  try {
    const resend = new Resend(process.env.RESEND_API_KEY)
    const { data, error } = await resend.emails.send({
      from: FROM,
      to: 'saveurs.corses60@gmail.com',
      ...(CC ? { cc: CC } : {}),
      replyTo: email,
      subject: `[Contact] ${sujet}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2 style="color: #9c2121; border-bottom: 2px solid #9c2121; padding-bottom: 8px;">
            Nouveau message via saveurs-corses.fr
          </h2>
          <p><strong>Nom :</strong> ${echapper(nom)}</p>
          <p><strong>Email :</strong> ${echapper(email)}</p>
          <p><strong>Téléphone :</strong> ${echapper(telephone)}</p>
          <p><strong>Sujet :</strong> ${echapper(sujet)}</p>
          <hr style="border: 0.5px solid #e8d5c4; margin: 16px 0;" />
          <p><strong>Message :</strong></p>
          <p style="background: #fffaf6; padding: 16px; border-left: 3px solid #9c2121; border-radius: 4px; white-space: pre-wrap;">${echapper(message)}</p>
          <hr style="border: 0.5px solid #e8d5c4; margin: 16px 0;" />
          <p style="font-size: 12px; color: #a08060;">
            Message envoyé depuis le formulaire de contact de saveurs-corses.fr
          </p>
        </div>
      `,
    })

    if (error) {
      const detail = error.message ?? error.name ?? 'erreur inconnue'
      console.error('Resend a refusé l’envoi :', error)
      await noterEnvoi(recordId, 'Échec', detail)
      // Message enregistré malgré l'échec de l'email : le visiteur n'a rien à refaire,
      // la demande est consultable dans /gestion (signalée en rouge).
      if (recordId) return NextResponse.json({ success: true })
      return NextResponse.json({ error: `Envoi refusé par Resend : ${detail}` }, { status: 502 })
    }

    console.log('Email envoyé via Resend, id :', data?.id)
    await noterEnvoi(recordId, 'Envoyé')
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Erreur formulaire contact :', error)
    await noterEnvoi(recordId, 'Échec', error instanceof Error ? error.message : 'erreur inconnue')
    if (recordId) return NextResponse.json({ success: true })
    return NextResponse.json({ error: 'Erreur envoi email' }, { status: 500 })
  }
}
