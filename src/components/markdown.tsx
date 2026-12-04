import type * as React from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

/**
 * Renders text an AI client wrote (briefings, knowledge entries, run summaries,
 * approval rationales). Clients write Markdown, so showing it raw leaves `##`,
 * `**` and `- ` in the page. Raw HTML in the source is ignored (react-markdown's
 * default), so this is safe for untrusted text.
 */

const blockComponents: Components = {
  h1: ({ node: _n, ...p }) => <h3 className="mt-4 text-[14px] font-semibold first:mt-0" {...p} />,
  h2: ({ node: _n, ...p }) => <h3 className="mt-4 text-[13.5px] font-semibold first:mt-0" {...p} />,
  h3: ({ node: _n, ...p }) => <h4 className="mt-3 text-[13px] font-semibold first:mt-0" {...p} />,
  h4: ({ node: _n, ...p }) => <h5 className="label-caps mt-3 first:mt-0" {...p} />,
  h5: ({ node: _n, ...p }) => <h6 className="label-caps mt-3 first:mt-0" {...p} />,
  h6: ({ node: _n, ...p }) => <h6 className="label-caps mt-3 first:mt-0" {...p} />,
  p: ({ node: _n, ...p }) => <p className="my-2 first:mt-0 last:mb-0" {...p} />,
  ul: ({ node: _n, ...p }) => <ul className="my-2 list-disc space-y-1 pl-5 marker:text-muted-foreground first:mt-0 last:mb-0" {...p} />,
  ol: ({ node: _n, ...p }) => <ol className="my-2 list-decimal space-y-1 pl-5 marker:text-muted-foreground first:mt-0 last:mb-0" {...p} />,
  li: ({ node: _n, ...p }) => <li className="pl-0.5 [&>ol]:my-1 [&>ul]:my-1" {...p} />,
  blockquote: ({ node: _n, ...p }) => <blockquote className="my-2 border-l-2 border-border-strong pl-3 text-muted-foreground" {...p} />,
  hr: () => <hr className="my-4 border-border" />,
  pre: ({ node: _n, ...p }) => <pre className="my-2 overflow-x-auto rounded-md border border-border bg-subtle p-3 font-mono text-[12px] leading-snug [&_code]:bg-transparent [&_code]:p-0" {...p} />,
  table: ({ node: _n, ...p }) => <div className="my-2 overflow-x-auto rounded-md border border-border"><table className="w-full border-collapse text-[12.5px]" {...p} /></div>,
  th: ({ node: _n, ...p }) => <th className="border-b border-border bg-subtle px-2.5 py-1.5 text-left font-medium" {...p} />,
  td: ({ node: _n, ...p }) => <td className="border-b border-border px-2.5 py-1.5 align-top [tr:last-child>&]:border-0" {...p} />,
  input: ({ node: _n, ...p }) => <input className="mr-1.5 translate-y-px accent-primary" {...p} disabled />,
}

const inlineComponents: Components = {
  strong: ({ node: _n, ...p }) => <strong className="font-semibold" {...p} />,
  a: ({ node: _n, href, ...p }) => <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline underline-offset-2 hover:no-underline" {...p} />,
  code: ({ node: _n, className, ...p }) => <code className={cn('rounded bg-muted px-1 py-px font-mono text-[0.92em]', className)} {...p} />,
}

/** Full Markdown: headings, lists, tables, code. For long-form AI text. */
export function Markdown({ children, className }: { children?: string | null; className?: string }) {
  if (!children?.trim()) return null
  return (
    <div className={cn('min-w-0 break-words', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{ ...blockComponents, ...inlineComponents }}>{children}</ReactMarkdown>
    </div>
  )
}

const INLINE_ELEMENTS = ['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'strong', 'em', 'del', 'code', 'a', 'br']
/** Block elements that become plain runs of text, separated by a space. */
const flat = ({ children: c }: { children?: React.ReactNode }) => <>{c} </>
const FLAT = Object.fromEntries(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote'].map((t) => [t, flat])) as Components

/**
 * Inline Markdown only (bold, italics, code, links) for one-line AI text such
 * as summaries and list items. Block syntax is flattened into the line so it
 * fits wherever plain text did.
 */
export function InlineMarkdown({ children }: { children?: string | null }) {
  if (!children) return null
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      skipHtml
      allowedElements={INLINE_ELEMENTS}
      unwrapDisallowed
      components={{ ...inlineComponents, ...FLAT }}
    >
      {children}
    </ReactMarkdown>
  )
}
