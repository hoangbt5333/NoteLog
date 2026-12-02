import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownContent } from './MarkdownContent';
import { preserveExtraNewlines } from '../lib/markdown';

describe('MarkdownContent line breaks', () => {
  it('renders single Shift+Enter as a <br> line break', () => {
    const { container } = render(<MarkdownContent content={'Dòng 1\nDòng 2'} />);
    expect(container.querySelector('br')).toBeInTheDocument();
    expect(container.querySelectorAll('p')).toHaveLength(1);
  });

  it('renders double Shift+Enter as separate paragraphs', () => {
    const { container } = render(<MarkdownContent content={'Đoạn 1\n\nĐoạn 2'} />);
    expect(container.querySelectorAll('p')).toHaveLength(2);
    expect(container.querySelector('br')).not.toBeInTheDocument();
  });

  it('preserves 3+ newlines as extra blank lines outside code blocks', () => {
    const { container } = render(<MarkdownContent content={'Đoạn 1\n\n\nĐoạn 2'} />);
    expect(container.querySelectorAll('p')).toHaveLength(3);
  });

  it('does not alter newlines inside fenced code blocks', () => {
    const code = '```\na\n\n\nb\n```';
    expect(preserveExtraNewlines(code)).toBe(code);
  });
});
