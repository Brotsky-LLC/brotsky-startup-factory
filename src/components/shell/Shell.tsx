'use client'
import * as React from 'react'
import { Bell, Check, ChevronDown, ChevronsLeft, ChevronsRight, FlaskConical, Menu, Moon, OctagonX, Play, RotateCcw, Search, Send, ShieldCheck, Sparkles, Sun, X, ArrowRight, Info } from 'lucide-react'
import { NAV, ALL_NAV, pageLabel } from './nav'
import { BizMark, LogoFull, LogoMark, Segmented, StatusDot } from '@/components/common'
import { Button } from '@/components/kit/button'
import { Badge } from '@/components/kit/badge'
import { Tooltip } from '@/components/kit/tooltip'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/kit/popover'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/kit/dropdown-menu'
import { DialogTitle, DialogDescription } from '@/components/kit/dialog'
import { Command, CommandCollection, CommandDialog, CommandDialogPopup, CommandEmpty, CommandGroup, CommandGroupLabel, CommandInput, CommandItem, CommandList, CommandPanel } from '@/components/ui/command'
import { KIND_LABEL } from '@/data/core'
import { cn, usd } from '@/lib/utils'
import { SIM_STEPS, useStore } from '@/store'
import { Account } from './Account'

const initialsOf = (name: string) => (name.match(/[A-Za-z0-9]+/g) ?? ['?']).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

export function Sidebar({ mobile }: { mobile?: boolean }) {
  const { route, nav, collapsed: c0, set, approvals, runs, settings, auth, role } = useStore()
  const founder = settings.founderName ?? 'Founder'
  const collapsed = c0 && !mobile
  const pending = approvals.filter((a) => a.status === 'pending').length
  const running = runs.filter((r) => r.status === 'running').length
  return (
    <aside className={cn('flex h-full shrink-0 flex-col border-r border-border bg-sidebar transition-[width] duration-200', collapsed ? 'w-[52px]' : 'w-[224px]')}>
      <div className={cn('flex h-12 shrink-0 items-center border-b border-border', collapsed ? 'justify-center' : 'justify-between pl-3.5 pr-2')}>
        <button onClick={() => nav('command-center')} aria-label="Startup Factory, go to Command Center" className="flex min-w-0 items-center text-foreground">
          {collapsed ? <LogoMark className="h-5 w-auto" /> : <LogoFull />}
        </button>
        {!collapsed && !mobile && <Tooltip content="Collapse sidebar" side="right"><Button variant="ghost" size="icon-sm" onClick={() => set({ collapsed: true })} aria-label="Collapse sidebar"><ChevronsLeft /></Button></Tooltip>}
        {mobile && <Button variant="ghost" size="icon-sm" onClick={() => set({ mobileNav: false })} aria-label="Close menu"><X /></Button>}
      </div>
      <nav className="scroll-thin flex-1 overflow-y-auto px-2 py-2" aria-label="Primary">
        {NAV.map((g) => (
          <div key={g.section} className="mb-3">
            {!collapsed ? <div className="label-caps px-2 pb-1 pt-1.5">{g.section}</div> : <div className="mx-2 mb-1.5 mt-1 border-t border-border" />}
            {g.items.map((it) => {
              const active = route.page === it.id || (route.page === 'business' && it.id === 'businesses')
              const count = it.id === 'approvals' ? pending : it.id === 'launch-factory' ? running : 0
              const btn = (
                <button key={it.id} onClick={() => nav(it.id)} aria-current={active ? 'page' : undefined} className={cn('group relative flex h-[30px] w-full items-center gap-2 rounded-md text-[12.5px] transition-colors', collapsed ? 'justify-center' : 'px-2', active ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')}>
                  <it.icon className={cn('size-[15px] shrink-0', active && 'text-primary')} />
                  {!collapsed && <span className="truncate">{it.label}</span>}
                  {count > 0 && (collapsed ? <span className="absolute right-1.5 top-1 size-1.5 rounded-full bg-primary" /> : <span className={cn('num ml-auto rounded-full px-1.5 font-mono text-[10px] leading-4', it.id === 'approvals' ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground ring-1 ring-border-strong')}>{count}</span>)}
                </button>
              )
              return collapsed ? <Tooltip key={it.id} content={it.label} side="right">{btn}</Tooltip> : btn
            })}
          </div>
        ))}
      </nav>
      {role === 'admin' && (
        <div className={cn('shrink-0 border-t border-border px-2 py-1.5', collapsed && 'flex justify-center')}>
          {collapsed
            ? <Tooltip content="Admin" side="right"><Button variant="ghost" size="icon-sm" onClick={() => nav('admin')} aria-label="Admin" aria-current={route.page === 'admin' ? 'page' : undefined}><ShieldCheck /></Button></Tooltip>
            : <button onClick={() => nav('admin')} aria-current={route.page === 'admin' ? 'page' : undefined} className={cn('flex h-[30px] w-full items-center gap-2 rounded-md px-2 text-[12.5px] transition-colors', route.page === 'admin' ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')}><ShieldCheck className={cn('size-[15px] shrink-0', route.page === 'admin' && 'text-primary')} />Admin</button>}
        </div>
      )}
      <div className={cn('shrink-0 border-t border-border p-2', collapsed && 'flex justify-center')}>
        {collapsed ? (
          <Tooltip content="Expand sidebar" side="right"><Button variant="ghost" size="icon-sm" onClick={() => set({ collapsed: false })} aria-label="Expand sidebar"><ChevronsRight /></Button></Tooltip>
        ) : auth ? <Account initials={initialsOf} /> : (
          <div className="flex items-center gap-2 px-1.5 py-1">
            <span className="inline-flex size-6 items-center justify-center rounded-full bg-foreground font-mono text-[10px] text-background">{initialsOf(founder)}</span>
            <div className="min-w-0 leading-tight"><div className="truncate text-xs font-medium">{founder}</div><div className="truncate text-[11px] text-muted-foreground">Founder{settings.companyName ? ` · ${settings.companyName}` : ''}</div></div>
          </div>
        )}
      </div>
    </aside>
  )
}

export function BusinessSelector() {
  const { businesses, scope, set, nav, route } = useStore()
  const current = businesses.find((b) => b.id === scope)
  const groups = [['owned', 'Owned businesses'], ['internal', 'Internal infrastructure'], ['managed', 'Managed for others'], ['proposed', 'Proposed ventures']] as const
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="inline-flex h-8 min-w-0 max-w-[210px] items-center gap-2 rounded-md border border-border bg-card px-2 text-[12.5px] font-medium hover:bg-muted" aria-label="Business selector">
          {current ? <BizMark biz={current} size={18} /> : <span className="inline-flex size-[18px] items-center justify-center rounded-[5px] bg-foreground text-background"><LogoMark className="h-2.5 w-auto" /></span>}
          <span className="truncate">{current ? current.name : 'All businesses'}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuItem onSelect={() => set({ scope: 'all' })}><span className="flex-1">All businesses</span>{scope === 'all' && <Check />}</DropdownMenuItem>
        {groups.map(([kind, label]) => {
          const list = businesses.filter((b) => b.kind === kind)
          if (!list.length) return null
          return (
            <React.Fragment key={kind}>
              <DropdownMenuSeparator /><DropdownMenuLabel>{label}</DropdownMenuLabel>
              {list.map((b) => (
                <DropdownMenuItem key={b.id} onSelect={() => { set({ scope: b.id }); if (route.page === 'business') nav('business', b.id) }}>
                  <BizMark biz={b} size={18} /><span className="flex-1 truncate">{b.name}</span>{b.simulated && <Badge variant="sim">Sim</Badge>}{scope === b.id && <Check />}
                </DropdownMenuItem>
              ))}
            </React.Fragment>
          )
        })}
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5 text-[11px] leading-snug text-muted-foreground">Consulting clients and other external organizations appear in Ecosystem. To run one here, open it and choose Manage as a business.</div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function Topbar() {
  const { scenario, set, theme, notes, nav, emergencyStop, toggleEmergency, assistantOpen, simOpen, markNotesRead, settings, role } = useStore()
  const demo = settings.mode === 'demo'
  const unread = notes.filter((n) => !n.read).length
  const setTheme = (t: 'light' | 'dark') => set({ theme: t })
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3">
      <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => set({ mobileNav: true })} aria-label="Open menu"><Menu /></Button>
      <BusinessSelector />
      <button onClick={() => set({ paletteOpen: true })} className="hidden h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-card px-2.5 text-[12.5px] text-muted-foreground hover:bg-muted sm:flex sm:max-w-xs">
        <Search className="size-3.5 shrink-0" /><span className="truncate">Search or run a command</span><kbd className="ml-auto rounded border border-border px-1 font-mono text-[10px]">⌘K</kbd>
      </button>
      <Button variant="ghost" size="icon-sm" className="sm:hidden" onClick={() => set({ paletteOpen: true })} aria-label="Search"><Search /></Button>
      <div className="ml-auto flex items-center gap-1.5">
        {emergencyStop && (role === 'admin' ? <Button variant="destructive" size="sm" onClick={toggleEmergency}><OctagonX />Stopped. Resume</Button> : <Badge variant="danger"><OctagonX />Stopped</Badge>)}
        {demo && <Tooltip content="Actuals show only what a connected source can verify. The simulated scenario adds a labeled six-month base case.">
          <div className="hidden lg:block"><Segmented ariaLabel="Data scenario" value={scenario} onChange={(v) => set({ scenario: v })} options={[{ value: 'actual', label: 'Actuals' }, { value: 'sim', label: <><FlaskConical />Simulated scenario</> }]} /></div>
        </Tooltip>}
        <Popover>
          <PopoverTrigger asChild><button className={cn('items-center gap-1 rounded-full border border-dashed px-2 py-1 font-mono text-[10px] uppercase tracking-wider hover:text-foreground', demo ? 'inline-flex border-sim/60 bg-sim-soft text-foreground' : 'hidden border-border-strong text-muted-foreground xl:inline-flex')}><Info className="size-3" />{demo ? 'Demo data' : 'Live data'}</button></PopoverTrigger>
          <PopoverContent className="w-96 p-3.5 text-[12.5px] leading-relaxed">
            <p className="mb-2 font-semibold">How to read the numbers</p>
            {!demo ? <ul className="space-y-1.5 text-muted-foreground">
              <li><b className="text-foreground">Everything here was entered by you or created by your AI clients</b> and accepted by you. Each record shows where it came from.</li>
              <li><b className="text-foreground">Revenue and paying customers</b> show as Unverified until a billing source is connected. No AI client can write them.</li>
              <li><b className="text-foreground">Missing values</b> show as “—” or “Not recorded”, never as zero.</li>
              <li><b className="text-foreground">Integrations are read-only.</b> The Integrations page reads provider status on the server; nothing here buys, posts, emails or changes a provider.</li>
            </ul> : <ul className="space-y-1.5 text-muted-foreground">
              <li><b className="text-foreground">Revenue and paying customers</b> for existing businesses show as unverified. No billing source is connected and none are invented.</li>
              <li><b className="text-foreground">Costs, traffic, engineering figures, stage placements and agent stats</b> are demo data loaded by <code>npm run db:seed:demo</code>. Run <code>npm run db:reset</code> to start empty.</li>
              <li><b className="text-foreground">Simulated</b> values use a purple label and hatch. They appear only in the simulated scenario and the Leakwatch walkthrough.</li>
              <li><b className="text-foreground">Integrations are simulated.</b> Research citations are placeholders. No live research, purchases, posts, emails or external actions happen here.</li>
            </ul>}
          </PopoverContent>
        </Popover>
        {demo && !simOpen && <Tooltip content="Show the Leakwatch walkthrough"><Button variant="outline" size="icon-sm" onClick={() => set({ simOpen: true })} aria-label="Show simulation"><Play /></Button></Tooltip>}
        <Popover onOpenChange={(o) => { if (!o && unread > 0) markNotesRead() }}>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="relative" aria-label={`Notifications, ${unread} unread`}><Bell />{unread > 0 && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-primary" />}</Button>
          </PopoverTrigger>
          <PopoverContent className="w-[340px] p-0">
            <div className="flex items-center justify-between border-b border-border px-3 py-2"><span className="text-[12.5px] font-semibold">Notifications</span><span className="text-[11px] text-muted-foreground">{unread} unread</span></div>
            <div className="scroll-thin max-h-80 overflow-y-auto">
              {notes.map((n) => (
                <button key={n.id} onClick={() => n.page && nav(n.page, n.page === 'business' ? 'leakwatch' : undefined)} className="flex w-full gap-2 border-b border-border px-3 py-2.5 text-left last:border-0 hover:bg-muted">
                  <StatusDot kind={n.tone === 'warning' ? 'blocked' : n.tone === 'success' ? 'done' : n.read ? 'info' : 'active'} />
                  <span className="min-w-0 flex-1"><span className="block text-[12.5px] font-medium">{n.title}</span><span className="block text-xs text-muted-foreground">{n.body}</span></span>
                  <span className="num shrink-0 font-mono text-[10px] text-muted-foreground">{n.time}</span>
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>
        <Tooltip content={theme === 'dark' ? 'Switch to light' : 'Switch to dark'}><Button variant="ghost" size="icon-sm" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">{theme === 'dark' ? <Sun /> : <Moon />}</Button></Tooltip>
        <Button variant={assistantOpen ? 'secondary' : 'outline'} size="sm" onClick={() => set({ assistantOpen: !assistantOpen })} aria-label="Assistant" aria-pressed={assistantOpen}><Sparkles /><span className="hidden sm:inline">Assistant</span></Button>
      </div>
    </header>
  )
}

type PaletteItem = { id: string; keywords: string; label: React.ReactNode; icon?: React.ReactNode; hint?: string; run: () => void }
type PaletteGroup = { value: string; items: PaletteItem[] }

/** ⌘K palette on coss ui's Command (Base UI Autocomplete) inside a coss CommandDialog. */
export function CommandPalette() {
  const { paletteOpen, set, nav, businesses, playbooks, theme, toggleEmergency, emergencyStop, simGo, simStep, scenario, settings, role } = useStore()
  const demo = settings.mode === 'demo'
  React.useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); set({ paletteOpen: !useStore.getState().paletteOpen }) } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [set])
  const run = (fn: () => void) => () => { set({ paletteOpen: false }); fn() }
  const groups: PaletteGroup[] = [
    { value: 'Actions', items: [
      ...(demo ? [] : [{ id: 'a-setup', keywords: 'setup onboarding company tokens connect review', label: 'Open setup', icon: <Sparkles />, run: run(() => useStore.getState()._router.push('/onboarding')) }]),
      ...(!demo ? [] : [{ id: 'a-sim', keywords: 'continue leakwatch simulation walkthrough', label: 'Continue the Leakwatch simulation', icon: <Play />, run: run(() => simGo(Math.min(12, simStep + 1))) },
      { id: 'a-scn', keywords: 'scenario simulated actuals', label: scenario === 'sim' ? 'Show actuals only' : 'Show the simulated six-month scenario', icon: <FlaskConical />, run: run(() => set({ scenario: scenario === 'sim' ? 'actual' : 'sim' })) }]),
      { id: 'a-theme', keywords: 'theme dark light mode', label: `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`, icon: theme === 'dark' ? <Sun /> : <Moon />, run: run(() => set({ theme: theme === 'dark' ? 'light' : 'dark' })) },
      { id: 'a-assist', keywords: 'ask the assistant', label: 'Ask the assistant', icon: <Sparkles />, run: run(() => set({ assistantOpen: true })) },
      ...(role !== 'admin' ? [] : [{ id: 'a-stop', keywords: 'emergency stop halt agents release', label: emergencyStop ? 'Release emergency stop' : 'Emergency stop: halt all agents', icon: <OctagonX />, run: run(toggleEmergency) }]),
    ] },
    { value: 'Pages', items: ALL_NAV.map((n) => ({ id: `p-${n.id}`, keywords: n.label, label: n.label, icon: <n.icon />, run: run(() => nav(n.id)) })) },
    { value: 'Businesses', items: businesses.map((b) => ({ id: `b-${b.id}`, keywords: `${b.name} ${KIND_LABEL[b.kind]}`, label: b.name, icon: <BizMark biz={b} size={16} />, hint: KIND_LABEL[b.kind], run: run(() => nav('business', b.id)) })) },
    { value: 'Playbooks', items: playbooks.map((p) => ({ id: `pb-${p.id}`, keywords: `playbook ${p.name}`, label: p.name, icon: <ArrowRight />, run: run(() => { set({ focusNodeId: p.id }); nav('playbooks') }) })) },
  ]
  return (
    <CommandDialog open={paletteOpen} onOpenChange={(o) => set({ paletteOpen: o })}>
      <CommandDialogPopup className="max-w-xl rounded-lg border-border bg-popover text-foreground shadow-pop before:hidden">
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">Search pages, businesses, playbooks and actions</DialogDescription>
        <Command items={groups} itemToStringValue={(i: unknown) => (i as PaletteItem).keywords}>
          <CommandInput placeholder="Go to a page, open a business, run an action…" className="text-[13px]" />
          <CommandPanel className="rounded-b-lg rounded-t-none border-x-0 border-b-0 border-border">
            <CommandEmpty className="text-xs text-muted-foreground">Nothing matches. Try a page or business name.</CommandEmpty>
            <CommandList className="scroll-thin max-h-[52vh]">
              {(group: PaletteGroup) => (
                <CommandGroup key={group.value} items={group.items}>
                  <CommandGroupLabel className="label-caps px-2 py-1.5">{group.value}</CommandGroupLabel>
                  <CommandCollection>
                    {(item: PaletteItem) => (
                      <CommandItem key={item.id} value={item} onClick={item.run} className="flex cursor-pointer gap-2 rounded-sm px-2 text-[12.5px] [&_svg]:size-3.5 [&_svg]:text-muted-foreground">
                        {item.icon}{item.label}{item.hint && <span className="ml-auto text-[11px] text-muted-foreground">{item.hint}</span>}
                      </CommandItem>
                    )}
                  </CommandCollection>
                </CommandGroup>
              )}
            </CommandList>
          </CommandPanel>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  )
}

type Msg = { from: 'you' | 'ai'; text: string }
function answer(q: string): string {
  const s = useStore.getState()
  const t = q.toLowerCase()
  const pending = s.approvals.filter((a) => a.status === 'pending')
  const scoped = s.businesses.find((b) => b.id === (s.route.page === 'business' ? s.route.bizId : s.scope))
  if (/approve its own|can an ai approve/.test(t)) return 'No. There is no approve tool on the Factory MCP. An AI client can only call request_approval, which creates a request that waits for you in the Approval Center.'
  if (/attention|priorit|today|decid|approv/.test(t)) return pending.length ? `${pending.length} decisions are waiting. Highest priority: ${pending.filter((a) => a.priority === 'high').map((a) => a.title).join('; ') || pending[0].title}. Total cost if you approve everything: ${usd(pending.reduce((x, a) => x + a.cost, 0))}.` : 'Nothing is waiting for you. All routine work is covered by policy.'
  const demo = s.settings.mode === 'demo'
  if (/revenue|mrr|customer|paying|unverified|unknown/.test(t)) return `Revenue and paying customers show as unverified because no billing source is connected. I will not estimate them, and no AI client can write them.${demo ? ' The simulated scenario toggle shows a labeled six-month base case if you want to explore the layout with numbers.' : ''}`
  if (demo && /leakwatch|simulation|walkthrough/.test(t)) { const rg = s.businesses.find((b) => b.id === 'leakwatch')!; return `Leakwatch is in ${rg.stage}. ${rg.nextAction}. It is a simulation: paying customers are zero and stay zero until a real charge exists.` }
  if (/spend|cost|budget|token|subscription/.test(t)) return `Agent work has no metered cost. It runs inside your Claude, ChatGPT and Cursor plans and reaches factory data through the Factory MCP. ${(() => { const known = s.businesses.filter((b) => b.costs); return known.length ? `What is still metered is the AI your products run for their own customers: ${usd(known.reduce((x, b) => x + b.costs!.ai, 0))} a month across ${known.length} business${known.length === 1 ? '' : 'es'} with recorded costs${demo ? ' (demo data)' : ''}.` : 'No product AI costs are recorded yet.' })()} AI Control shows which client runs each routine.`
  if (/next|recommend|should/.test(t) && scoped) return `For ${scoped.name}: ${scoped.nextAction}. ${scoped.blockers.length ? 'Blocker: ' + scoped.blockers[0] + '.' : 'No blockers recorded.'}`
  if (/autonom/.test(t)) return `Portfolio autonomy is measured from tasks completed without intervention, not from how many agents exist. ${demo ? 'Last month 452 of 583 operating tasks (78%) finished without you (demo data).' : 'It shows once routines have run and there is a record to measure.'} Raise autonomy per business, agent, playbook or routine in Settings.`
  if (/consult|external|own/.test(t) && !demo) return 'Consulting clients and external organizations live on the Ecosystem map. They are never counted as product revenue, and internal savings are never revenue either.'
  if (demo && /harborline|shiftwatch|consult/.test(t)) return 'Harborline and Shiftwatch are external relationships, and Harborline owns Shiftwatch. Neither is a portfolio business. Consulting revenue belongs to Demo Holdings, LLC and is reported separately from product revenue.'
  return `I answer from the data on screen with scripted replies. Try asking what needs your attention, why revenue is unverified${demo ? ', where Leakwatch stands' : ''}, or what to do next for the selected business.`
}
const SUGGEST: Record<string, string[]> = {
  default: ['What needs my attention today?', 'Why is revenue unverified?', 'How is autonomy measured?'],
  finance: ['Why is revenue unverified?', 'What does AI cost me?', 'How is consulting treated?'],
  'ai-control': ['What does AI cost me?', 'Can an AI approve its own request?', 'What needs my attention today?'],
  'ai-workforce': ['What does AI cost me?', 'How is autonomy measured?', 'What needs my attention today?'],
  business: ['What should I do next here?', 'Why is revenue unverified?', 'How is autonomy measured?'],
  approvals: ['What needs my attention today?', 'What does AI cost me?'],
}
export function Assistant() {
  const { assistantOpen, set, route, scope, businesses } = useStore()
  const [msgs, setMsgs] = React.useState<Msg[]>([])
  const [text, setText] = React.useState('')
  const end = React.useRef<HTMLDivElement>(null)
  const ask = (q: string) => { if (!q.trim()) return; setMsgs((m) => [...m, { from: 'you', text: q }, { from: 'ai', text: answer(q) }]); setText(''); setTimeout(() => end.current?.scrollIntoView({ behavior: 'smooth' }), 30) }
  if (!assistantOpen) return null
  const ctxBiz = businesses.find((b) => b.id === (route.page === 'business' ? route.bizId : scope))
  return (
    <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[340px] flex-col border-l border-border bg-card shadow-pop xl:static xl:z-auto xl:shadow-none" aria-label="AI assistant">
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="flex items-center gap-1.5 text-[12.5px] font-semibold"><Sparkles className="size-3.5 text-primary" />Assistant</span>
        <Button variant="ghost" size="icon-sm" onClick={() => set({ assistantOpen: false })} aria-label="Close assistant"><X /></Button>
      </div>
      <div className="border-b border-border px-3 py-2 text-[11.5px] text-muted-foreground">Context: <b className="font-medium text-foreground">{pageLabel(route.page)}</b> · {ctxBiz ? ctxBiz.name : 'All businesses'}</div>
      <div className="scroll-thin flex-1 space-y-2.5 overflow-y-auto p-3">
        {msgs.length === 0 && <p className="text-xs leading-relaxed text-muted-foreground">I read what is on this screen and the portfolio state behind it. Answers are scripted (no model calls) and never invent revenue or customers.</p>}
        {msgs.map((m, i) => <div key={i} className={cn('max-w-[92%] rounded-lg px-2.5 py-2 text-[12.5px] leading-relaxed', m.from === 'you' ? 'ml-auto bg-foreground text-background' : 'bg-muted')}>{m.text}</div>)}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-1.5 border-t border-border px-3 py-2">{(SUGGEST[route.page] ?? SUGGEST.default).map((q) => <button key={q} onClick={() => ask(q)} className="rounded-full border border-border px-2 py-1 text-[11.5px] text-muted-foreground hover:bg-muted hover:text-foreground">{q}</button>)}</div>
      <form className="flex items-center gap-2 border-t border-border p-3" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
        <input id="assistant-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about this screen" aria-label="Ask the assistant" className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2.5 text-[12.5px] placeholder:text-muted-foreground" />
        <Button type="submit" size="icon" aria-label="Send"><Send /></Button>
      </form>
    </aside>
  )
}

export function SimBar() {
  const { simStep, simGo, resetSim, simOpen, set, runs, settings } = useStore()
  // The Leakwatch walkthrough exists only with demo data.
  if (!simOpen || settings.mode !== 'demo') return null
  const cur = simStep > 0 ? SIM_STEPS[simStep - 1] : null
  const next = simStep < 12 ? SIM_STEPS[simStep] : null
  const busy = runs.some((r) => r.bizId === 'leakwatch' && r.status === 'running' && r.kind !== 'playbook')
  return (
    <div style={{ pointerEvents: "auto" }} className="sim-hatch relative z-[70] flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-sim/40 bg-card px-3 py-2">
      <Badge variant="sim" className="font-mono uppercase tracking-wider"><FlaskConical />Simulation</Badge>
      <div className="flex items-center gap-[3px]" aria-hidden="true">{SIM_STEPS.map((_, i) => <button key={i} tabIndex={-1} onClick={() => i + 1 <= simStep + 1 && simGo(i + 1)} className={cn('h-1.5 w-3.5 rounded-full', i < simStep ? 'bg-sim' : i === simStep ? 'bg-sim/40' : 'bg-border')} />)}</div>
      <div className="min-w-0 flex-1 basis-56 text-[12.5px] leading-snug">
        {cur ? <><span className="num font-mono text-[11px] text-muted-foreground">{simStep}/12</span> <b className="font-semibold">{cur.title}.</b> <span className="text-muted-foreground">{cur.desc}</span></> : <><b className="font-semibold">Leakwatch lifecycle walkthrough.</b> <span className="text-muted-foreground">Twelve steps from weekly research to executive briefing. Nothing here is real: no purchases, posts or charges.</span></>}
      </div>
      <div className="flex items-center gap-1.5">
        {simStep > 0 && <Tooltip content="Reset the simulation"><Button variant="ghost" size="icon-sm" onClick={resetSim} aria-label="Reset simulation"><RotateCcw /></Button></Tooltip>}
        {next ? <Button size="sm" onClick={() => simGo(simStep + 1)}>{simStep === 0 ? 'Start walkthrough' : busy ? `Skip ahead: ${next.title}` : `Next: ${next.title}`}<ArrowRight /></Button> : <Badge variant="success"><Check />Walkthrough complete</Badge>}
        <Button variant="ghost" size="icon-sm" onClick={() => set({ simOpen: false })} aria-label="Hide simulation bar"><X /></Button>
      </div>
    </div>
  )
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed bottom-16 left-1/2 z-[80] flex w-full max-w-md -translate-x-1/2 flex-col items-center gap-2 px-4" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cn('pointer-events-auto flex items-start gap-2 rounded-lg border bg-popover px-3 py-2 text-[12.5px] shadow-pop animate-in fade-in-0 slide-in-from-bottom-2', t.tone === 'danger' ? 'border-danger/50' : t.tone === 'warning' ? 'border-warning/50' : 'border-border')}>
          <StatusDot kind={t.tone === 'success' ? 'done' : t.tone === 'warning' ? 'blocked' : t.tone === 'danger' ? 'error' : 'info'} />{t.text}
        </div>
      ))}
    </div>
  )
}
