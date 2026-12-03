import { SignIn } from '@clerk/nextjs'
import { LogoMark } from '@/components/common'

export const metadata = { title: 'Sign in · Startup Factory' }

export default function SignInPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-2.5 text-foreground">
        <span className="flex size-8 items-center justify-center rounded-md bg-foreground text-background"><LogoMark className="h-[18px] w-auto" /></span>
        <span className="text-[15px] font-bold tracking-tight">Startup Factory</span>
      </div>
      <SignIn routing="path" path="/sign-in" withSignUp={false} />
    </main>
  )
}
