import { CodeEditor, type CursorPosition } from './CodeEditor';
import type { EditorHandle } from '../lib/editorCommands';

interface EditorProps {
  content: string;
  darkMode: boolean;
  documentKey: string | number;
  onChange: (value: string) => void;
  onReady?: (handle: EditorHandle | null) => void;
  onScrollRatio?: (ratio: number) => void;
  onCursorChange?: (position: CursorPosition) => void;
  fontSize?: number;
  onZoomWheel?: (deltaY: number, deltaMode: number) => void;
  onFiles?: (files: File[]) => void;
}

/** Editor Markdown (CodeMirror 6). Mantido como componente próprio
 * para o cabeçalho do painel; a edição em si é o CodeEditor. */
export function Editor({
  content,
  darkMode,
  documentKey,
  onChange,
  onReady,
  onScrollRatio,
  onCursorChange,
  fontSize,
  onZoomWheel,
  onFiles,
}: EditorProps) {
  return (
    <div className="flex flex-col h-full min-h-0">
      <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36]">
        <span className="text-sm font-medium text-gray-600 dark:text-[#c9c9d6] flex items-center gap-2">
          <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></span>
          Editor
        </span>
        <span className="text-xs text-gray-400 dark:text-[#8a8a9e]">Markdown</span>
      </div>
      <div className="flex-1 min-h-0">
        <CodeEditor
          value={content}
          language="markdown"
          darkMode={darkMode}
          documentKey={documentKey}
          ariaLabel="Editor Markdown"
          placeholderText="Comece a escrever seu markdown aqui..."
          onChange={onChange}
          onReady={onReady}
          onScrollRatio={onScrollRatio}
          onCursorChange={onCursorChange}
          fontSize={fontSize}
          onZoomWheel={onZoomWheel}
          onFiles={onFiles}
        />
      </div>
    </div>
  );
}
