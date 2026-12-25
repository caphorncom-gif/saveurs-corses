import { MetadataRoute } from 'next'

const BASE = 'https://www.saveurs-corses.fr'

export default function sitemap(): MetadataRoute.Sitemap {
  // Pas de lastModified : on ne connaît pas la vraie date de modification de ces pages,
  // et « maintenant » à chaque appel apprend à Google à ignorer le champ.
  return [
    { url: BASE, changeFrequency: 'monthly', priority: 1 },
    { url: `${BASE}/produits`, changeFrequency: 'monthly', priority: 0.9 },
    { url: `${BASE}/agenda`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${BASE}/notre-histoire`, changeFrequency: 'yearly', priority: 0.6 },
    { url: `${BASE}/contact`, changeFrequency: 'yearly', priority: 0.7 },
  ]
}
