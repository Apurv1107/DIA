import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'DIA — DSA Intelligence Agent',
    short_name: 'DIA Arena',
    description:
      'Brute Force → Better → Optimal DSA trainer with interactive simulators, neural TTS, and 9-language code editor.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0b0b0f',
    theme_color: '#ea580c',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  }
}
