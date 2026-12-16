import { useMemo } from 'react';
import { marked } from 'marked';
import katex from 'katex';

interface PreviewProps {
  content: string;
}

// Render LaTeX with KaTeX
function renderKatex(math: string, displayMode: boolean): string {
  try {
    return katex.renderToString(math.trim(), {
      displayMode,
      throwOnError: false,
      trust: true,
    });
  } catch {
    return `<span class="latex-error">${math}</span>`;
  }
}

// Process LaTeX within markdown content
function processLatexInMarkdown(text: string): string {
  // First, protect code blocks
  const codeBlocks: string[] = [];
  let processed = text.replace(/```[\s\S]*?```/g, (match) => {
    codeBlocks.push(match);
    return `%%CODEBLOCK_${codeBlocks.length - 1}%%`;
  });

  const inlineCode: string[] = [];
  processed = processed.replace(/`[^`]+`/g, (match) => {
    inlineCode.push(match);
    return `%%INLINECODE_${inlineCode.length - 1}%%`;
  });

  // Process display math $$...$$
  processed = processed.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
    return `<div class="latex-display-math">${renderKatex(math, true)}</div>`;
  });

  // Process inline math $...$
  processed = processed.replace(/\$([^$\n]+?)\$/g, (_, math) => {
    return renderKatex(math, false);
  });

  // Restore inline code
  processed = processed.replace(/%%INLINECODE_(\d+)%%/g, (_, idx) => {
    return inlineCode[parseInt(idx)];
  });

  // Restore code blocks
  processed = processed.replace(/%%CODEBLOCK_(\d+)%%/g, (_, idx) => {
    return codeBlocks[parseInt(idx)];
  });

  return processed;
}

// Configure marked
marked.setOptions({
  breaks: true,
  gfm: true,
});

export function Preview({ content }: PreviewProps) {
  const html = useMemo(() => {
    try {
      const processed = processLatexInMarkdown(content);
      return marked(processed) as string;
    } catch {
      return '<p>Error rendering markdown</p>';
    }
  }, [content]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36]">
        <span className="text-sm font-medium text-gray-600 dark:text-[#c9c9d6] flex items-center gap-2">
          <span className="w-2 h-2 bg-blue-400 rounded-full"></span>
          Preview
        </span>
        <span className="text-xs text-gray-400 dark:text-[#8a8a9e]">HTML + KaTeX</span>
      </div>
      <div
        className="flex-1 p-6 overflow-auto prose prose-slate dark:prose-invert max-w-none"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
