import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FONT_SIZE,
  MAX_FONT_SIZE,
  MAX_ZOOM_PERCENT,
  MIN_FONT_SIZE,
  MIN_ZOOM_PERCENT,
  clampFontSize,
  fontSizeFromWheel,
  sanitizeFontSize,
  stepFontSize,
  zoomPercent,
} from './zoom';
import { languageAccent, languagePalette } from './languageColors';
import { LANGUAGES } from './languages';
import {
  addTab,
  closeTab,
  createTab,
  cycleTab,
  findTabByPath,
  moveTab,
  sanitizeTabsState,
  tabsFromSlots,
  updateTab,
  type TabsState,
} from './tabs';
import { createTabStore, type KeyValueBackend } from './tabStore';
import { documentOutline } from './outline';
import { TEMPLATES } from './templates';
import {
  MAX_IMAGE_BYTES,
  imageSizeError,
  imageSnippet,
  isEmbeddableImage,
} from './images';
import { buildExportHtml, exportHtmlFileName } from './exportHtml';
import { sanitizeHtml } from './renderDocument';
import { defaultDocumentState } from './documentState';

describe('zoom', () => {
  it('faixa de 50% a 800% do padrão (7px a 112px)', () => {
    expect(MIN_FONT_SIZE).toBe(7);
    expect(MAX_FONT_SIZE).toBe(112);
    expect(zoomPercent(MIN_FONT_SIZE)).toBe(MIN_ZOOM_PERCENT);
    expect(zoomPercent(MAX_FONT_SIZE)).toBe(MAX_ZOOM_PERCENT);
    expect(zoomPercent(DEFAULT_FONT_SIZE)).toBe(100);
    expect(clampFontSize(4)).toBe(MIN_FONT_SIZE);
    expect(clampFontSize(999)).toBe(MAX_FONT_SIZE);
    expect(clampFontSize(Number.NaN)).toBe(DEFAULT_FONT_SIZE);
  });

  it('Ctrl+roda para cima aumenta, para baixo diminui, sem passar dos limites', () => {
    expect(fontSizeFromWheel(14, -100)).toBeGreaterThan(14);
    expect(fontSizeFromWheel(14, 100)).toBeLessThan(14);
    expect(fontSizeFromWheel(MAX_FONT_SIZE, -100)).toBe(MAX_FONT_SIZE);
    expect(fontSizeFromWheel(MIN_FONT_SIZE, 100)).toBe(MIN_FONT_SIZE);
    expect(fontSizeFromWheel(14, 0)).toBe(14);
  });

  it('passos multiplicativos: finos perto de 100%, grandes em zoom alto', () => {
    // Um clique de roda (~100px) ≈ +10%: 14px → 15,4px.
    expect(fontSizeFromWheel(14, -100)).toBeCloseTo(15.4, 1);
    // Em 400% (56px) o mesmo clique anda ~5,6px.
    expect(fontSizeFromWheel(56, -100)).toBeCloseTo(61.6, 1);
    // Eventos pequenos de trackpad acumulam em vez de travar no arredondamento.
    expect(fontSizeFromWheel(14, -10)).toBeGreaterThan(14);
    // deltaMode em linhas (Firefox): 3 linhas ≈ um clique.
    expect(fontSizeFromWheel(14, -3, 1)).toBeCloseTo(15.4, 0);
    // Giro rápido é limitado a 3 cliques por evento.
    expect(fontSizeFromWheel(14, -5000)).toBeLessThan(14 * 1.1 ** 3 + 0.01);
  });

  it('chega aos 800% em cerca de 22 cliques e volta ao padrão descendo', () => {
    let size = DEFAULT_FONT_SIZE;
    let clicks = 0;
    while (size < MAX_FONT_SIZE && clicks < 60) {
      size = fontSizeFromWheel(size, -100);
      clicks += 1;
    }
    expect(size).toBe(MAX_FONT_SIZE);
    expect(clicks).toBeLessThanOrEqual(24);
    for (let i = 0; i < clicks; i += 1) size = fontSizeFromWheel(size, 100);
    expect(size).toBeCloseTo(DEFAULT_FONT_SIZE, 0);
  });

  it('Ctrl++/Ctrl+- seguem a mesma escala multiplicativa', () => {
    expect(stepFontSize(14, 1)).toBeCloseTo(15.4, 1);
    expect(stepFontSize(14, -1)).toBeCloseTo(12.73, 1);
    expect(stepFontSize(MAX_FONT_SIZE, 1)).toBe(MAX_FONT_SIZE);
    expect(stepFontSize(MIN_FONT_SIZE, -1)).toBe(MIN_FONT_SIZE);
  });

  it('preferência persistida fora da faixa é limitada (clamp)', () => {
    expect(sanitizeFontSize(28)).toBe(28); // zoom antigo continua válido
    expect(sanitizeFontSize(500)).toBe(MAX_FONT_SIZE);
    expect(sanitizeFontSize(2)).toBe(MIN_FONT_SIZE);
    expect(sanitizeFontSize('grande')).toBe(DEFAULT_FONT_SIZE);
    expect(sanitizeFontSize(undefined)).toBe(DEFAULT_FONT_SIZE);
  });
});

describe('cores por linguagem', () => {
  it('toda linguagem tem assinatura e paleta nos dois temas', () => {
    for (const language of LANGUAGES) {
      expect(languageAccent(language.id)).toMatch(/^#[0-9a-f]{6}$/i);
      for (const dark of [true, false]) {
        const palette = languagePalette(language.id, dark);
        for (const color of Object.values(palette)) {
          expect(color).toMatch(/^#[0-9a-f]{6}$/i);
        }
      }
    }
  });

  it('linguagens diferentes têm assinaturas diferentes', () => {
    const accents = LANGUAGES.map((language) => languageAccent(language.id));
    expect(new Set(accents).size).toBe(accents.length);
    expect(languageAccent('python')).not.toBe(languageAccent('csharp'));
    expect(languagePalette('rust', true).keyword).not.toBe(
      languagePalette('go', true).keyword,
    );
  });
});

function stateWith(names: string[]): TabsState {
  const tabs = names.map((fileName) =>
    createTab({ language: 'markdown', fileName, content: fileName }),
  );
  return { tabs, activeTabId: tabs[0].id };
}

describe('abas', () => {
  it('adiciona, ativa, fecha e escolhe a vizinha', () => {
    let state = stateWith(['a.md', 'b.md', 'c.md']);
    state = addTab(state, createTab({ language: 'python', fileName: 'x.py' }));
    expect(state.tabs).toHaveLength(4);
    expect(state.tabs[3].fileName).toBe('x.py');
    expect(state.activeTabId).toBe(state.tabs[3].id);

    state = closeTab(state, state.activeTabId);
    expect(state.tabs).toHaveLength(3);
    expect(state.activeTabId).toBe(state.tabs[2].id);
  });

  it('fechar a única aba cria um Markdown em branco', () => {
    const state = stateWith(['a.md']);
    const next = closeTab(state, state.activeTabId, 'boas-vindas');
    expect(next.tabs).toHaveLength(1);
    expect(next.tabs[0].language).toBe('markdown');
    expect(next.tabs[0].content).toBe('boas-vindas');
  });

  it('reordena, cicla e atualiza sem trocar o id', () => {
    let state = stateWith(['a.md', 'b.md', 'c.md']);
    state = moveTab(state, state.tabs[2].id, 0);
    expect(state.tabs.map((tab) => tab.fileName)).toEqual(['c.md', 'a.md', 'b.md']);
    state = cycleTab(state, 1);
    expect(state.tabs.find((tab) => tab.id === state.activeTabId)?.fileName).toBe('b.md');
    state = cycleTab(state, 1);
    expect(state.tabs.find((tab) => tab.id === state.activeTabId)?.fileName).toBe('c.md');
    const updated = updateTab(state, state.activeTabId, {
      content: 'novo',
      id: 'outro',
    });
    expect(updated.activeTabId).toBe(state.activeTabId);
  });

  it('encontra aba pelo caminho desktop', () => {
    const tab = createTab({
      language: 'python',
      fileName: 'x.py',
      desktopPath: 'C:\\projetos\\x.py',
    });
    const state: TabsState = { tabs: [tab], activeTabId: tab.id };
    expect(findTabByPath(state, 'C:\\projetos\\x.py')?.id).toBe(tab.id);
    expect(findTabByPath(state, 'C:\\projetos\\y.py')).toBeUndefined();
  });

  it('migra os slots da Fase 2 sem perda', () => {
    const document = defaultDocumentState('# MD', '\\section{T}');
    document.activeSlot = 'latex';
    document.slots.code = {
      content: 'print(1)',
      fileName: 'a.py',
      language: 'python',
      isDirty: true,
    };
    const state = tabsFromSlots(document);
    expect(state.tabs.map((tab) => tab.language)).toEqual([
      'markdown',
      'latex',
      'python',
    ]);
    expect(state.tabs[2].isDirty).toBe(true);
    expect(state.activeTabId).toBe(state.tabs[1].id);
  });

  it('sanitiza estado persistido corrompido', () => {
    const fallback = stateWith(['a.md']);
    expect(sanitizeTabsState(null, fallback)).toBe(fallback);
    expect(sanitizeTabsState({ tabs: [] }, fallback)).toBe(fallback);
    const state = sanitizeTabsState(
      {
        tabs: [
          { id: 'x', content: 'oi', fileName: 'a.py', language: 'python' },
          { id: 'x', content: 'dup', fileName: 'b.md', language: 'markdown' },
          { content: 42 },
        ],
        activeTabId: 'inexistente',
      },
      fallback,
    );
    expect(state.tabs).toHaveLength(2);
    expect(new Set(state.tabs.map((tab) => tab.id)).size).toBe(2);
    expect(state.activeTabId).toBe(state.tabs[0].id);
  });
});

describe('persistência das abas', () => {
  it('salva e carrega pelo backend; vazio devolve null', async () => {
    const data = new Map<string, unknown>();
    const backend: KeyValueBackend = {
      get: async (key) => data.get(key) ?? null,
      set: async (key, value) => {
        data.set(key, value);
      },
    };
    const store = createTabStore([backend]);
    const fallback = stateWith(['a.md']);
    expect(await store.load(fallback)).toBeNull();
    const state = stateWith(['a.md', 'b.py']);
    await store.save(state);
    const loaded = await store.load(fallback);
    expect(loaded?.tabs.map((tab) => tab.fileName)).toEqual(['a.md', 'b.py']);
  });

  it('backend que falha cai para o próximo', async () => {
    const broken: KeyValueBackend = {
      get: async () => {
        throw new Error('sem IndexedDB');
      },
      set: async () => {
        throw new Error('sem IndexedDB');
      },
    };
    const data = new Map<string, unknown>();
    const working: KeyValueBackend = {
      get: async (key) => data.get(key) ?? null,
      set: async (key, value) => {
        data.set(key, value);
      },
    };
    const store = createTabStore([broken, working]);
    await store.save(stateWith(['a.md']));
    expect((await store.load(stateWith(['x.md'])))?.tabs[0].fileName).toBe('a.md');
  });
});

describe('sumário', () => {
  it('extrai títulos Markdown ignorando bloco de código', () => {
    const items = documentOutline(
      'markdown',
      '# Título\n\n```\n# não é título\n```\n\n## Seção **um**\n\nTexto\n-----\n',
    );
    expect(items).toEqual([
      { level: 1, title: 'Título', line: 1 },
      { level: 2, title: 'Seção um', line: 7 },
      { level: 2, title: 'Texto', line: 9 },
    ]);
  });

  it('extrai seções LaTeX com níveis', () => {
    const items = documentOutline(
      'latex',
      '\\section{Intro}\ntexto\n\\subsection{Detalhe}\n',
    );
    expect(items).toEqual([
      { level: 2, title: 'Intro', line: 1 },
      { level: 3, title: 'Detalhe', line: 3 },
    ]);
    expect(documentOutline('python', '# comentário')).toEqual([]);
  });
});

describe('templates', () => {
  it('modelos válidos, em pt-BR, com linguagem e nome coerentes', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(6);
    for (const template of TEMPLATES) {
      expect(template.content.length).toBeGreaterThan(30);
      expect(template.fileName).toContain('.');
    }
    const ids = TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('imagens embutidas', () => {
  it('aceita png/jpeg/gif/webp, recusa svg e arquivo grande', () => {
    expect(isEmbeddableImage({ type: 'image/png' })).toBe(true);
    expect(isEmbeddableImage({ type: 'image/svg+xml' })).toBe(false);
    expect(imageSizeError({ size: MAX_IMAGE_BYTES })).toBeNull();
    expect(imageSizeError({ size: MAX_IMAGE_BYTES + 1 })).toContain('2 MB');
  });

  it('monta o trecho Markdown/HTML e recusa outras linguagens', () => {
    const uri = 'data:image/png;base64,iVBORw0KGgo=';
    expect(imageSnippet('markdown', 'foto da aula.png', uri)).toBe(
      `![foto da aula](${uri})`,
    );
    expect(imageSnippet('html', 'foto.png', uri)).toContain('<img');
    expect(imageSnippet('python', 'foto.png', uri)).toBeNull();
  });

  it('data URI de imagem sobrevive à sanitização; script não', () => {
    const html = sanitizeHtml(
      '<p><img src="data:image/png;base64,iVBORw0KGgo=" alt="x"></p>' +
        '<script>alert(1)</script><img src=x onerror=alert(1)>',
    );
    expect(html).toContain('data:image/png;base64');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
  });
});

describe('exportar HTML', () => {
  it('Markdown vira página única com CSS embutido e sem script', () => {
    const html = buildExportHtml({
      fileName: 'aula.md',
      language: 'markdown',
      content: '# Olá\n\nTexto com **negrito** e <script>alert(1)</script>.',
    });
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<title>aula</title>');
    expect(html).toContain('<h1>Olá</h1>');
    expect(html).toContain('<style>');
    expect(html).not.toContain('<script');
    expect(exportHtmlFileName('aula.md')).toBe('aula.html');
  });

  it('código exporta com o fonte escapado e HTML exporta como está', () => {
    const code = buildExportHtml({
      fileName: 'x.py',
      language: 'python',
      content: 'print("<oi>")',
    });
    expect(code).toContain('&lt;oi&gt;');
    const page = '<!doctype html><html><body>oi</body></html>';
    expect(
      buildExportHtml({ fileName: 'p.html', language: 'html', content: page }),
    ).toBe(page);
  });
});
