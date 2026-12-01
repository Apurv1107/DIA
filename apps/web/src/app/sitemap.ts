import type { MetadataRoute } from 'next'

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://dia-three-gray.vercel.app'
  return [
    { url: `${base}/`, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${base}/explore`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/visualizers`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/playground`, changeFrequency: 'weekly', priority: 0.9 },
    { url: `${base}/cheatsheets`, changeFrequency: 'weekly', priority: 0.85 },
    { url: `${base}/privacy`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/cookies`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/terms`, changeFrequency: 'monthly', priority: 0.5 },
  ]
}
