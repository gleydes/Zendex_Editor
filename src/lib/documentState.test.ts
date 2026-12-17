import { describe, expect, it } from 'vitest';
import { migratePersistedState, parsePersistedState } from './documentState';

const defaults = { markdownContent: '# padrão', latexContent: '\\tex padrão' };

describe('migração do autosave', () => {
  it('v1: preserva buffers, nome e dirty do slot ativo', () => {
    const state = migratePersistedState(
      {
        mdContent: '# aula',
        latexContent: '\\section{Prova}',
        fileName: 'prova.tex',
        editorMode: 'latex',
        viewMode: 'editor',
        darkMode: false,
        isDirty: true,
      },
      defaults,
    );
    expect(state.version).toBe(2);
    expect(state.document.activeSlot).toBe('latex');
    expect(state.document.slots.markdown.content).toBe('# aula');
    expect(state.document.slots.latex).toMatchObject({
      content: '\\section{Prova}',
      fileName: 'prova.tex',
      isDirty: true,
    });
    expect(state.document.slots.code.language).toBe('text');
    expect(state.viewMode).toBe('editor');
    expect(state.darkMode).toBe(false);
  });

  it('v2: mantém slot de código e linguagem', () => {
    const state = migratePersistedState(
      {
        version: 2,
        document: {
          activeSlot: 'code',
          slots: {
            markdown: { content: '# a', fileName: 'a.md', language: 'markdown', isDirty: false },
            latex: { content: 'tex', fileName: 'a.tex', language: 'latex', isDirty: false },
            code: { content: 'print(1)', fileName: 'aula.py', language: 'python', isDirty: true },
          },
        },
        viewMode: 'split',
        darkMode: true,
        syncScroll: false,
      },
      defaults,
    );
    expect(state.document.activeSlot).toBe('code');
    expect(state.document.slots.code).toMatchObject({
      content: 'print(1)',
      fileName: 'aula.py',
      language: 'python',
      isDirty: true,
    });
    expect(state.syncScroll).toBe(false);
  });

  it('estado corrompido ou ausente cai no padrão sem perder defaults', () => {
    expect(parsePersistedState('{quebrado', defaults).document.slots.markdown.content)
      .toBe('# padrão');
    expect(migratePersistedState(null, defaults).document.activeSlot).toBe(
      'markdown',
    );
    const weird = migratePersistedState(
      { version: 2, document: { activeSlot: 'nada', slots: { code: { language: 'markdown' } } } },
      defaults,
    );
    expect(weird.document.activeSlot).toBe('markdown');
    expect(weird.document.slots.code.language).toBe('text');
  });
});
