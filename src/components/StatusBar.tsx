import { FileText, Download, Moon, Sun } from 'lucide-react';
import {
  LANGUAGES,
  languageById,
  type LanguageId,
} from '../lib/languages';
import type { CursorPosition } from './CodeEditor';
import { languageAccent } from '../lib/languageColors';
import { zoomPercent } from '../lib/zoom';

interface StatusBarProps {
  wordCount: number;
  charCount: number;
  lineCount: number;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onExport: () => void;
  fileName: string;
  isDirty: boolean;
  language: LanguageId;
  onLanguageChange: (language: LanguageId) => void;
  cursor?: CursorPosition;
  /** Zoom do editor (px); clique restaura o padrão. */
  editorFontSize?: number;
  onResetZoom?: () => void;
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
  language,
  onLanguageChange,
  cursor,
  editorFontSize,
  onResetZoom,
}: StatusBarProps) {
  const extension = `.${languageById(language).defaultExtension}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white dark:bg-[#1a1a22] border-t border-gray-100 dark:border-[#2a2a36]">
      <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400 dark:text-[#8a8a9e]">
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
        {cursor && (
          <span>
            Ln {cursor.line}, Col {cursor.column}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2">
        {editorFontSize !== undefined && (
          <button
            type="button"
            onClick={onResetZoom}
            title="Zoom do editor (Ctrl+roda, de 50% a 800%); clique para restaurar"
            aria-label={`Zoom do editor ${zoomPercent(editorFontSize)} por cento; clique para restaurar`}
            className="rounded-lg px-2 py-1 text-xs font-medium text-gray-500 hover:bg-gray-100 hover:text-cyan-600 dark:text-[#8a8a9e] dark:hover:bg-gray-700"
          >
            {zoomPercent(editorFontSize)}%
          </button>
        )}
        <label className="flex items-center gap-1.5 text-xs text-gray-400 dark:text-[#8a8a9e]">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: languageAccent(language) }}
            aria-hidden
          />
          Linguagem
          <select
            aria-label="Linguagem do editor"
            value={language}
            onChange={(event) =>
              onLanguageChange(event.target.value as LanguageId)
            }
            style={{ borderColor: languageAccent(language) }}
            className="rounded-lg border bg-gray-50 dark:bg-[#23232e] px-2 py-1 text-xs font-medium text-gray-700 dark:text-[#e8e8f0] outline-none"
          >
            {LANGUAGES.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <button
          onClick={onToggleDarkMode}
          className="p-1.5 rounded-lg text-gray-400 hover:text-cyan-600 hover:bg-cyan-50 dark:hover:bg-gray-700 transition-all"
          title={darkMode ? 'Modo claro' : 'Modo escuro'}
          aria-label={darkMode ? 'Modo claro' : 'Modo escuro'}
        >
          {darkMode ? <Sun size={14} /> : <Moon size={14} />}
        </button>
        <button
          onClick={onExport}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-600 dark:text-cyan-300 bg-cyan-50 dark:bg-purple-900/40 rounded-lg hover:bg-cyan-100 dark:hover:bg-purple-900/70 transition-all"
        >
          <Download size={12} />
          Exportar {extension}
        </button>
      </div>
    </div>
  );
}
