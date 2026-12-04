import type { Metadata } from 'next'
import { Archivo, Instrument_Serif, JetBrains_Mono } from 'next/font/google'
import { cookies } from 'next/headers'
import { ClerkProvider } from '@clerk/nextjs'
import { authMode } from '@/lib/auth-mode'
import { clerkAppearance } from '@/lib/clerk-appearance'
import './globals.css'

const archivo = Archivo({ variable: '--font-archivo', subsets: ['latin'], weight: ['400', '500', '600', '700', '800'] })
const serif = Instrument_Serif({ variable: '--font-instrument-serif', subsets: ['latin'], weight: '400', style: 'italic' })
const mono = JetBrains_Mono({ variable: '--font-jetbrains-mono', subsets: ['latin'], weight: ['400', '500'] })

export const metadata: Metadata = {
  title: 'Startup Factory',
  description: 'An operating system for a portfolio of small businesses, run with your own AI clients over MCP.',
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get('bsf-theme')?.value
  const page = (
    <html lang="en" data-theme={theme === 'light' || theme === 'dark' ? theme : undefined} className={`${archivo.variable} ${serif.variable} ${mono.variable}`} suppressHydrationWarning>
      <body className="relative">
        <div className="isolate relative flex h-full flex-col">{children}</div>
      </body>
    </html>
  )
  return authMode() === 'clerk' ? <ClerkProvider appearance={clerkAppearance} signInUrl="/sign-in" signUpUrl="/sign-up" afterSignOutUrl="/sign-in">{page}</ClerkProvider> : page
}
