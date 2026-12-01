import type { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/explore', '/playground', '/cheatsheets', '/privacy', '/cookies'],
        disallow: ['/api/'],
      },
    ],
    sitemap: 'https://dia-three-gray.vercel.app/sitemap.xml',
  }
}
