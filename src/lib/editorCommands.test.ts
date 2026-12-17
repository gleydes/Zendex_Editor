import { describe, expect, it } from 'vitest';
import { EditorState, type TransactionSpec } from '@codemirror/state';
import {
  insertLineSpec,
  insertTextSpec,
  wrapSelectionSpec,
} from './editorCommands';

function apply(doc: string, spec: TransactionSpec) {
  const state = EditorState.create({ doc });
  const next = state.update(spec).state;
  return {
    doc: next.doc.toString(),
    anchor: next.selection.main.anchor,
    head: next.selection.main.head,
  };
}

describe('comandos do editor (transações CodeMirror)', () => {
  it('negrito envolve a seleção e mantém o texto selecionado', () => {
    const result = apply(
      'ola mundo',
      wrapSelectionSpec('ola mundo', { from: 4, to: 9 }, '**', '**'),
    );
    expect(result.doc).toBe('ola **mundo**');
    expect(result.anchor).toBe(6);
    expect(result.head).toBe(11);
  });

  it('wrap sem seleção deixa o cursor entre os marcadores', () => {
    const result = apply(
      'formula: ',
      wrapSelectionSpec('formula: ', { from: 9, to: 9 }, '$', '$'),
    );
    expect(result.doc).toBe('formula: $$');
    expect(result.anchor).toBe(10);
  });

  it('insertText substitui a seleção (símbolo LaTeX, colar)', () => {
    const result = apply(
      'a + b',
      insertTextSpec({ from: 2, to: 3 }, '\\alpha'),
    );
    expect(result.doc).toBe('a \\alpha b');
    expect(result.anchor).toBe(8);
  });

  it('insertLine põe o prefixo no início da linha atual', () => {
    const doc = 'primeira\nsegunda linha';
    const result = apply(doc, insertLineSpec(doc, { from: 12, to: 12 }, '## '));
    expect(result.doc).toBe('primeira\n## segunda linha');
    expect(result.anchor).toBe(15);
  });

  it('insertLine com quebras insere na posição do cursor', () => {
    const result = apply('abc', insertLineSpec('abc', { from: 3, to: 3 }, '\n---\n'));
    expect(result.doc).toBe('abc\n---\n');
  });
});
