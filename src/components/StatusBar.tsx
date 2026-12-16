import { FileText, Download, Moon, Sun } from 'lucide-react';

interface StatusBarProps {
  wordCount: number;
  charCount: number;
  lineCount: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onExport: () => void;
}

export function StatusBar({
  wordCount,
  charCount,
  lineCount,
  darkMode,
  onToggleDarkMode,
  onExport,
}: StatusBarProps) {
  return (
    <div className="flex items-center justify-between px-4 py-2 bg-white border-t border-gray-100">
      <div className="flex items-center gap-4 text-xs text-gray-400">
        <span className="flex items-center gap-1">
          <FileText size={12} />
          {lineCount} linhas
        </span>
        <span>{wordCount} palavras</span>
        <span>{charCount} caracteres</span>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={onToggleDarkMode}
          className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-all"
          title={darkMode ? 'Modo claro' : 'Modo escuro'}
        >
          {darkMode ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <button
          onClick={onExport}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-all"
        >
          <Download size={12} />
          Exportar .md
        </button>
      </div>
    </div>
  );
}
