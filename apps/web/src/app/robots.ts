import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/explore', '/visualizers', '/playground', '/cheatsheets', '/privacy', '/cookies', '/terms'],
        disallow: ['/api/'],
      },
    ],
    sitemap: 'https://dia-three-gray.vercel.app/sitemap.xml',
  }
}
