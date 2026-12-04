'use client'
import * as React from 'react'
import { DataTableCore, sortRowsByColumn, type TableColumn } from '@brotskyllc/react-data-table'
import { cn } from '@/lib/utils'

export type DataColumn<T> = TableColumn<T>

// App look for @brotskyllc/react-data-table: compact rows, mono caps headers on a subtle band.
const HEAD = 'label-caps h-8 whitespace-nowrap border-b border-border bg-subtle px-3 py-0 text-muted-foreground align-middle'
const CELL = 'whitespace-normal px-3 py-2 align-middle text-foreground'

type DataTableProps<T> = {
  columns: DataColumn<T>[]
  data: T[]
  /** Accessible name for the table's scroll region. */
  label?: string
  className?: string
  rowClassName?: (row: T) => string
  onRowClick?: (row: T) => void
  emptyState?: React.ReactNode
  footer?: { cells: { key: string; content: React.ReactNode; className?: string }[]; className?: string }
}

/** Every data table in the app goes through this wrapper around @brotskyllc/react-data-table. */
export function DataTable<T>({ columns, data, label, className, rowClassName, onRowClick, emptyState, footer }: DataTableProps<T>) {
  const [sort, setSort] = React.useState<{ field: string | null; order: 'asc' | 'desc' | null }>({ field: null, order: null })
  const styled = React.useMemo(() => columns.map((c) => ({
    ...c,
    className: cn(CELL, c.className),
    headerClassName: cn(HEAD, c.headerClassName),
  })), [columns])
  const sortColumn = styled.find((c) => c.key === sort.field)
  const rows = sortColumn ? sortRowsByColumn({ rows: data, column: sortColumn, order: sort.order as never }) : data
  const onSort = (column: DataColumn<T>) => {
    const field = String(column.key)
    setSort((s) => s.field !== field ? { field, order: 'asc' } : s.order === 'asc' ? { field, order: 'desc' } : { field: null, order: null })
  }
  return (
    <DataTableCore
      columns={styled}
      data={rows}
      sort={sort}
      scrollAreaLabel={label}
      tableClassName={cn('scroll-thin border-collapse text-[12.5px] [&_thead_tr]:hover:bg-transparent', className)}
      rowClassName={(row) => cn('border-border hover:bg-subtle', rowClassName?.(row))}
      onRowClick={onRowClick}
      emptyState={emptyState}
      footer={footer && { ...footer, cells: footer.cells.map((f) => ({ ...f, className: cn(CELL, f.className) })), className: cn('bg-transparent', footer.className) }}
      onSort={onSort}
      onSelectAll={() => {}}
      onRowSelect={() => {}}
    />
  )
}
