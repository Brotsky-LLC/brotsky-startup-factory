'use client'

import { useState, useTransition } from 'react'
import { Tag } from 'lucide-react'
import { setRecordTagsAction } from '@/app/actions'
import { Badge } from '@/components/kit/badge'
import { Button } from '@/components/kit/button'
import { Input } from '@/components/kit/input'
import { Select } from '@/components/kit/select'
import type { TagRecordKind } from '@/data/core'
import { useStore } from '@/store'

export function RecordTags({ kind, id, name }: { kind: TagRecordKind; id: string; name: string }) {
  const { recordTags, call } = useStore()
  const tags = recordTags[`${kind}:${id}`] ?? []
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, startSaving] = useTransition()

  if (draft !== null) return <form className="flex flex-wrap items-center gap-1.5" onSubmit={(event) => {
    event.preventDefault()
    startSaving(async () => {
      const tags = draft.split(',').map((tag) => tag.trim()).filter(Boolean)
      if ((await call(setRecordTagsAction(kind, id, tags)))?.ok) setDraft(null)
    })
  }}>
    <Input aria-label={`Tags for ${name}`} className="w-56" placeholder="Comma-separated tags" maxLength={820} value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus />
    <Button type="submit" size="xs" disabled={saving}>Save tags</Button>
    <Button type="button" size="xs" variant="ghost" disabled={saving} onClick={() => setDraft(null)}>Cancel</Button>
  </form>

  return <div className="flex flex-wrap items-center gap-1.5">
    {tags.map((tag) => <Badge key={tag} variant="outline">{tag}</Badge>)}
    <Button size="xs" variant="ghost" aria-label={`Edit tags for ${name}`} onClick={() => setDraft(tags.join(', '))}><Tag />{tags.length ? 'Edit tags' : 'Add tags'}</Button>
  </div>
}

export function TagFilter({ tags, value, onChange }: { tags: string[]; value: string; onChange: (tag: string) => void }) {
  const available = [...new Set(tags)].sort()
  if (!available.length && !value) return null
  return <Select ariaLabel="Filter by tag" value={value} onChange={onChange} options={[
    { value: '', label: 'All tags' },
    ...[...new Set([...available, ...(value ? [value] : [])])].map((tag) => ({ value: tag, label: tag })),
  ]} />
}
