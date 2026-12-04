'use client'
import { AGENTS } from '@/lib/live'
import * as React from 'react'
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { AlertTriangle, Check, CircleDashed, FastForward, Hand, Loader2, Pause, Play } from 'lucide-react'
import type { TaskDef } from '@/data/workflows'
import { AgentChip, StatusDot } from '@/components/common'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/kit/card'
import { Progress } from '@/components/kit/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/kit/tabs'
import { DataTable } from '@/components/kit/data-table'
import { cn } from '@/lib/utils'
import { useStore, type Run, type TaskStatus } from '@/store'

type TaskNodeData = { task: TaskDef; status: TaskStatus | 'proposed'; progress: number; onApprove?: () => void }
const STATUS_STYLE: Record<TaskStatus | 'proposed', string> = {
  pending: 'border-border bg-card text-muted-foreground',
  proposed: 'border-dashed border-border-strong bg-card',
  running: 'border-primary bg-card',
  awaiting: 'border-warning bg-warning-soft',
  error: 'border-danger bg-danger-soft',
  done: 'border-success/50 bg-card',
}
function TaskNode({ data }: NodeProps<Node<TaskNodeData>>) {
  const { task, status, progress, onApprove } = data
  const agent = AGENTS.find((a) => a.id === task.agentId)
  return (
    <div className={cn('w-[212px] rounded-md border px-2.5 py-1.5 text-[11.5px] shadow-sm', STATUS_STYLE[status])}>
      <Handle type="target" position={Position.Left} className="!size-1.5 !border-0 !bg-border-strong" />
      <div className="flex items-start gap-1.5">
        <span className="mt-0.5 shrink-0">
          {status === 'done' ? <Check className="size-3 text-success" /> : status === 'running' ? <Loader2 className="size-3 animate-spin text-primary" /> : status === 'awaiting' ? <Hand className="size-3 text-warning" /> : status === 'error' ? <AlertTriangle className="size-3 text-danger" /> : <CircleDashed className="size-3 text-muted-foreground" />}
        </span>
        <span className="line-clamp-2 font-medium leading-tight text-foreground">{task.name}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
        <span className="truncate">{agent?.role ?? task.agentId}</span>
        <span className="num shrink-0 font-mono">{task.cost ? `$${task.cost.toFixed(2)}` : '$0'}</span>
      </div>
      {status === 'running' && <Progress value={(progress / task.dur) * 100} className="mt-1.5" />}
      {status === 'awaiting' && onApprove && <button onClick={onApprove} className="nodrag mt-1.5 w-full rounded-full bg-warning px-2 py-0.5 text-[10.5px] font-semibold text-primary-foreground">Approve to continue</button>}
      <Handle type="source" position={Position.Right} className="!size-1.5 !border-0 !bg-border-strong" />
    </div>
  )
}
function LaneNode({ data }: NodeProps<Node<{ label: string; count: string }>>) {
  return <div className="label-caps flex w-[110px] flex-col gap-0.5"><span className="text-foreground">{data.label}</span><span>{data.count}</span></div>
}
const nodeTypes = { task: TaskNode, lane: LaneNode }

export function layoutTasks(tasks: TaskDef[]) {
  const depth: Record<string, number> = {}
  const d = (id: string): number => { if (depth[id] !== undefined) return depth[id]; const t = tasks.find((x) => x.id === id); depth[id] = t && t.deps.length ? Math.max(...t.deps.map(d)) + 1 : 0; return depth[id] }
  tasks.forEach((t) => d(t.id))
  const groups = [...new Set(tasks.map((t) => t.group))]
  const pos: Record<string, { x: number; y: number }> = {}
  const lanes: { group: string; y: number }[] = []
  let y = 0
  for (const g of groups) {
    const inG = tasks.filter((t) => t.group === g)
    const byDepth: Record<number, TaskDef[]> = {}
    inG.forEach((t) => { (byDepth[depth[t.id]] ??= []).push(t) })
    const maxStack = Math.max(...Object.values(byDepth).map((a) => a.length))
    lanes.push({ group: g, y })
    Object.entries(byDepth).forEach(([dep, arr]) => arr.forEach((t, i) => { pos[t.id] = { x: (groups.length > 1 ? 130 : 0) + Number(dep) * 250, y: y + i * 74 } }))
    y += maxStack * 74 + 26
  }
  return { pos, lanes, multi: groups.length > 1 }
}

export function WorkflowGraph({ tasks, run, height = 420, className }: { tasks: TaskDef[]; run?: Run; height?: number; className?: string }) {
  const approveTask = useStore((s) => s.approveTask)
  const { pos, lanes, multi } = React.useMemo(() => layoutTasks(tasks), [tasks])
  const nodes: Node[] = React.useMemo(() => [
    ...(multi ? lanes.map((l) => { const inG = tasks.filter((t) => t.group === l.group); const done = run ? inG.filter((t) => run.state[t.id]?.status === 'done').length : 0; return { id: `lane-${l.group}`, type: 'lane', position: { x: 0, y: l.y + 8 }, data: { label: l.group, count: run ? `${done} of ${inG.length} done` : `${inG.length} tasks` }, draggable: false, selectable: false } }) : []),
    ...tasks.map((t) => ({ id: t.id, type: 'task', position: pos[t.id], data: { task: t, status: run ? run.state[t.id]?.status ?? 'pending' : 'proposed', progress: run?.state[t.id]?.progress ?? 0, onApprove: run ? () => approveTask(run.id, t.id) : undefined } satisfies TaskNodeData, draggable: false })),
  ], [tasks, run, pos, lanes, multi, approveTask])
  const edges: Edge[] = React.useMemo(() => tasks.flatMap((t) => t.deps.map((dep) => {
    const st = run?.state[t.id]?.status, src = run?.state[dep]?.status
    const live = st === 'running'
    return { id: `${dep}-${t.id}`, source: dep, target: t.id, type: 'smoothstep', className: live ? 'running' : undefined, style: { stroke: live ? 'var(--primary)' : src === 'done' ? 'var(--success)' : 'var(--border-strong)', strokeWidth: live ? 1.6 : 1.1, opacity: src === 'done' && st === 'done' ? 0.55 : 1 }, markerEnd: { type: MarkerType.ArrowClosed, width: 12, height: 12, color: live ? 'var(--primary)' : 'var(--border-strong)' } }
  })), [tasks, run])
  return (
    <div className={cn('w-full overflow-hidden rounded-md border border-border bg-subtle', className)} style={{ height }}>
      <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} {...(tasks.length > 12 ? { defaultViewport: { x: 12, y: 12, zoom: 0.6 } } : { fitView: true, fitViewOptions: { padding: 0.08 } })} minZoom={0.2} maxZoom={1.5} nodesConnectable={false}>
        <Background gap={18} size={1} color="var(--border)" />
        <Controls showInteractive={false} position="bottom-right" />
      </ReactFlow>
    </div>
  )
}

export const runProgress = (run: Run) => Math.round((run.tasks.filter((t) => run.state[t.id].status === 'done').length / run.tasks.length) * 100)

export function RunView({ run, height = 440 }: { run: Run; height?: number }) {
  const { toggleRun, fastForward, approveTask, emergencyStop } = useStore()
  const pct = runProgress(run)
  const count = (s: TaskStatus) => run.tasks.filter((t) => run.state[t.id].status === s).length
  const awaiting = run.tasks.filter((t) => run.state[t.id].status === 'awaiting')
  const errors = run.tasks.filter((t) => run.state[t.id].status === 'error')
  const logRef = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }) }, [run.logs.length])
  const planned = run.tasks.reduce((s, t) => s + t.cost, 0)
  return (
    <Card>
      <CardHeader className="gap-y-2">
        <div className="flex min-w-0 items-center gap-2">
          <CardTitle className="truncate">{run.title}</CardTitle>
          <Badge variant="sim">Simulated</Badge>
          <Badge variant={run.status === 'done' ? 'success' : run.status === 'paused' ? 'warning' : 'primary'}>{run.status === 'done' ? 'Completed' : run.status === 'paused' ? (emergencyStop ? 'Halted by emergency stop' : 'Paused') : 'Running'}</Badge>
        </div>
        <div className="flex items-center gap-1.5">
          {run.status !== 'done' && <Button variant="outline" size="sm" disabled={emergencyStop} onClick={() => toggleRun(run.id)}>{run.status === 'paused' ? <><Play />Resume</> : <><Pause />Pause</>}</Button>}
          {run.status !== 'done' && <Button variant="ghost" size="sm" onClick={() => fastForward(run.id)}><FastForward />Skip to end</Button>}
        </div>
      </CardHeader>
      <div className="grid grid-cols-2 gap-px border-b border-border bg-border sm:grid-cols-5">
        {[['Progress', `${pct}%`], ['Running', count('running')], ['Completed', `${count('done')} of ${run.tasks.length}`], ['Needs you', awaiting.length], ['External spend', `$${run.cost.toFixed(2)} of $${planned.toFixed(2)}`]].map(([k, v]) => (
          <div key={k as string} className="bg-card px-3.5 py-2"><div className="label-caps">{k}</div><div className={cn('num text-sm font-semibold', k === 'Needs you' && awaiting.length > 0 && 'text-warning')}>{v}</div></div>
        ))}
      </div>
      <Progress value={pct} tone={run.status === 'done' ? 'success' : 'primary'} className="h-0.5 rounded-none" />
      <CardContent className="grid gap-3 xl:grid-cols-[1fr_330px]">
        <Tabs defaultValue="graph" className="min-w-0">
          <TabsList><TabsTrigger value="graph">Workflow</TabsTrigger><TabsTrigger value="tasks">Tasks</TabsTrigger></TabsList>
          <TabsContent value="graph"><WorkflowGraph tasks={run.tasks} run={run} height={height} /></TabsContent>
          <TabsContent value="tasks">
            <div className="scroll-thin overflow-y-auto rounded-md border border-border" style={{ maxHeight: height }}>
              <DataTable label="Workflow tasks" data={run.tasks} columns={[
                { key: 'name', header: 'Task', className: 'font-medium' },
                { key: 'group', header: 'Group', className: 'text-muted-foreground' },
                { key: 'agentId', header: 'Agent', render: (_, t) => <AgentChip id={t.agentId} /> },
                { key: 'deps', header: 'Depends on', className: 'num font-mono text-[11px] text-muted-foreground', render: (_, t) => t.deps.join(', ') || 'None' },
                { key: 'cost', header: 'Cost', className: 'num text-right font-mono', render: (_, t) => `$${t.cost.toFixed(2)}` },
                { key: 'status', header: 'Status', render: (_, t) => { const s = run.state[t.id].status; return <Badge variant={s === 'done' ? 'success' : s === 'running' ? 'primary' : s === 'awaiting' ? 'warning' : s === 'error' ? 'danger' : 'default'}>{s === 'awaiting' ? 'Needs approval' : s === 'pending' ? 'Queued' : s[0].toUpperCase() + s.slice(1)}</Badge> } },
              ]} />
            </div>
          </TabsContent>
        </Tabs>
        <div className="flex min-w-0 flex-col gap-3">
          {(awaiting.length > 0 || errors.length > 0) && (
            <div className="space-y-2">
              {awaiting.map((t) => (
                <div key={t.id} className="rounded-md border border-warning/60 bg-warning-soft p-2.5 text-xs">
                  <div className="mb-1 flex items-center gap-1.5 font-semibold"><Hand className="size-3.5 text-warning" />Approval requested</div>
                  <p className="mb-2 leading-snug">{t.approval}</p>
                  <Button size="xs" onClick={() => approveTask(run.id, t.id)}><Check />Approve</Button>
                </div>
              ))}
              {errors.map((t) => <div key={t.id} className="rounded-md border border-danger/50 bg-danger-soft p-2.5 text-xs"><div className="mb-1 flex items-center gap-1.5 font-semibold"><AlertTriangle className="size-3.5 text-danger" />Error, retrying automatically</div><p className="leading-snug">{t.failOnce}</p></div>)}
            </div>
          )}
          <div className="flex min-h-0 flex-1 flex-col rounded-md border border-border">
            <div className="flex items-center justify-between border-b border-border px-2.5 py-1.5"><span className="label-caps">Execution log</span>{run.status === 'running' && <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><span className="live-dot size-1.5 rounded-full bg-primary" />Live</span>}</div>
            <div ref={logRef} className="scroll-thin overflow-y-auto px-2.5 py-2 font-mono text-[11px] leading-relaxed" style={{ height: Math.max(180, height - (awaiting.length + errors.length) * 90) }}>
              {run.logs.map((l, i) => (
                <div key={i} className="flex gap-2"><span className="num shrink-0 text-muted-foreground">{l.t}</span><StatusDot kind={l.kind} /><span className={cn('min-w-0', l.kind === 'error' && 'text-danger', l.kind === 'blocked' && 'text-warning')}><span className="text-muted-foreground">{AGENTS.find((a) => a.id === l.agentId)?.role ?? 'Founder'}:</span> {l.text}</span></div>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}