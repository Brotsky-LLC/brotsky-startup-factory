import { SignUp } from '@clerk/nextjs'
import { LogoMark } from '@/components/common'

export const metadata = { title: 'Accept invitation · Startup Factory' }

/**
 * Where invitation emails land. Sign-up is Restricted in Clerk, so this page only works with an
 * invitation link (Clerk reads the __clerk_ticket it carries). The invite's role and access come with
 * it as public metadata.
 */
export default function SignUpPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5 text-foreground">
        <span className="flex size-8 items-center justify-center rounded-md bg-foreground text-background"><LogoMark className="h-[18px] w-auto" /></span>
        <span className="text-[15px] font-bold tracking-tight">Startup Factory</span>
      </div>
      <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/" />
    </main>
  )
}
