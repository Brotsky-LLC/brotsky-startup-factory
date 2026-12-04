'use client'
import { useClerk, useUser } from '@clerk/nextjs'
import { useStore } from '@/store'
import { LogOut } from 'lucide-react'
import { Button } from '@/components/kit/button'
import { Tooltip } from '@/components/kit/tooltip'

/** The signed-in Clerk user, with sign-out. Rendered only when Clerk protects the app. */
export function Account({ initials }: { initials: (name: string) => string }) {
  const { user } = useUser()
  const { signOut } = useClerk()
  const name = user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress || 'Signed in'
  const email = user?.primaryEmailAddress?.emailAddress
  const role = useStore((s) => s.role)
  return (
    <div className="flex items-center gap-2 px-1.5 py-1">
      {user?.imageUrl && user.hasImage
        ? <img src={user.imageUrl} alt="" className="size-6 shrink-0 rounded-full" />
        : <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-foreground font-mono text-[10px] text-background">{initials(name)}</span>}
      <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-xs font-medium">{name}</div><div className="truncate text-[11px] text-muted-foreground">{role === 'admin' ? 'Admin' : 'Member'}{email && email !== name ? ` · ${email}` : ''}</div></div>
      <Tooltip content="Sign out" side="top"><Button variant="ghost" size="icon-sm" aria-label="Sign out" onClick={() => void signOut({ redirectUrl: '/sign-in' })}><LogOut /></Button></Tooltip>
    </div>
  )
}
