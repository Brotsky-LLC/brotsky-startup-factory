'use client'
import type * as React from 'react'
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'

function Table({ className, ...props }: React.ComponentProps<'table'>) {
  return (
    <div data-slot="table-container" className="scroll-thin w-full overflow-x-auto">
      <table data-slot="table" className={cn('w-full caption-bottom border-collapse text-[12.5px]', className)} {...props} />
    </div>
  )
}
function THead({ className, ...props }: React.ComponentProps<'thead'>) { return <TableHeader className={cn('[&_tr]:border-b-0', className)} {...props} /> }
function TBody({ className, ...props }: React.ComponentProps<'tbody'>) { return <TableBody className={cn('before:hidden', className)} {...props} /> }
function TR({ className, ...props }: React.ComponentProps<'tr'>) {
  return <TableRow className={cn('border-b border-border last:border-0 hover:bg-subtle data-[state=selected]:bg-subtle', className)} {...props} />
}
function TH({ className, ...props }: React.ComponentProps<'th'>) {
  return <TableHead className={cn('label-caps h-8 whitespace-nowrap border-b border-border bg-subtle px-3 text-left align-middle', className)} {...props} />
}
function TD({ className, ...props }: React.ComponentProps<'td'>) {
  return <TableCell className={cn('whitespace-normal px-3 py-2 align-middle', className)} {...props} />
}
export { Table, THead, TBody, TR, TH, TD }
