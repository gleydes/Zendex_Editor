import { redo, undo } from '@codemirror/commands';
import { openSearchPanel } from '@codemirror/search';
import { EditorSelection, type TransactionSpec } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

/**
 * Comandos de edição sobre o CodeMirror (toolbar, menu Editar, atalhos).
 *
 * As inserções são transações do próprio editor — ao contrário do
 * textarea antigo, elas entram no histórico e o Ctrl+Z desfaz a
 * formatação aplicada pela toolbar.
 *
 * O cálculo das transações é puro (documento + seleção → transação)
 * para ser testável sem montar a interface.
 */

export interface SelectionRange {
  from: number;
  to: number;
}

/** Envolve a seleção com before/after (negrito, \textbf{}, $...$). */
export function wrapSelectionSpec(
  doc: string,
  selection: SelectionRange,
  before: string,
  after: string,
): TransactionSpec {
  const selected = doc.slice(selection.from, selection.to);
  const insert = `${before}${selected}${after}`;
  const anchor =
    selected.length > 0
      ? selection.from + before.length
      : selection.from + before.length;
  const head = anchor + selected.length;
  return {
    changes: { from: selection.from, to: selection.to, insert },
    selection: EditorSelection.range(anchor, head),
    scrollIntoView: true,
  };
}

/** Insere texto substituindo a seleção, cursor no fim do inserido. */
export function insertTextSpec(
  selection: SelectionRange,
  text: string,
): TransactionSpec {
  return {
    changes: { from: selection.from, to: selection.to, insert: text },
    selection: EditorSelection.cursor(selection.from + text.length),
    scrollIntoView: true,
  };
}

/**
 * Prefixo no início da linha atual (títulos, listas, citação).
 * Prefixos com quebras de linha (ex.: "\n---\n") são inseridos na
 * posição do cursor, como no comportamento antigo da toolbar.
 */
export function insertLineSpec(
  doc: string,
  selection: SelectionRange,
  prefix: string,
): TransactionSpec {
  if (prefix.includes('\n')) {
    return insertTextSpec(selection, prefix);
  }
  const lineStart = doc.lastIndexOf('\n', selection.from - 1) + 1;
  return {
    changes: { from: lineStart, insert: prefix },
    selection: EditorSelection.cursor(selection.from + prefix.length),
    scrollIntoView: true,
  };
}

function mainSelection(view: EditorView): SelectionRange {
  const range = view.state.selection.main;
  return { from: range.from, to: range.to };
}

export interface EditorHandle {
  focus(): void;
  insertText(before: string, after?: string): void;
  insertPlainText(text: string): void;
  insertLine(prefix: string): void;
  wrapSelection(before: string, after: string): void;
  undo(): void;
  redo(): void;
  selectAll(): void;
  openSearch(): void;
  selectedText(): string;
  replaceSelection(text: string): void;
  /** Rola o editor para uma fração (0..1) do documento. */
  scrollToRatio(ratio: number): void;
  /** Move o cursor para a linha (1-based) e rola até ela (sumário). */
  goToLine(line: number): void;
}

export function createEditorHandle(view: EditorView): EditorHandle {
  const dispatch = (spec: TransactionSpec) => {
    view.dispatch(spec);
    view.focus();
  };
  return {
    focus: () => view.focus(),
    insertText: (before, after = '') =>
      dispatch(
        after
          ? wrapSelectionSpec(
              view.state.doc.toString(),
              mainSelection(view),
              before,
              after,
            )
          : insertTextSpec(mainSelection(view), before),
      ),
    insertPlainText: (text) =>
      dispatch(insertTextSpec(mainSelection(view), text)),
    insertLine: (prefix) =>
      dispatch(
        insertLineSpec(
          view.state.doc.toString(),
          mainSelection(view),
          prefix,
        ),
      ),
    wrapSelection: (before, after) =>
      dispatch(
        wrapSelectionSpec(
          view.state.doc.toString(),
          mainSelection(view),
          before,
          after,
        ),
      ),
    undo: () => {
      undo(view);
      view.focus();
    },
    redo: () => {
      redo(view);
      view.focus();
    },
    selectAll: () => {
      view.dispatch({
        selection: EditorSelection.range(0, view.state.doc.length),
      });
      view.focus();
    },
    openSearch: () => {
      openSearchPanel(view);
    },
    selectedText: () => {
      const range = view.state.selection.main;
      return view.state.doc.sliceString(range.from, range.to);
    },
    replaceSelection: (text) =>
      dispatch(insertTextSpec(mainSelection(view), text)),
    scrollToRatio: (ratio) => {
      const el = view.scrollDOM;
      const max = el.scrollHeight - el.clientHeight;
      if (max > 0) el.scrollTop = Math.min(1, Math.max(0, ratio)) * max;
    },
    goToLine: (lineNumber) => {
      const line = view.state.doc.line(
        Math.min(Math.max(lineNumber, 1), view.state.doc.lines),
      );
      view.dispatch({
        selection: EditorSelection.cursor(line.from),
        scrollIntoView: true,
      });
      view.focus();
    },
  };
}
