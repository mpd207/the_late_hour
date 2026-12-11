import type { Metadata, Viewport } from 'next'
import { Cormorant_Garamond, Special_Elite } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const cormorant = Cormorant_Garamond({ subsets: ['latin'], variable: '--font-cormorant', weight: ['400', '500', '600', '700'] })
const typewriter = Special_Elite({ subsets: ['latin'], variable: '--font-typewriter', weight: '400' })

export const metadata: Metadata = {
  title: 'The Late Hour — A Private Case Archive',
  description: 'A private archive of historical investigations, unresolved cases, and the evidence that remains.',
}

export const viewport: Viewport = {
  themeColor: '#211b17',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${cormorant.variable} ${typewriter.variable} font-sans antialiased`}>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
