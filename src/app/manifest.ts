import type { MetadataRoute } from 'next';

/**
 * Web App Manifest · Classroom Ecosystem V4 / R01.
 *
 * Lets a classroom or family tablet install the local-first learner desk straight to the Home
 * Screen. The icons are hand-authored SVG (warm open storybook + golden lantern), so the whole
 * install surface stays inside this repository with zero external assets.
 */
export default function manifest(): MetadataRoute.Manifest {
    return {
        name: 'Word Quest: Infinite Tome',
        short_name: 'Word Quest',
        description:
            'Local-first English storybook learning adventure with spaced retention and zero-cloud educator pack studio.',
        start_url: '/demo',
        scope: '/',
        display: 'standalone',
        background_color: '#f8fafc',
        theme_color: '#0f172a',
        icons: [
            {
                src: '/icons/icon.svg',
                sizes: 'any',
                type: 'image/svg+xml',
                purpose: 'any'
            },
            {
                src: '/icons/icon-maskable.svg',
                sizes: 'any',
                type: 'image/svg+xml',
                purpose: 'maskable'
            }
        ]
    };
}
