interface MdastNode {
  type: string;
  value?: string;
  children?: MdastNode[];
}

/**
 * Remark plugin that converts single line breaks (`\n`) inside text nodes
 * into `<br />` (`break` nodes) so 1x Shift+Enter renders a real line break.
 */
export function remarkSoftBreaks() {
  const transform = (node: MdastNode) => {
    if (!node.children || node.type === 'code' || node.type === 'inlineCode') {
      return;
    }

    const nextChildren: MdastNode[] = [];
    for (const child of node.children) {
      if (child.type === 'text' && typeof child.value === 'string' && child.value.includes('\n')) {
        const parts = child.value.split(/\r?\n/);
        parts.forEach((part, idx) => {
          if (part.length > 0) {
            nextChildren.push({ type: 'text', value: part });
          }
          if (idx < parts.length - 1) {
            nextChildren.push({ type: 'break' });
          }
        });
      } else {
        transform(child);
        nextChildren.push(child);
      }
    }
    node.children = nextChildren;
  };

  return (tree: MdastNode) => {
    transform(tree);
  };
}

/**
 * Preserves 3+ consecutive newlines (2+ blank lines) outside fenced code blocks
 * by inserting non-breaking space paragraphs, since Markdown normally collapses
 * 3+ newlines down to a single paragraph break.
 */
export function preserveExtraNewlines(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const out: string[] = [];
  let inFence: string | null = null;
  let emptyRun = 0;

  const flushEmptyRun = () => {
    if (emptyRun === 0) return;
    out.push('');
    for (let i = 1; i < emptyRun; i++) {
      out.push('\u00A0', '');
    }
    emptyRun = 0;
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      flushEmptyRun();
      const marker = fenceMatch[1]![0]!;
      if (!inFence) {
        inFence = marker;
      } else if (inFence === marker) {
        inFence = null;
      }
      out.push(line);
      continue;
    }

    if (inFence) {
      out.push(line);
      continue;
    }

    if (line === '') {
      emptyRun += 1;
    } else {
      flushEmptyRun();
      out.push(line);
    }
  }

  flushEmptyRun();
  return out.join('\n');
}
