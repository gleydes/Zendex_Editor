import type { RefObject } from 'react';
import { DocumentContent } from './DocumentContent';

interface LatexPreviewProps {
  content: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  onScrollRatio?: (ratio: number) => void;
  fontSize?: number;
  onZoomWheel?: (deltaY: number, deltaMode: number) => void;
}

export function LatexPreview({
  content,
  scrollRef,
  onScrollRatio,
  fontSize,
  onZoomWheel,
}: LatexPreviewProps) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36]">
        <span className="text-sm font-medium text-gray-600 dark:text-[#c9c9d6] flex items-center gap-2">
          <span className="w-2 h-2 bg-[#00f0ff] rounded-full animate-pulse"></span>
          Preview
        </span>
        <span className="text-xs text-gray-400 dark:text-[#8a8a9e]">Rendered</span>
      </div>
      <DocumentContent
        mode="latex"
        content={content}
        scrollRef={scrollRef}
        onScrollRatio={onScrollRatio}
        fontSize={fontSize}
        onZoomWheel={onZoomWheel}
        className="flex-1 min-h-0 p-8 overflow-auto latex-preview dark:latex-preview-dark"
      />
    </div>
  );
}
