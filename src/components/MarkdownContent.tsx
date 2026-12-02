import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { preserveExtraNewlines, remarkSoftBreaks } from '../lib/markdown';
import { cn } from '../lib/utils';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

export function MarkdownContent({ content, className }: MarkdownContentProps) {
  const prepared = preserveExtraNewlines(content);

  return (
    <div
      className={cn(
        'prose prose-sm prose-slate max-w-none break-words dark:prose-invert',
        'text-sm leading-relaxed text-slate-800 dark:text-slate-100',
        '[&>*:first-child]:mt-0 [&>*:last-child]:mb-0',
        '[&_a]:text-indigo-600 [&_a]:underline [&_a]:underline-offset-2 dark:[&_a]:text-indigo-400',
        '[&_blockquote]:my-1.5 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:text-slate-600 dark:[&_blockquote]:border-slate-700 dark:[&_blockquote]:text-slate-300',
        '[&_code]:rounded [&_code]:bg-slate-100 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em] dark:[&_code]:bg-slate-800',
        '[&_pre]:my-2 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-slate-900 [&_pre]:p-3 [&_pre]:text-slate-100 dark:[&_pre]:bg-slate-950',
        '[&_pre_code]:bg-transparent [&_pre_code]:p-0',
        '[&_ul]:my-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-5',
        '[&_li]:my-0.5 [&_p]:my-2',
        '[&_h1]:my-1.5 [&_h1]:text-base [&_h1]:font-bold [&_h2]:my-1.5 [&_h2]:text-sm [&_h2]:font-bold [&_h3]:my-1 [&_h3]:text-sm [&_h3]:font-semibold',
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkSoftBreaks]}
        components={{
          a: ({ ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
        }}
      >
        {prepared}
      </ReactMarkdown>
    </div>
  );
}
