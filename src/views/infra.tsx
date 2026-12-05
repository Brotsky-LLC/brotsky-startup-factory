'use client'
import { AGENTS, HISTORY, INTEGRATIONS, KNOWLEDGE_TYPES, MCP_SERVERS, MONTHS_PAST, OTHER_ENTITIES } from '@/lib/live'
import * as React from 'react'
import { addEdge, Background, Controls, Handle, MarkerType, MiniMap, Position, ReactFlow, useEdgesState, useNodesState, type Connection, type Edge, type Node, type NodeProps } from '@xyflow/react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip as RTooltip, XAxis, YAxis } from 'recharts'
import { ArrowRight, Bot, Check, Copy, GitBranch, Hand, Library, OctagonX, Play, Plus, RotateCcw, Search, Sparkles, Trash2, Wand2 } from 'lucide-react'
import { AgentChip, AIBrief, AutonomyBadge, AutonomyPicker, AXIS, BasisBadge, BizMark, BizName, ChartTip, DL, Empty, GRID, KindBadge, Legend, PageHeader, Segmented, Stat, StatusDot } from '@/components/common'
import { Tooltip } from '@/components/kit/tooltip'
import { RecordTags, TagFilter } from '@/components/record-tags'
import { layoutTasks, RunView } from '@/components/Workflow'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, SheetContent } from '@/components/kit/dialog'
import { Field, Input, Textarea } from '@/components/kit/input'
import { Select } from '@/components/kit/select'
import { Switch } from '@/components/kit/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/kit/tabs'
import { DataTable } from '@/components/kit/data-table'
import { AUTONOMY, KIND_LABEL, type Autonomy, type EntityKind } from '@/data/core'
import { PortfolioOverview } from '@/components/integrations/PortfolioOverview'
import type { IntegrationsOverview } from '@/server/integrations/types'
import type { Playbook, TaskDef } from '@/data/workflows'
import { autonomyScore, hasHistory } from '@/lib/metrics'
import { cn, uid, usd } from '@/lib/utils'
import { useStore } from '@/store'
import { InlineMarkdown, Markdown } from '@/components/markdown'
import * as Act from '@/app/actions'

/* ---------------------------------- Ecosystem ---------------------------------- */
type RelType = 'ownership' | 'infrastructure' | 'data' | 'marketing' | 'external'
const REL: Record<RelType, { label: string; color: string; dash?: string }> = {
  ownership: { label: 'Ownership', color: 'var(--foreground)' },
  infrastructure: { label: 'Infrastructure', color: 'var(--chart-2)' },
  data: { label: 'Data exchange', color: 'var(--chart-4)', dash: '2 4' },
  marketing: { label: 'Marketing', color: 'var(--chart-1)' },
  external: { label: 'External relationship', color: 'var(--muted-foreground)', dash: '6 4' },
}
type EcoData = { name: string; mark: string; hue: number; kind: EntityKind; tagline: string; dim: boolean; active: boolean; simulated?: boolean }
const SIDES = [['top', Position.Top], ['bottom', Position.Bottom], ['left', Position.Left], ['right', Position.Right]] as const
function EcoNode({ data }: NodeProps<Node<EcoData>>) {
  const k = data.kind
  return (
    <div className={cn('w-[176px] rounded-lg border px-2.5 py-2 transition-opacity', k === 'parent' ? 'border-foreground bg-foreground text-background' : k === 'orchestrator' ? 'border-primary bg-primary-soft' : k === 'proposed' ? 'border-dashed border-border-strong bg-card' : k === 'external' || k === 'client' ? 'border-border bg-muted' : 'border-border-strong bg-card', data.active && 'ring-2 ring-primary ring-offset-2 ring-offset-[var(--subtle)]', data.dim && 'opacity-30')}>
      {SIDES.map(([id, pos]) => <React.Fragment key={id}><Handle id={`s-${id}`} type="source" position={pos} className="!size-1 !border-0 !bg-transparent" /><Handle id={`t-${id}`} type="target" position={pos} className="!size-1 !border-0 !bg-transparent" /></React.Fragment>)}
      <div className="flex items-center gap-2"><BizMark biz={{ ...data, kind: k === 'parent' ? undefined : k }} size={22} className={k === 'parent' ? '!text-background' : undefined} /><div className="min-w-0"><div className="truncate text-[12.5px] font-semibold leading-tight">{data.name}</div><div className={cn('truncate text-[10.5px]', k === 'parent' ? 'opacity-70' : 'text-muted-foreground')}>{KIND_LABEL[k]}{data.simulated ? ' · simulated' : ''}</div></div></div>
    </div>
  )
}
const ecoTypes = { eco: EcoNode }
const POS: Record<string, [number, number]> = { holdco: [470, 0], consulting: [40, 30], 'founder-blog': [40, 150], harborline: [900, 20], shiftwatch: [900, 140], factory: [470, 170], mergeboat: [80, 360], postpuffin: [340, 360], echofinch: [600, 360], tackpin: [860, 360], 'gridline': [210, 540], leakwatch: [730, 540] }

/** Places nodes the demo layout does not know: the company on top, the factory under it, businesses in rows, other entities on the sides. */
function autoLayout(ids: { id: string; kind: EntityKind }[]): Record<string, [number, number]> {
  const out: Record<string, [number, number]> = {}
  const W = 230
  const center = 470
  const biz = ids.filter((e) => e.kind === 'owned' || e.kind === 'internal' || e.kind === 'proposed')
  const left = ids.filter((e) => e.kind === 'client' || e.kind === 'channel')
  const right = ids.filter((e) => e.kind === 'external' || e.kind === 'managed')
  ids.filter((e) => e.kind === 'parent').forEach((e) => { out[e.id] = [center, 0] })
  ids.filter((e) => e.kind === 'orchestrator').forEach((e) => { out[e.id] = [center, 170] })
  const perRow = 4
  biz.forEach((e, i) => { const row = Math.floor(i / perRow); const inRow = Math.min(perRow, biz.length - row * perRow); out[e.id] = [center - ((inRow - 1) * W) / 2 + (i % perRow) * W, 360 + row * 180] })
  left.forEach((e, i) => { out[e.id] = [center - 2 * W - 30, i * 120] })
  right.forEach((e, i) => { out[e.id] = [center + 2 * W + 30, i * 120] })
  return out
}

export function Ecosystem() {
  const { businesses, focusNodeId, set, nav, relationships, settings } = useStore()
  const demo = settings.mode === 'demo'
  const company = settings.companyName ?? 'Your company'
  const [sel, setSel] = React.useState<string | null>(focusNodeId)
  const [types, setTypes] = React.useState<Record<RelType, boolean>>({ ownership: true, infrastructure: true, data: true, marketing: true, external: true })
  React.useEffect(() => { if (focusNodeId) { setSel(focusNodeId); set({ focusNodeId: null }) } }, [focusNodeId, set])
  const entities = React.useMemo(() => {
    // Outside the demo, the company and the factory are drawn from settings. They are not stored as business data.
    const frame = demo ? [] : [
      { id: 'company', name: company, kind: 'parent' as EntityKind, mark: company.slice(0, 1).toUpperCase(), hue: 262, tagline: 'Parent company', description: `${company} owns the businesses below.`, simulated: false },
      { id: 'factory', name: 'Startup Factory', kind: 'orchestrator' as EntityKind, mark: 'SF', hue: 266, tagline: 'Internal operating system', description: 'This app. Holds the portfolio and the rules your AI clients work under.', simulated: false },
    ]
    return [...frame, ...OTHER_ENTITIES.map((e) => ({ ...e, simulated: false })), ...businesses.map((b) => ({ id: b.id, name: b.name, kind: b.kind, mark: b.mark, hue: b.hue, tagline: b.tagline, description: b.description, simulated: !!b.simulated }))]
  }, [businesses, demo, company])
  const rels = React.useMemo(() => {
    const ids = new Set(entities.map((e) => e.id))
    const out: { from: string; to: string; type: RelType; label: string; derived?: boolean }[] = relationships.filter((r) => ids.has(r.from) && ids.has(r.to)).map((r) => ({ from: r.from, to: r.to, type: r.type, label: r.label }))
    if (!demo) {
      // Facts that follow from each business's ownership kind, so they are drawn without being stored twice.
      for (const b of businesses) {
        if ((b.kind === 'owned' || b.kind === 'internal') && !out.some((r) => r.type === 'ownership' && r.to === b.id)) out.push({ from: 'company', to: b.id, type: 'ownership', label: 'Owns', derived: true })
        out.push({ from: 'factory', to: b.id, type: 'data', label: b.kind === 'proposed' ? 'Researching and validating' : 'Tracks and reports', derived: true })
      }
      if (businesses.length) out.push({ from: 'company', to: 'factory', type: 'ownership', label: 'Operates', derived: true })
    }
    return out
  }, [relationships, businesses, entities, demo])
  const layout = React.useMemo(() => (demo && entities.every((e) => POS[e.id]) ? POS : autoLayout(entities)), [entities, demo])
  const visible = rels.filter((r) => types[r.type])
  const linked = new Set(sel ? visible.filter((r) => r.from === sel || r.to === sel).flatMap((r) => [r.from, r.to]) : [])
  const p = (id: string): [number, number] => layout[id] ?? [0, 0]
  const nodes: Node<EcoData>[] = entities.map((e) => ({ id: e.id, type: 'eco', position: { x: p(e.id)[0], y: p(e.id)[1] }, data: { name: e.name, mark: e.mark, hue: e.hue, kind: e.kind, tagline: e.tagline, simulated: e.simulated, active: sel === e.id, dim: !!sel && sel !== e.id && !linked.has(e.id) }, draggable: true }))
  const edges: Edge[] = visible.map((r, i) => {
    const a = p(r.from), b = p(r.to); const dy = b[1] - a[1], dx = b[0] - a[0]
    const [sh, th] = Math.abs(dy) > 70 ? (dy > 0 ? ['s-bottom', 't-top'] : ['s-top', 't-bottom']) : dx > 0 ? ['s-right', 't-left'] : ['s-left', 't-right']
    const hot = !!sel && (r.from === sel || r.to === sel)
    const proposed = r.type === 'data' && entities.find((e) => e.id === r.to)?.kind === 'proposed'
    return { id: `${r.from}-${r.to}-${r.type}-${i}`, source: r.from, target: r.to, sourceHandle: sh, targetHandle: th, type: Math.abs(dy) > 70 ? 'default' : 'smoothstep', label: hot ? r.label : undefined, labelStyle: { fontSize: 10, fill: 'var(--foreground)' }, labelBgStyle: { fill: 'var(--card)' }, labelBgPadding: [4, 2] as [number, number], labelBgBorderRadius: 3, style: { stroke: REL[r.type].color, strokeWidth: hot ? 2 : 1.1, strokeDasharray: proposed ? '3 5' : REL[r.type].dash, opacity: sel ? (hot ? 1 : 0.08) : r.type === 'ownership' ? 0.75 : 0.45 }, markerEnd: { type: MarkerType.ArrowClosed, width: 11, height: 11, color: REL[r.type].color }, zIndex: hot ? 10 : 0 }
  })
  const [n, setN, onNodesChange] = useNodesState(nodes)
  React.useEffect(() => { setN((cur) => nodes.map((x) => ({ ...x, position: cur.find((c) => c.id === x.id)?.position ?? x.position }))) }, [sel, businesses, types]) // eslint-disable-line
  const ent = entities.find((e) => e.id === sel)
  const provides = visible.filter((r) => r.from === sel), consumes = visible.filter((r) => r.to === sel)
  const isBiz = businesses.some((b) => b.id === sel)
  return (
    <>
      <PageHeader title="Ecosystem" desc="How your businesses, infrastructure and outside relationships work together. Select an entity to highlight what it provides and what it depends on. Drag to rearrange, scroll to zoom.">
        {sel && <Button variant="outline" size="sm" onClick={() => setSel(null)}>Clear selection</Button>}
      </PageHeader>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="label-caps mr-1">Connection types</span>
        {(Object.keys(REL) as RelType[]).map((t) => <button key={t} aria-pressed={types[t]} onClick={() => setTypes((x) => ({ ...x, [t]: !x[t] }))} className={cn('inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs transition-opacity', types[t] ? 'border-border-strong bg-card' : 'border-border opacity-45')}><svg width="22" height="6" aria-hidden="true"><line x1="0" y1="3" x2="22" y2="3" stroke={REL[t].color} strokeWidth="2" strokeDasharray={REL[t].dash} /></svg>{REL[t].label}</button>)}
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <div className="h-[640px] overflow-hidden rounded-lg border border-border bg-subtle">
          <ReactFlow nodes={n} edges={edges} onNodesChange={onNodesChange} nodeTypes={ecoTypes} onNodeClick={(_, node) => setSel(node.id === sel ? null : node.id)} onPaneClick={() => setSel(null)} fitView fitViewOptions={{ padding: 0.08 }} minZoom={0.3} maxZoom={1.6} nodesConnectable={false}>
            <Background gap={20} size={1} color="var(--border)" /><Controls showInteractive={false} position="bottom-right" />
            <MiniMap pannable zoomable position="bottom-left" nodeColor="var(--border-strong)" maskColor="color-mix(in oklab, var(--background) 70%, transparent)" style={{ width: 130, height: 86 }} />
          </ReactFlow>
        </div>
        <Card className="self-start">
          {ent ? <>
            <CardHeader><div className="flex items-center gap-2"><BizMark biz={ent} size={26} /><div><div className="text-[13px] font-semibold">{ent.name}</div><KindBadge kind={ent.kind} simulated={ent.simulated} /></div></div></CardHeader>
            <CardContent className="space-y-3.5">
              <Markdown className="text-[12.5px] leading-relaxed text-muted-foreground">{ent.description}</Markdown>
              {[['Provides to', provides, 'to'], ['Consumes from / depends on', consumes, 'from']].map(([title, list, key]) => <section key={title as string}><h3 className="label-caps mb-1.5">{title as string}</h3>{(list as typeof provides).length === 0 ? <p className="text-xs text-muted-foreground">Nothing in the visible connection types.</p> : <ul className="space-y-1">{(list as typeof provides).map((r, i) => { const o = entities.find((e) => e.id === r[key as 'to' | 'from'])!; return <li key={i}><button onClick={() => setSel(o.id)} className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-muted"><span className="h-0 w-3 shrink-0 border-t-2" style={{ borderColor: REL[r.type].color, borderStyle: REL[r.type].dash ? 'dashed' : 'solid' }} /><span className="font-medium">{o.name}</span><span className="min-w-0 flex-1 truncate text-muted-foreground">{r.label}</span></button></li> })}</ul>}</section>)}
              {isBiz && <Button variant="outline" size="sm" className="w-full" onClick={() => nav('business', ent.id)}>Open workspace<ArrowRight /></Button>}
              {(ent.kind === 'external' || ent.kind === 'client' || ent.kind === 'managed') && <p className="rounded bg-muted p-2 text-xs text-muted-foreground">Not owned by {demo ? 'Demo Holdings' : company}. Excluded from portfolio revenue, costs and autonomy.</p>}
            </CardContent></> : <>
            <CardHeader><CardTitle>How to read the map</CardTitle></CardHeader>
            <CardContent className="space-y-2.5 text-[12.5px] leading-relaxed">
              {demo ? <>
                <p><b>Demo Holdings, LLC</b> is the parent. <b>Startup Factory</b> sits in the center and orchestrates every business.</p>
                <p><b>Mergeboat, Postpuffin, Echofinch and Tackpin</b> are products that also serve the rest of the portfolio. <b>Gridline</b> is shared frontend infrastructure.</p>
                <p><b>Dashed nodes</b> are proposed ventures. <b>Grey nodes</b> are consulting clients and external relationships. Harborline owns Shiftwatch, and Demo Holdings owns neither.</p>
              </> : <>
                <p><b>{company}</b> is the parent. <b>Startup Factory</b> is this app.</p>
                <p><b>Dashed nodes</b> are proposed ventures. <b>Grey nodes</b> are consulting clients and external relationships, which are never counted in portfolio totals.</p>
                <p>Ownership and tracking links follow from each business’s kind. Every other connection is a relationship an AI client proposed (set_relationship) and you accepted.</p>
                {businesses.length === 0 && OTHER_ENTITIES.length === 0 && <p className="rounded-md border border-dashed border-border-strong p-2 text-xs text-muted-foreground">Nothing on the map yet. Businesses and entities appear after you accept them in setup.</p>}
              </>}
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-border bg-border"><Stat label="Owned businesses" value={businesses.filter((b) => b.kind === 'owned').length} /><Stat label="Service links" value={rels.filter((r) => !r.derived && (r.type === 'infrastructure' || r.type === 'marketing' || r.type === 'data')).length} /></div>
            </CardContent></>}
        </Card>
      </div>
    </>
  )
}

/* ---------------------------------- Playbooks ---------------------------------- */
type StepData = { task: TaskDef; selected: boolean }
function StepNode({ data }: NodeProps<Node<StepData>>) {
  const t = data.task
  return (
    <div className={cn('w-[212px] rounded-md border bg-card px-2.5 py-1.5 text-[11.5px] shadow-sm', data.selected ? 'border-primary ring-1 ring-primary' : t.approval ? 'border-warning/70' : 'border-border-strong')}>
      <Handle type="target" position={Position.Left} className="!size-2 !border !border-border-strong !bg-card" />
      <div className="line-clamp-2 font-medium leading-tight">{t.name}</div>
      <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground"><span className="truncate">{AGENTS.find((a) => a.id === t.agentId)?.role}</span><span className="num shrink-0 font-mono">${t.cost.toFixed(2)}</span></div>
      {t.approval && <div className="mt-1 flex items-center gap-1 text-[10.5px] text-warning"><Hand className="size-3" />Approval: {t.approval}</div>}
      <Handle type="source" position={Position.Right} className="!size-2 !border !border-border-strong !bg-card" />
    </div>
  )
}
const stepTypes = { step: StepNode }

function PlaybookEditor({ pb }: { pb: Playbook }) {
  const { updatePlaybook, toast } = useStore()
  const [selId, setSelId] = React.useState<string | null>(null)
  const { pos } = React.useMemo(() => layoutTasks(pb.steps), [pb.steps])
  const mk = React.useCallback((sid: string | null): Node<StepData>[] => pb.steps.map((t) => ({ id: t.id, type: 'step', position: pos[t.id], data: { task: t, selected: sid === t.id } })), [pb.steps, pos])
  const mkE = React.useCallback((): Edge[] => pb.steps.flatMap((t) => t.deps.map((d) => ({ id: `${d}-${t.id}`, source: d, target: t.id, type: 'smoothstep', style: { stroke: 'var(--border-strong)', strokeWidth: 1.2 }, markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12, color: 'var(--border-strong)' } }))), [pb.steps])
  const [nodes, setNodes, onNodesChange] = useNodesState(mk(null))
  const [edges, setEdges, onEdgesChange] = useEdgesState(mkE())
  React.useEffect(() => { setNodes((cur) => mk(selId).map((x) => ({ ...x, position: cur.find((c) => c.id === x.id)?.position ?? x.position }))); setEdges(mkE()) }, [pb.steps, selId]) // eslint-disable-line
  const setSteps = (steps: TaskDef[]) => updatePlaybook(pb.id, { steps })
  const onConnect = (c: Connection) => { if (!c.source || !c.target || c.source === c.target) return; setEdges((e) => addEdge(c, e)); setSteps(pb.steps.map((t) => (t.id === c.target && !t.deps.includes(c.source!) ? { ...t, deps: [...t.deps, c.source!] } : t))) }
  const onEdgesDelete = (del: Edge[]) => setSteps(pb.steps.map((t) => ({ ...t, deps: t.deps.filter((d) => !del.some((e) => e.source === d && e.target === t.id)) })))
  const sel = pb.steps.find((t) => t.id === selId)
  const patch = (p: Partial<TaskDef>) => setSteps(pb.steps.map((t) => (t.id === selId ? { ...t, ...p } : t)))
  const add = () => { const id = uid('s'); const last = pb.steps[pb.steps.length - 1]; setSteps([...pb.steps, { id, name: 'New step', group: 'Playbook', agentId: 'ops', deps: last ? [last.id] : [], dur: 2, cost: 0.5 }]); setSelId(id) }
  const remove = () => { setSteps(pb.steps.filter((t) => t.id !== selId).map((t) => ({ ...t, deps: t.deps.filter((d) => d !== selId) }))); setSelId(null); toast('Step removed', 'info') }
  return (
    <div className="grid gap-3 lg:grid-cols-[1fr_260px]">
      <div className="h-[400px] overflow-hidden rounded-md border border-border bg-subtle">
        <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect} onEdgesDelete={onEdgesDelete} nodeTypes={stepTypes} onNodeClick={(_, n) => setSelId(n.id)} onPaneClick={() => setSelId(null)} fitView fitViewOptions={{ padding: 0.12 }} minZoom={0.3}>
          <Background gap={18} size={1} color="var(--border)" /><Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>
      </div>
      <div className="rounded-md border border-border p-3">
        <div className="mb-2 flex items-center justify-between"><span className="label-caps">{sel ? 'Edit step' : 'Workflow editor'}</span><Button variant="outline" size="xs" onClick={add}><Plus />Add step</Button></div>
        {sel ? (
          <div className="space-y-2.5">
            <Field label="Task" htmlFor="st-name"><Input id="st-name" value={sel.name} onChange={(e) => patch({ name: e.target.value })} /></Field>
            <Field label="Assigned agent" htmlFor="st-agent"><Select id="st-agent" value={sel.agentId} onChange={(v) => patch({ agentId: v })} options={AGENTS.map((a) => ({ value: a.id, label: a.role }))} /></Field>
            <Field label="Required tool" htmlFor="st-tool"><Input id="st-tool" value={sel.tool ?? ''} onChange={(e) => patch({ tool: e.target.value })} placeholder="For example: GitHub" /></Field>
            <Field label="Estimated cost ($)" htmlFor="st-cost"><Input id="st-cost" type="number" min={0} step={0.1} value={sel.cost} onChange={(e) => patch({ cost: Number(e.target.value) })} /></Field>
            <div className="flex items-center justify-between text-xs"><label htmlFor="st-appr" className="text-muted-foreground">Approval checkpoint</label><Switch id="st-appr" checked={!!sel.approval} onCheckedChange={(v) => patch({ approval: v ? 'Founder approval' : undefined })} /></div>
            <div className="text-[11px] text-muted-foreground">Depends on: {sel.deps.map((d) => pb.steps.find((t) => t.id === d)?.name).join(', ') || 'nothing (starts immediately)'}</div>
            <Button variant="destructive-outline" size="xs" onClick={remove}><Trash2 />Remove step</Button>
          </div>
        ) : <p className="text-xs leading-relaxed text-muted-foreground">Select a step to edit it. Drag from a step’s right handle to another step’s left handle to add a dependency. Steps with no dependency between them run in parallel. Select a connection and press Backspace to remove it.</p>}
      </div>
    </div>
  )
}

export function Playbooks() {
  const { playbooks } = useStore()
  if (playbooks.length) return <PlaybookWorkspace />
  return (
    <>
      <PageHeader title="Playbooks" desc="Standard operating procedures that agents execute. Every run records what it cost and what it taught, and proposes changes to the next version." />
      <Card>
        <CardHeader><CardTitle>Start from a template</CardTitle><span className="text-[12px] text-muted-foreground">Adopt the procedures that fit your company, or start from a blank one.</span></CardHeader>
        <PlaybookLibrary />
      </Card>
    </>
  )
}

/** The built-in playbook templates, adoptable in place. */
function PlaybookLibrary({ onAdopted, hideAdopted }: { onAdopted?: (id: string) => void; hideAdopted?: boolean }) {
  const { library, call } = useStore()
  const [busy, setBusy] = React.useState<string | null>(null)
  const items = library.playbooks.filter((p) => !hideAdopted || p.state !== 'adopted').sort((a, b) => Number(b.state === 'suggested') - Number(a.state === 'suggested'))
  const adopt = async (id: string) => {
    setBusy(id)
    const r = await call(Act.setTemplateAction('playbook', id, true))
    setBusy(null)
    if (r?.ok) onAdopted?.(id)
  }
  const blank = async () => {
    setBusy('blank')
    const id = await useStore.getState().addPlaybook()
    setBusy(null)
    if (id) onAdopted?.(id)
  }
  return (
    <CardContent className="py-0">
      <ul className="divide-y divide-border">
        {items.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5 text-[12.5px]">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 font-medium">{p.name}<Badge variant="outline">{p.category}</Badge>{p.state === 'suggested' && <Badge variant="info">Suggested</Badge>}</div>
              {p.description && <div className="line-clamp-2 text-[12px] text-muted-foreground">{p.description}</div>}
            </div>
            {p.state === 'adopted' ? <Badge variant="success"><Check />Adopted</Badge> : <Button size="xs" variant="outline" disabled={busy !== null} onClick={() => void adopt(p.id)}><Plus />{busy === p.id ? 'Adopting…' : 'Adopt'}</Button>}
          </li>
        ))}
        {items.length === 0 && <li className="py-3 text-[12.5px] text-muted-foreground">Every built-in playbook is adopted.</li>}
        <li className="flex items-center gap-3 py-2.5 text-[12.5px]">
          <div className="min-w-0 flex-1"><div className="font-medium">Blank playbook</div><div className="text-[12px] text-muted-foreground">Write your own procedure step by step.</div></div>
          <Button size="xs" variant="outline" disabled={busy !== null} onClick={() => void blank()}><Plus />{busy === 'blank' ? 'Creating…' : 'Create'}</Button>
        </li>
      </ul>
    </CardContent>
  )
}

/** The instructions a founder pastes into an AI client to run a playbook there. */
function playbookPrompt(pb: Playbook, target: string) {
  const inputs = pb.inputs.map((i) => `- ${i.label}: ${i.value}`).join('\n')
  return [
    `Run the Startup Factory playbook “${pb.name}” (${pb.version}) for ${target}.`,
    '',
    `1. Call the Startup Factory tool get_playbook with playbook_id "${pb.id}" and read every step, dependency and approval checkpoint.`,
    `2. Work the steps in dependency order${inputs ? ' with these inputs:\n' + inputs : '.'}`,
    '3. At each approval checkpoint, call request_approval and stop until get_approval_decision says it was approved. Never spend money, publish or change production without an approved request.',
    `4. Success means: ${pb.success.join('; ') || 'the outcome described in the playbook'}.`,
    `5. If something fails: ${pb.failure} Retry policy: ${pb.retry}.`,
    '6. Finish with a short summary of what was done, what it cost and what should change in the next version of this playbook.',
  ].join('\n')
}

function PlaybookWorkspace() {
  const { playbooks, businesses, executePlaybook, duplicatePlaybook, updatePlaybook, runs, focusNodeId, set, toast, settings, call } = useStore()
  const [libraryOpen, setLibraryOpen] = React.useState(false)
  const [promptOpen, setPromptOpen] = React.useState(false)
  const demo = settings.mode === 'demo'
  const [selId, setSelId] = React.useState(focusNodeId && playbooks.some((p) => p.id === focusNodeId) ? focusNodeId : playbooks[0].id)
  React.useEffect(() => { if (focusNodeId && playbooks.some((p) => p.id === focusNodeId)) { setSelId(focusNodeId); set({ focusNodeId: null }) } }, [focusNodeId]) // eslint-disable-line
  const [q, setQ] = React.useState('')
  const [target, setTarget] = React.useState(demo ? 'mergeboat' : 'portfolio')
  const pb = playbooks.find((p) => p.id === selId) ?? playbooks[0]
  const run = runs.find((r) => r.kind === 'playbook' && r.playbookId === pb.id)
  const cost = pb.steps.reduce((s, t) => s + t.cost, 0)
  const bump = () => { const m = pb.version.match(/v(\d+)\.(\d+)/); const v = m ? `v${m[1]}.${Number(m[2]) + 1}` : 'v1.0'; updatePlaybook(pb.id, { version: v }); toast(`Saved as ${v}`) }
  const create = async () => { const id = await useStore.getState().addPlaybook(); if (id) { setSelId(id); toast('Blank playbook created') } }
  const remove = async () => {
    const r = await call(Act.setTemplateAction('playbook', pb.id, false))
    if (r?.ok) { setSelId(playbooks.find((p) => p.id !== pb.id)?.id ?? ''); toast(`Removed “${pb.name}”. It is back in the template library.`) }
  }
  const targetName = target === 'portfolio' ? 'the whole portfolio' : businesses.find((b) => b.id === target)?.name ?? 'the portfolio'
  const prompt = playbookPrompt(pb, targetName)
  const copyPrompt = () => { try { void navigator.clipboard?.writeText(prompt).then(() => toast('Prompt copied. Paste it into a connected AI client.'), () => setPromptOpen(true)) } catch { setPromptOpen(true) } }
  return (
    <>
      <PageHeader title="Playbooks" desc="Standard operating procedures that agents execute. Every run records what it cost and what it taught, and proposes changes to the next version.">
        <Button size="sm" variant="outline" onClick={() => setLibraryOpen(true)}><Library />Template library</Button>
        <Button size="sm" onClick={create}><Plus />New playbook</Button>
      </PageHeader>
      <Dialog open={libraryOpen} onOpenChange={setLibraryOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Playbook templates</DialogTitle><DialogDescription>Adopt a built-in procedure. You can edit it after adopting.</DialogDescription></DialogHeader>
          <DialogBody className="p-0"><PlaybookLibrary hideAdopted onAdopted={(id) => { setSelId(id); setLibraryOpen(false) }} /></DialogBody>
        </DialogContent>
      </Dialog>
      <Dialog open={promptOpen} onOpenChange={setPromptOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Run “{pb.name}” with an AI client</DialogTitle><DialogDescription>Paste this into Claude, ChatGPT, Cursor or another client connected to Startup Factory in AI Control.</DialogDescription></DialogHeader>
          <DialogBody><Textarea aria-label="Playbook prompt" readOnly className="min-h-64 font-mono text-[11.5px]" value={prompt} onFocus={(e) => e.currentTarget.select()} /></DialogBody>
          <DialogFooter><Button variant="outline" onClick={() => setPromptOpen(false)}>Close</Button><Button onClick={copyPrompt}><Copy />Copy</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
        <Card className="self-start">
          <div className="border-b border-border p-2"><div className="relative"><Search className="absolute left-2 top-2.5 size-3.5 text-muted-foreground" /><Input id="pb-search" aria-label="Search playbooks" className="pl-7" placeholder="Search playbooks" value={q} onChange={(e) => setQ(e.target.value)} /></div></div>
          <div className="scroll-thin max-h-[640px] overflow-y-auto">{playbooks.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())).map((p) => <button key={p.id} onClick={() => setSelId(p.id)} className={cn('flex w-full flex-col gap-0.5 border-b border-border px-3 py-2 text-left last:border-0 hover:bg-subtle', p.id === pb.id && 'bg-muted hover:bg-muted')}><span className="flex items-center gap-1.5 text-[12.5px] font-medium">{runs.some((r) => r.playbookId === p.id && r.status === 'running') && <span className="live-dot size-1.5 shrink-0 rounded-full bg-primary" />}{p.name}</span><span className="flex items-center gap-2 text-[11px] text-muted-foreground"><span>{p.category}</span><span className="font-mono">{p.version}</span><span>{p.steps.length} steps</span><span className="ml-auto">{p.runs.length} runs</span></span></button>)}</div>
        </Card>
        <div className="min-w-0 space-y-4">
          <Card>
            <CardHeader className="items-start">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Input id="pb-name" aria-label="Playbook name" className="h-8 w-auto min-w-64 border-transparent bg-transparent px-1 text-base font-semibold hover:border-border" value={pb.name} onChange={(e) => updatePlaybook(pb.id, { name: e.target.value })} /><Badge variant="outline" className="font-mono">{pb.version}</Badge><Badge>{pb.category}</Badge></div><p className="mt-0.5 px-1 text-xs text-muted-foreground">{pb.description}</p></div>
              <div className="flex flex-wrap items-center gap-1.5"><Button variant="outline" size="sm" onClick={() => duplicatePlaybook(pb.id)}><Copy />Duplicate</Button><Button variant="outline" size="sm" onClick={bump}><GitBranch />Save new version</Button><Tooltip content="Remove from your playbooks. Built-in ones go back to the template library."><Button variant="ghost" size="sm" aria-label="Remove playbook" onClick={() => void remove()}><Trash2 /></Button></Tooltip></div>
            </CardHeader>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-border px-3.5 py-2.5 text-xs">
              <span className="flex items-center gap-2 text-muted-foreground">Autonomy<AutonomyPicker value={pb.autonomy} onChange={(v) => updatePlaybook(pb.id, { autonomy: v })} /></span>
              <span className="text-muted-foreground">Estimated cost <b className="num font-mono text-foreground">${cost.toFixed(2)}</b></span>
              <span className="text-muted-foreground">Approval checkpoints <b className="num text-foreground">{pb.steps.filter((s) => s.approval).length}</b></span>
              <span className="ml-auto flex items-center gap-2"><span className="text-muted-foreground">Execute against</span><Select ariaLabel="Target business" className="h-7 w-44 text-xs" value={target} onChange={setTarget} options={[{ value: 'portfolio', label: 'Whole portfolio' }, ...businesses.map((b) => ({ value: b.id, label: b.name }))]} />{demo && <Button size="sm" variant="outline" onClick={() => executePlaybook(pb.id, target)}><Play />Simulate</Button>}<Button size="sm" onClick={() => setPromptOpen(true)}><Bot />Run with AI client</Button></span>
            </div>
            <CardContent>
              <Tabs defaultValue="workflow">
                <TabsList><TabsTrigger value="workflow">Workflow editor</TabsTrigger><TabsTrigger value="config">Configuration</TabsTrigger><TabsTrigger value="history">Execution history ({pb.runs.length})</TabsTrigger><TabsTrigger value="lessons">Lessons ({pb.lessons.length})</TabsTrigger></TabsList>
                <TabsContent value="workflow"><PlaybookEditor key={pb.id} pb={pb} /></TabsContent>
                <TabsContent value="config">
                  <div className="grid gap-4 md:grid-cols-2">
                    <section><h3 className="label-caps mb-2">Configurable inputs</h3><div className="space-y-2">{pb.inputs.map((inp, i) => <Field key={inp.key} label={inp.label} htmlFor={`inp-${inp.key}`}><Input id={`inp-${inp.key}`} value={inp.value} onChange={(e) => updatePlaybook(pb.id, { inputs: pb.inputs.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} /></Field>)}</div></section>
                    <section className="space-y-3"><div><h3 className="label-caps mb-1.5">Success criteria</h3><ul className="space-y-1 text-[12.5px]">{pb.success.map((s) => <li key={s} className="flex gap-2"><Check className="mt-0.5 size-3.5 shrink-0 text-success" />{s}</li>)}</ul></div>
                      <Field label="Failure handling" htmlFor="pb-fail"><Textarea id="pb-fail" className="min-h-12" value={pb.failure} onChange={(e) => updatePlaybook(pb.id, { failure: e.target.value })} /></Field>
                      <Field label="Retry policy" htmlFor="pb-retry"><Input id="pb-retry" value={pb.retry} onChange={(e) => updatePlaybook(pb.id, { retry: e.target.value })} /></Field></section>
                    <section className="md:col-span-2"><h3 className="label-caps mb-1.5">Tasks, agents and tools</h3><div className="overflow-hidden rounded-md border border-border"><DataTable label="Playbook tasks" data={pb.steps} columns={[
                      { key: 'name', header: 'Task', className: 'font-medium' },
                      { key: 'agentId', header: 'Agent', render: (_, t) => <AgentChip id={t.agentId} /> },
                      { key: 'tool', header: 'Tool', className: 'text-muted-foreground', render: (_, t) => t.tool ?? 'Startup Factory' },
                      { key: 'deps', header: 'Runs after', className: 'text-xs text-muted-foreground', render: (_, t) => t.deps.length ? t.deps.map((d) => pb.steps.find((x) => x.id === d)?.name).join(', ') : 'Starts immediately' },
                      { key: 'cost', header: 'Cost', className: 'num text-right font-mono', render: (_, t) => `$${t.cost.toFixed(2)}` },
                      { key: 'approval', header: 'Checkpoint', render: (_, t) => t.approval ? <Badge variant="warning">{t.approval}</Badge> : <span className="text-muted-foreground">None</span> },
                    ]} /></div></section>
                  </div>
                </TabsContent>
                <TabsContent value="history">{pb.runs.length === 0 ? <Empty title="No runs recorded yet">{demo ? 'Simulate this playbook against a business to create its first run.' : 'Use “Run with AI client” to run it in a connected client. Lessons the client records appear in the Lessons tab.'}</Empty> : <div className="overflow-hidden rounded-md border border-border"><DataTable label="Playbook runs" data={pb.runs} columns={[
                  { key: 'when', header: 'When', className: 'text-xs' },
                  { key: 'biz', header: 'Business' },
                  { key: 'result', header: 'Result', render: (_, r) => <Badge variant={r.result === 'Succeeded' ? 'success' : r.result === 'Failed' ? 'danger' : 'warning'}>{r.result}</Badge> },
                  { key: 'cost', header: 'Cost', className: 'num text-right font-mono', render: (_, r) => `$${r.cost.toFixed(2)}` },
                  { key: 'note', header: 'Note', className: 'text-xs text-muted-foreground' },
                ]} /></div>}</TabsContent>
                <TabsContent value="lessons">{pb.lessons.length === 0 ? <Empty title="No lessons recorded yet">After each run, the Operations Manager agent records what happened and proposes changes here.</Empty> : <div className="space-y-2.5">{pb.lessons.map((l, i) => <div key={i} className="rounded-md border border-border p-3 text-[12.5px]"><div className="flex gap-2"><Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" /><div><p><b>Observed.</b> {l.text}</p><p className="mt-1"><b>Proposed for the next version.</b> {l.proposed}</p></div></div><div className="mt-2 flex gap-2 pl-5"><Button size="xs" onClick={() => { updatePlaybook(pb.id, { lessons: pb.lessons.filter((_, j) => j !== i) }); bump() }}><Wand2 />Apply and save new version</Button><Button variant="ghost" size="xs" onClick={() => updatePlaybook(pb.id, { lessons: pb.lessons.filter((_, j) => j !== i) })}>Dismiss</Button></div></div>)}</div>}</TabsContent>
              </Tabs>
            </CardContent>
          </Card>
          {run && <RunView run={run} height={300} />}
        </div>
      </div>
    </>
  )
}

/* -------------------------------- Knowledge Base ------------------------------- */
const K_GROUP: Record<string, string> = { 'Strategic decision': 'Decision records', 'Architecture decision': 'Decision records', 'Founder preference': 'Decision records', 'Failed experiment': 'Experiment results', 'Validation result': 'Experiment results', 'Pricing experiment': 'Experiment results', 'Acquisition strategy': 'Experiment results' }
export function KnowledgeBase() {
  const { knowledge, recordTags, focusNodeId, set, toast, settings } = useStore()
  const demo = settings.mode === 'demo'
  const [q, setQ] = React.useState('')
  const [group, setGroup] = React.useState('All')
  const [type, setType] = React.useState('all')
  const [tag, setTag] = React.useState('')
  const [openId, setOpenId] = React.useState<string | null>(focusNodeId && knowledge.some((k) => k.id === focusNodeId) ? focusNodeId : null)
  React.useEffect(() => { if (focusNodeId) set({ focusNodeId: null }) }, [focusNodeId, set])
  const [adding, setAdding] = React.useState(false)
  const [f, setF] = React.useState({ title: '', type: KNOWLEDGE_TYPES[0], summary: '' })
  const tagsFor = (id: string) => recordTags[`knowledge:${id}`] ?? []
  const list = knowledge.filter((k) => (group === 'All' || (K_GROUP[k.type] ?? 'Documents') === group) && (type === 'all' || k.type === type)
    && (!tag || tagsFor(k.id).includes(tag)) && [k.title, k.summary, k.body, ...k.tags, ...tagsFor(k.id)].join(' ').toLowerCase().includes(q.toLowerCase()))
  const doc = knowledge.find((k) => k.id === openId)
  return (
    <>
      <PageHeader title="Knowledge" accent="Base" desc="What the company has learned from running its businesses. Agents retrieve from here before they recommend or act, so the same mistake is not paid for twice.">
        <Button size="sm" onClick={() => setAdding(true)}><Plus />Record a lesson</Button>
      </PageHeader>
      <div className="mb-4 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Entries" value={knowledge.length} sub={`${new Set(knowledge.map((k) => k.type)).size} of ${KNOWLEDGE_TYPES.length} categories in use`} /><Stat label="Agent retrievals (30 days)" value={knowledge.reduce((s, k) => s + k.usedBy, 0)} basis={demo ? 'sample' : undefined} sub="Looked up before acting" /><Stat label="Failed experiments recorded" value={knowledge.filter((k) => k.type === 'Failed experiment').length} sub="Kept so they are not repeated" /><Stat label="Founder preferences" value={knowledge.filter((k) => k.type === 'Founder preference').length} sub="Applied to every recommendation" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader className="gap-y-2">
            <div className="relative min-w-52 flex-1"><Search className="absolute left-2 top-2.5 size-3.5 text-muted-foreground" /><Input id="kb-search" aria-label="Search the knowledge base" className="pl-7" placeholder="Search decisions, experiments, patterns and preferences" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <Segmented ariaLabel="Group" value={group} onChange={setGroup} options={['All', 'Documents', 'Decision records', 'Experiment results'].map((g) => ({ value: g, label: g }))} />
            <Select ariaLabel="Category" value={type} onChange={setType} className="w-48" options={[{ value: 'all', label: 'All categories' }, ...KNOWLEDGE_TYPES.map((t) => ({ value: t, label: t }))]} />
            <TagFilter tags={knowledge.flatMap((d) => tagsFor(d.id))} value={tag} onChange={setTag} />
          </CardHeader>
          {list.length === 0 ? <div className="p-3.5"><Empty title="Nothing found">Try a broader search, or record the lesson so the next agent finds it.</Empty></div> : list.map((k) => (
            <button key={k.id} onClick={() => setOpenId(k.id)} className="block w-full border-b border-border px-3.5 py-2.5 text-left last:border-0 hover:bg-subtle">
              <div className="flex flex-wrap items-center gap-2"><span className="text-[12.5px] font-medium">{k.title}</span><Badge variant={k.type === 'Failed experiment' ? 'danger' : k.type === 'Founder preference' ? 'primary' : 'outline'}>{k.type}</Badge>{k.tags.includes('simulated') && <Badge variant="sim">Simulated</Badge>}</div>
              <p className="mt-0.5 text-xs text-muted-foreground"><InlineMarkdown>{k.summary}</InlineMarkdown></p>
              <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground"><span>{k.biz}</span><span>{k.date}</span><span>Retrieved {k.usedBy} times</span></div>
            </button>))}
        </Card>
        <div className="space-y-4">
          <AIBrief title={q ? `Summary for “${q}”` : 'Knowledge summary'}>
            {list.length === 0 ? <p className="text-muted-foreground">No entries to summarize.</p> : <>{list.slice(0, 3).map((k) => <p key={k.id}><InlineMarkdown>{k.summary}</InlineMarkdown></p>)}{list.length > 3 && <p className="text-muted-foreground">Plus {list.length - 3} more matching entries.</p>}</>}
          </AIBrief>
          <Card><CardHeader><CardTitle>What is stored</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-1.5">{KNOWLEDGE_TYPES.map((t) => <button key={t} onClick={() => setType(type === t ? 'all' : t)}><Badge variant={type === t ? 'primary' : 'outline'}>{t} · {knowledge.filter((k) => k.type === t).length}</Badge></button>)}</CardContent></Card>
        </div>
      </div>
      <Dialog open={!!doc} onOpenChange={(o) => !o && setOpenId(null)}>{doc && <SheetContent><DialogHeader><DialogTitle className="text-base">{doc.title}</DialogTitle><DialogDescription>{doc.type} · {doc.biz} · {doc.date}</DialogDescription></DialogHeader><DialogBody className="space-y-4"><AIBrief title="Summary"><p><InlineMarkdown>{doc.summary}</InlineMarkdown></p></AIBrief><Markdown className="max-w-[65ch] text-[13px] leading-relaxed">{doc.body}</Markdown><RecordTags key={doc.id} kind="knowledge" id={doc.id} name={doc.title} /><div className="flex flex-wrap gap-1.5">{doc.tags.map((t) => <Badge key={t} className="font-mono">{t}</Badge>)}</div><p className="text-xs text-muted-foreground">Retrieved by agents {doc.usedBy} times in the last 30 days (sample).</p></DialogBody></SheetContent>}</Dialog>
      <Dialog open={adding} onOpenChange={setAdding}><DialogContent><DialogHeader><DialogTitle>Record a lesson</DialogTitle><DialogDescription>Agents will retrieve this before related work.</DialogDescription></DialogHeader>
        <form className="contents" onSubmit={(e) => { e.preventDefault(); if (!f.title.trim() || !f.summary.trim()) return; useStore.getState().addKnowledge({ title: f.title, type: f.type, summary: f.summary }); setAdding(false); setF({ title: '', type: KNOWLEDGE_TYPES[0], summary: '' }); toast('Recorded in the knowledge base') }}>
          <DialogBody className="space-y-3"><Field label="Title" htmlFor="k-title"><Input id="k-title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field><Field label="Category" htmlFor="k-type"><Select id="k-type" value={f.type} onChange={(v) => setF({ ...f, type: v })} options={KNOWLEDGE_TYPES.map((t) => ({ value: t, label: t }))} /></Field><Field label="What was learned" htmlFor="k-sum"><Textarea id="k-sum" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></Field></DialogBody>
          <DialogFooter><Button type="button" variant="ghost" onClick={() => setAdding(false)}>Cancel</Button><Button type="submit" disabled={!f.title.trim() || !f.summary.trim()}>Save</Button></DialogFooter></form></DialogContent></Dialog>
    </>
  )
}

/* --------------------------------- Integrations -------------------------------- */
/** Catalogue rows covered by the live portfolio overview instead. */
const PRIORITY_IDS = new Set(['github', 'vercel', 'neon', 'stripe', 'prlane', 'mentionmoth', 'blabadoo'])
export function Integrations({ overview }: { overview: Promise<IntegrationsOverview> }) {
  const { agents, updateAgent, settings } = useStore()
  const demo = settings.mode === 'demo'
  const [open, setOpen] = React.useState<string | null>('factory-core')
  const [schema, setSchema] = React.useState<string | null>(null)
  const others = INTEGRATIONS.filter((i) => !PRIORITY_IDS.has(i.id))
  return (
    <>
      <PageHeader title="Integrations" desc="Live, read-only status from PRLane, MentionMoth, Blabadoo, Stripe, Neon, Vercel and GitHub across the portfolio. Providers are read on the server with credentials kept there; nothing here changes a provider." />
      <Tabs defaultValue="portfolio">
        <TabsList><TabsTrigger value="portfolio">Portfolio overview</TabsTrigger><TabsTrigger value="other">Other tools</TabsTrigger><TabsTrigger value="mcp">MCP servers</TabsTrigger></TabsList>
        <TabsContent value="portfolio"><PortfolioOverview overview={overview} /></TabsContent>
        <TabsContent value="other">
          <Card><CardHeader><CardTitle>Other tools</CardTitle><span className="text-[11px] text-muted-foreground">No live adapter yet. Nothing is read from these.</span></CardHeader>
            {others.length === 0 ? <div className="p-3.5"><Empty title="No other tools in the catalogue" /></div> : others.map((i) => (
              <div key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3.5 py-2.5 last:border-0">
                <span className="min-w-40 flex-1 text-[12.5px] font-medium">{i.name}<span className="ml-2 text-[11px] font-normal text-muted-foreground">{i.category}</span></span>
                <span className="line-clamp-1 max-w-80 text-xs text-muted-foreground">{i.capabilities.join(', ')}</span>
                {demo ? <Badge variant="sim">{i.status}</Badge> : <Badge variant="dashed">No live adapter</Badge>}
              </div>
            ))}
          </Card>
        </TabsContent>
        <TabsContent value="mcp">
          <Card><CardHeader><CardTitle>MCP server management</CardTitle></CardHeader>
            {MCP_SERVERS.map((m) => { const users = agents.filter((a) => a.mcp.includes(m.id)); return (
              <div key={m.id} className="border-b border-border last:border-0">
                <div className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
                  <button className="flex min-w-0 flex-1 basis-48 items-center gap-2 text-left" onClick={() => setOpen(open === m.id ? null : m.id)} aria-expanded={open === m.id}><StatusDot kind={m.status === 'Healthy' ? 'done' : m.status === 'Degraded' ? 'blocked' : 'proposed'} /><span className="font-mono text-[12.5px] font-medium">{m.name}</span><Badge variant="outline">{m.transport}</Badge><Badge variant={m.status === 'Healthy' ? 'success' : m.status === 'Degraded' ? 'warning' : 'dashed'}>{m.status}</Badge></button>
                  <span className="font-mono text-[11px] text-muted-foreground">{m.credential}</span>
                  <span className="text-xs text-muted-foreground">{m.tools.length} tools · {users.length} agents</span>
                </div>
                {open === m.id && <div className="grid gap-3 border-t border-border bg-subtle px-3.5 py-3 lg:grid-cols-[1.4fr_1fr]">
                  <div><div className="label-caps mb-1.5">Tools</div>{m.tools.map((t) => <div key={t.name} className="mb-1.5 rounded-md border border-border bg-card p-2 last:mb-0"><div className="flex items-center justify-between gap-2"><span className="font-mono text-xs font-medium">{t.name}</span><Button variant="ghost" size="xs" onClick={() => setSchema(schema === m.id + t.name ? null : m.id + t.name)}>{schema === m.id + t.name ? 'Hide schema' : 'Inspect schema'}</Button></div><p className="text-xs text-muted-foreground">{t.desc}</p>{schema === m.id + t.name && <pre className="scroll-thin mt-1.5 overflow-x-auto rounded bg-muted p-2 font-mono text-[11px] leading-relaxed">{t.schema.replace(/, /g, ',\n  ').replace('{ ', '{\n  ').replace(' }', '\n}')}</pre>}</div>)}</div>
                  <div><div className="label-caps mb-1.5">Assign to agents</div><div className="flex flex-wrap gap-1.5">{agents.map((a) => { const on = a.mcp.includes(m.id); return <button key={a.id} aria-pressed={on} onClick={() => updateAgent(a.id, { mcp: on ? a.mcp.filter((x) => x !== m.id) : [...a.mcp, m.id] })} className={cn('rounded-full border px-2 py-0.5 text-[11.5px]', on ? 'border-primary bg-primary-soft' : 'border-dashed border-border-strong text-muted-foreground hover:text-foreground')}>{a.role}</button> })}</div><p className="mt-2 text-[11px] text-muted-foreground">Credentials are masked and never shown. In this prototype no credential is stored at all.</p></div>
                </div>}
              </div>) })}
          </Card>
        </TabsContent>
      </Tabs>
    </>
  )
}

/* ----------------------------- Settings and autonomy ---------------------------- */
const CAPS: [string, Autonomy, boolean][] = [['Create preview deployments', 4, false], ['Merge patch dependency updates', 4, false], ['Generate SEO pages and open a pull request', 4, false], ['Publish social posts', 3, false], ['Send outreach email', 3, false], ['Deploy to production', 3, false], ['Run database migrations', 3, false], ['Purchase domains', 3, true], ['Change product pricing', 2, true], ['Issue refunds', 2, true], ['Discontinue a business', 2, true]]
export function SettingsPage() {
  const { businesses, updateBiz, agents, updateAgent, playbooks, updatePlaybook, routines, updateRoutine, emergencyStop, toggleEmergency, theme, set, resetSim, toast, nav, settings } = useStore()
  const demo = settings.mode === 'demo'
  const [caps, setCaps] = React.useState(CAPS.map((c) => c[1]))
  const [editing, setEditing] = React.useState<string | null>(null)
  const auto = autonomyScore()
  const H = HISTORY as Required<typeof HISTORY>
  const data = hasHistory() && H.autonomousTasks && H.humanTasks ? MONTHS_PAST.map((m, i) => ({ month: m, autonomous: H.autonomousTasks[i], human: H.humanTasks[i], score: Math.round((H.autonomousTasks[i] / Math.max(1, H.autonomousTasks[i] + H.humanTasks[i])) * 100) })) : []
  const addRoutine = async () => { const id = await useStore.getState().addRoutine(); if (id) setEditing(id) }
  return (
    <>
      <PageHeader title="Settings" accent="and autonomy" desc="How much the system may do without you, what runs on a schedule, and the controls that stop everything.">
        <Button variant={emergencyStop ? 'destructive' : 'destructive-outline'} size="sm" onClick={toggleEmergency}><OctagonX />{emergencyStop ? 'Release emergency stop' : 'Emergency stop'}</Button>
      </PageHeader>
      <Tabs defaultValue="autonomy">
        <TabsList><TabsTrigger value="autonomy">Autonomy</TabsTrigger><TabsTrigger value="automations">Automations</TabsTrigger><TabsTrigger value="general">General</TabsTrigger></TabsList>
        <TabsContent value="autonomy" className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[360px_1fr]">
            <Card><CardHeader><CardTitle>Portfolio autonomy score</CardTitle>{auto && <BasisBadge basis={demo ? 'sample' : 'actual'} />}</CardHeader><CardContent>
              <div className="flex items-end gap-3"><span className="num text-5xl font-extrabold leading-none tracking-tight">{auto ? `${auto.score}%` : '—'}</span>{auto && data.length > 0 && <span className="pb-1 text-xs text-muted-foreground">up from {data[0].score}% in {data[0].month}</span>}</div>
              {auto ? <p className="mt-3 text-[12.5px] leading-relaxed"><b className="num">{auto.autonomous}</b> of <b className="num">{auto.autonomous + auto.human}</b> operating tasks last month finished with no human step.</p> : <p className="mt-3 text-[12.5px] leading-relaxed text-muted-foreground">Not measured yet. The score is computed from routine runs that AI clients finish, once there are some.</p>}
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">The score counts completed work. Adding agents or switching levels to L4 does not move it. Only tasks that actually finish without intervention do.</p>
            </CardContent></Card>
            <Card><CardHeader><CardTitle>Tasks completed per month</CardTitle><Legend items={[{ label: 'Without intervention', color: 'var(--chart-1)' }, { label: 'Needed a human step', color: 'var(--chart-6)' }]} /></CardHeader><CardContent>{data.length === 0 ? <div className="flex h-44 items-center justify-center rounded-md border border-dashed border-border-strong px-6 text-center text-xs text-muted-foreground">No task history yet. Each month appears once AI clients have finished routine runs in it.</div> : <div className="h-44"><ResponsiveContainer width="100%" height="100%"><AreaChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}><CartesianGrid {...GRID} /><XAxis dataKey="month" {...AXIS} /><YAxis {...AXIS} /><RTooltip content={<ChartTip />} /><Area dataKey="human" name="Needed a human step" stackId="a" stroke="var(--chart-6)" fill="var(--chart-6)" fillOpacity={0.35} isAnimationActive={false} /><Area dataKey="autonomous" name="Without intervention" stackId="a" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.35} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>}</CardContent></Card>
          </div>
          <div className="grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">{([1, 2, 3, 4] as Autonomy[]).map((l) => <div key={l} className="bg-card p-3.5"><div className="flex items-center gap-2"><AutonomyBadge level={l} /><span className="text-[12.5px] font-semibold">{AUTONOMY[l].label}</span></div><p className="mt-1 text-xs text-muted-foreground">{AUTONOMY[l].desc}</p></div>)}</div>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card><CardHeader><CardTitle>By business</CardTitle></CardHeader>{businesses.length === 0 && <div className="p-3.5"><Empty title="No businesses yet" /></div>}{businesses.map((b) => <div key={b.id} className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2 last:border-0"><BizName id={b.id} className="text-[12.5px]" /><AutonomyPicker value={b.autonomy} max={b.kind === 'proposed' ? 2 : 4} onChange={(v) => updateBiz(b.id, { autonomy: v })} /></div>)}</Card>
            <Card><CardHeader><CardTitle>By capability</CardTitle><span className="text-[11.5px] text-muted-foreground">Locked capabilities can never reach L4</span></CardHeader>{CAPS.map(([name, , locked], i) => <div key={name} className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2 last:border-0"><span className="text-[12.5px]">{name}{locked && <Badge variant="danger" className="ml-2">Always asks</Badge>}</span><AutonomyPicker value={caps[i]} max={locked ? 3 : 4} onChange={(v) => setCaps((c) => c.map((x, j) => (j === i ? v : x)))} /></div>)}</Card>
            <Card><CardHeader><CardTitle>By agent</CardTitle></CardHeader><div className="scroll-thin max-h-80 overflow-y-auto">{agents.length === 0 && <div className="p-3.5"><Empty title="No agent roles adopted yet" /></div>}{agents.map((a) => <div key={a.id} className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2 last:border-0"><AgentChip id={a.id} className="text-[12.5px]" /><span className="flex items-center gap-3"><span className="num font-mono text-[11px] text-muted-foreground">{a.unassisted === null ? 'not measured' : `${a.unassisted}% unassisted`}</span><AutonomyPicker value={a.autonomy} onChange={(v) => updateAgent(a.id, { autonomy: v })} /></span></div>)}</div></Card>
            <Card><CardHeader><CardTitle>By playbook</CardTitle></CardHeader><div className="scroll-thin max-h-80 overflow-y-auto">{playbooks.length === 0 && <div className="p-3.5"><Empty title="No playbooks adopted yet" /></div>}{playbooks.map((p) => <div key={p.id} className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2 last:border-0"><span className="truncate text-[12.5px]">{p.name}</span><AutonomyPicker value={p.autonomy} onChange={(v) => updatePlaybook(p.id, { autonomy: v })} /></div>)}</div></Card>
          </div>
        </TabsContent>
        <TabsContent value="automations">
          <Card><CardHeader><CardTitle>Recurring routines and event triggers</CardTitle><span className="flex gap-2"><Button variant="outline" size="xs" onClick={() => useStore.getState()._router?.push('/onboarding?step=routines')}>Add from templates</Button><Button size="xs" onClick={addRoutine}><Plus />New automation</Button></span></CardHeader>
            {routines.map((r) => (
              <div key={r.id} className="border-b border-border last:border-0">
                <div className="flex flex-wrap items-center gap-3 px-3.5 py-2.5">
                  <Switch checked={r.enabled} onCheckedChange={(v) => updateRoutine(r.id, { enabled: v })} aria-label={`Enable ${r.name}`} />
                  <div className="min-w-0 flex-1 basis-56"><div className="text-[12.5px] font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.trigger === 'Schedule' ? r.schedule : r.trigger} · if: {r.condition.toLowerCase()}</div></div>
                  <AgentChip id={r.agentId} className="w-44 text-xs" /><AutonomyBadge level={r.autonomy} /><span className="num w-16 text-right font-mono text-xs">{usd(r.budget, { cents: true })}</span>
                  <Button variant="ghost" size="xs" onClick={() => setEditing(editing === r.id ? null : r.id)}>{editing === r.id ? 'Done' : 'Configure'}</Button>
                </div>
                {editing === r.id && <div className="grid gap-3 border-t border-border bg-subtle px-3.5 py-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Name" htmlFor={`rn-${r.id}`}><Input id={`rn-${r.id}`} value={r.name} onChange={(e) => updateRoutine(r.id, { name: e.target.value })} /></Field>
                  <Field label="Schedule" htmlFor={`rs-${r.id}`}><Input id={`rs-${r.id}`} value={r.schedule} onChange={(e) => updateRoutine(r.id, { schedule: e.target.value })} /></Field>
                  <Field label="Trigger" htmlFor={`rt-${r.id}`}><Select id={`rt-${r.id}`} value={r.trigger} onChange={(v) => updateRoutine(r.id, { trigger: v })} options={['Schedule', 'CI check failed or merge conflict detected', 'Stripe: payment failed', 'Budget above 90%', 'New feedback pin'].map((x) => ({ value: x, label: x }))} /></Field>
                  <Field label="Condition" htmlFor={`rc-${r.id}`}><Input id={`rc-${r.id}`} value={r.condition} onChange={(e) => updateRoutine(r.id, { condition: e.target.value })} /></Field>
                  <Field label="Assigned agent" htmlFor={`ra-${r.id}`}><Select id={`ra-${r.id}`} value={r.agentId} onChange={(v) => updateRoutine(r.id, { agentId: v })} options={agents.map((a) => ({ value: a.id, label: a.role }))} /></Field>
                  <Field label="External spend cap per run ($)" htmlFor={`rb-${r.id}`}><Input id={`rb-${r.id}`} type="number" min={0} step={0.5} value={r.budget} onChange={(e) => updateRoutine(r.id, { budget: Number(e.target.value) })} /></Field>
                  <Field label="Notify" htmlFor={`rno-${r.id}`}><Select id={`rno-${r.id}`} value={['Command Center', 'Approvals', 'Briefing', 'Only on failure', 'Only on change', 'Weekly digest'].includes(r.notify) ? r.notify : 'Briefing'} onChange={(v) => updateRoutine(r.id, { notify: v })} options={['Command Center', 'Approvals', 'Briefing', 'Only on failure', 'Only on change', 'Weekly digest'].map((x) => ({ value: x, label: x }))} /></Field>
                  <div className="flex flex-col gap-1"><span className="text-xs font-medium text-muted-foreground">Autonomy</span><AutonomyPicker value={r.autonomy} onChange={(v) => updateRoutine(r.id, { autonomy: v })} /></div>
                </div>}
              </div>))}
          </Card>
        </TabsContent>
        <TabsContent value="general">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card><CardHeader><CardTitle>Appearance</CardTitle></CardHeader><CardContent><Segmented ariaLabel="Theme" value={theme} onChange={(v) => set({ theme: v })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }]} /></CardContent></Card>
            <Card><CardHeader><CardTitle>Company and setup</CardTitle><Badge variant={demo ? 'sim' : 'success'}>{demo ? 'Demo data' : 'Live data'}</Badge></CardHeader><CardContent className="space-y-2.5 text-[12.5px]">
              <DL rows={[['Company', settings.companyName ?? <span className="text-muted-foreground">Not set</span>], ['Founder', settings.founderName ?? <span className="text-muted-foreground">Not set</span>], ['Setup', settings.onboardedAt ? `Finished ${new Date(settings.onboardedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}` : 'Not finished']]} />
              <p className="text-xs text-muted-foreground">{demo ? 'The demo company is loaded. Its numbers are sample data, and the Leakwatch walkthrough is a simulation.' : 'Everything here is stored in your local Postgres. It holds only what you entered or accepted. Nothing is sent anywhere and no external action is taken.'}</p>
              <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => useStore.getState()._router?.push('/onboarding')}>Open setup<ArrowRight /></Button>
                {demo && <><Button variant="outline" size="sm" onClick={resetSim}><RotateCcw />Reset the Leakwatch simulation</Button><Button variant="outline" size="sm" onClick={() => { set({ simOpen: true }); toast('Walkthrough bar shown', 'info') }}>Show walkthrough bar</Button></>}</div>
            </CardContent></Card>
            <Card className="lg:col-span-2"><CardHeader><CardTitle>Lifecycle and governance</CardTitle></CardHeader><CardContent className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => nav('startup-pipeline')}>Stage requirements<ArrowRight /></Button><Button variant="outline" size="sm" onClick={() => nav('approvals')}>Approval policies and spending limits<ArrowRight /></Button><Button variant="outline" size="sm" onClick={() => nav('businesses')}>Review milestones<ArrowRight /></Button></CardContent></Card>
          </div>
        </TabsContent>
      </Tabs>
    </>
  )
}
