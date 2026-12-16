import { FileText, Download, Moon, Sun } from 'lucide-react';

interface StatusBarProps {
  wordCount: number;
  charCount: number;
  lineCount: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onExport: () => void;
  fileName: string;
  isDirty: boolean;
  editorMode: 'markdown' | 'latex';
}

export function StatusBar({
  wordCount,
  charCount,
  lineCount,
  darkMode,
  onToggleDarkMode,
  onExport,
  fileName,
  isDirty,
  editorMode,
}: StatusBarProps) {
  const extension = editorMode === 'markdown' ? '.md' : '.tex';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white dark:bg-gray-800 border-t border-gray-100 dark:border-gray-700">
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400 dark:text-gray-500">
        <span className="flex items-center gap-1" title={fileName}>
          <FileText size={12} />
          <span className="max-w-48 truncate">{fileName}</span>
          <span className={isDirty ? 'text-amber-500' : 'text-emerald-500'}>
            {isDirty ? '● não salvo' : 'salvo'}
          </span>
        </span>
        <span>{lineCount} linhas</span>
        <span>{wordCount} palavras</span>
        <span>{charCount} caracteres</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleDarkMode}
          className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-gray-700 transition-all"
          title={darkMode ? 'Modo claro' : 'Modo escuro'}
        >
          {darkMode ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <button
          onClick={onExport}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/40 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/70 transition-all"
        >
          <Download size={12} />
          Exportar {extension}
        </button>
      </div>
    </div>
  );
}
