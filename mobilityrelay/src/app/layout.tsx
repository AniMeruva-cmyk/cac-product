import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
// Self-hosted fonts (no third-party request, nothing render-blocking from another origin).
import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/500.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import '@fontsource/atkinson-hyperlegible-next/800.css';
import '@fontsource/atkinson-hyperlegible-mono/500.css';
import '@fontsource/atkinson-hyperlegible-mono/700.css';
import './globals.css';
import { ToastProvider } from '@/components/ui/toast';
import { LanguageProvider } from '@/lib/i18n';
import { SkipLink } from '@/components/skip-link';

export const metadata: Metadata = {
  title: { default: 'MobilityRelay — matching donated mobility equipment to the people it fits', template: '%s · MobilityRelay' },
  description:
    'MobilityRelay helps equipment-reuse organizations allocate inspected, approved wheelchairs, walkers and other mobility aids across their whole waiting list with an explainable, globally optimized matching engine.',
  applicationName: 'MobilityRelay',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F5F7F6' },
    { media: '(prefers-color-scheme: dark)', color: '#0D181D' },
  ],
};

// Applies saved display preferences before first paint (no flash of the wrong size).
const themeScript = `try{var d=document.documentElement,g=function(k){return localStorage.getItem(k)};var t=g('mr-theme');if(t)d.dataset.theme=t;var s=g('mr-text-size');if(s)d.dataset.textSize=s;var c=g('mr-contrast');if(c)d.dataset.contrast=c;var m=g('mr-motion');if(m)d.dataset.motion=m;var l=g('mr-lang');if(l==='es')d.lang='es'}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <LanguageProvider>
          <SkipLink />
          <ToastProvider>{children}</ToastProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
