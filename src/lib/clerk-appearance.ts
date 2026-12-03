/** Clerk components drawn with the app's own CSS variables, so they follow light and dark automatically. */
export const clerkAppearance = {
  variables: {
    colorPrimary: 'var(--primary)',
    colorPrimaryForeground: 'var(--primary-foreground)',
    colorDanger: 'var(--danger)',
    colorSuccess: 'var(--success)',
    colorWarning: 'var(--warning)',
    colorForeground: 'var(--foreground)',
    colorMutedForeground: 'var(--muted-foreground)',
    colorMuted: 'var(--muted)',
    colorBackground: 'var(--card)',
    colorInput: 'var(--card)',
    colorInputForeground: 'var(--foreground)',
    colorNeutral: 'var(--foreground)',
    colorBorder: 'var(--border)',
    colorRing: 'var(--ring)',
    colorModalBackdrop: 'rgb(0 0 0 / 0.5)',
    fontFamily: 'var(--font-sans)',
    borderRadius: '0.5rem',
  },
  elements: {
    // No sign-up from this app. Accounts are limited in the Clerk dashboard (Restricted mode or an allowlist).
    footerAction: { display: 'none' },
  },
}
