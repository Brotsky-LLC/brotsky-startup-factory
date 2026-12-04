import { Activity, Cable, BookOpen, Bot, Building2, Inbox, Kanban, LayoutDashboard, Library, Lightbulb, Megaphone, Network, Newspaper, Plug, Radar, Rocket, Settings, TrendingUp, Wallet, GitPullRequest, type LucideIcon } from 'lucide-react'

export interface NavItem { id: string; label: string; icon: LucideIcon }
export const NAV: { section: string; items: NavItem[] }[] = [
  { section: 'Command', items: [
    { id: 'command-center', label: 'Command Center', icon: LayoutDashboard },
    { id: 'executive-briefing', label: 'Executive Briefing', icon: Newspaper },
    { id: 'approvals', label: 'Approvals', icon: Inbox },
    { id: 'activity', label: 'Activity', icon: Activity },
  ] },
  { section: 'Create', items: [
    { id: 'opportunity-discovery', label: 'Opportunity Discovery', icon: Radar },
    { id: 'idea-of-the-week', label: 'Idea of the Week', icon: Lightbulb },
    { id: 'startup-pipeline', label: 'Startup Pipeline', icon: Kanban },
    { id: 'launch-factory', label: 'Launch Factory', icon: Rocket },
  ] },
  { section: 'Operate', items: [
    { id: 'businesses', label: 'Businesses', icon: Building2 },
    { id: 'ai-workforce', label: 'AI Workforce', icon: Bot },
    { id: 'growth', label: 'Growth & Acquisition', icon: TrendingUp },
    { id: 'engineering', label: 'Engineering', icon: GitPullRequest },
    { id: 'marketing', label: 'Marketing', icon: Megaphone },
    { id: 'finance', label: 'Finance', icon: Wallet },
  ] },
  { section: 'Infrastructure', items: [
    { id: 'ai-control', label: 'AI Control', icon: Cable },
    { id: 'ecosystem', label: 'Ecosystem', icon: Network },
    { id: 'playbooks', label: 'Playbooks', icon: BookOpen },
    { id: 'knowledge-base', label: 'Knowledge Base', icon: Library },
    { id: 'integrations', label: 'Integrations', icon: Plug },
    { id: 'settings-automation', label: 'Settings', icon: Settings },
  ] },
]
export const ALL_NAV = NAV.flatMap((n) => n.items)
export const pageLabel = (id: string) => ALL_NAV.find((n) => n.id === id)?.label ?? (id === 'admin' ? 'Admin' : 'Business')
