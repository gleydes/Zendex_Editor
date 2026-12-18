import type { RefObject } from 'react';
import { DocumentContent } from './DocumentContent';

interface PreviewProps {
  content: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  onScrollRatio?: (ratio: number) => void;
  /** Zoom do preview (Ctrl+roda sobre o painel). */
  fontSize?: number;
  onZoomWheel?: (deltaY: number, deltaMode: number) => void;
}

export function Preview({
  content,
  scrollRef,
  onScrollRatio,
  fontSize,
  onZoomWheel,
}: PreviewProps) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36]">
        <span className="text-sm font-medium text-gray-600 dark:text-[#c9c9d6] flex items-center gap-2">
          <span className="w-2 h-2 bg-blue-400 rounded-full"></span>
          Preview
        </span>
        <span className="text-xs text-gray-400 dark:text-[#8a8a9e]">HTML + KaTeX</span>
      </div>
      <DocumentContent
        mode="markdown"
        content={content}
        scrollRef={scrollRef}
        onScrollRatio={onScrollRatio}
        fontSize={fontSize}
        onZoomWheel={onZoomWheel}
        className="flex-1 min-h-0 p-6 overflow-auto prose prose-slate dark:prose-invert max-w-none"
      />
    </div>
  );
}
