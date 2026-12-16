import { useMemo } from 'react';
import { marked } from 'marked';

interface PreviewProps {
  content: string;
}

// Configure marked
marked.setOptions({
  breaks: true,
  gfm: true,
});

export function Preview({ content }: PreviewProps) {
  const html = useMemo(() => {
    try {
      return marked(content) as string;
    } catch {
      return '<p>Error rendering markdown</p>';
    }
  }, [content]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-50 border-b border-gray-100">
        <span className="text-sm font-medium text-gray-600 flex items-center gap-2">
          <span className="w-2 h-2 bg-blue-400 rounded-full"></span>
          Preview
        </span>
        <span className="text-xs text-gray-400">HTML</span>
      </div>
      <div
        className="flex-1 p-6 overflow-auto prose prose-indigo max-w-none"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
