import { afterEach, describe, expect, it } from 'vitest';
import {
  baseName,
  fileExtension,
  isSupportedFileName,
  isTauri,
  modeForFileName,
} from './desktop';

describe('desktop: detecção de ambiente', () => {
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('no navegador/PWA não é Tauri', () => {
    expect(isTauri()).toBe(false);
  });

  it('com __TAURI_INTERNALS__ na janela é Tauri', () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    expect(isTauri()).toBe(true);
  });
});

describe('desktop: extensão → modo', () => {
  it('.tex abre em LaTeX, inclusive com caminho Windows e caixa alta', () => {
    expect(modeForFileName('artigo.tex')).toBe('latex');
    expect(modeForFileName('C:\\Users\\prof\\Documentos\\Artigo.TEX')).toBe(
      'latex',
    );
  });

  it('.md e .markdown abrem em Markdown; .txt é texto', () => {
    expect(modeForFileName('/home/prof/aula.md')).toBe('markdown');
    expect(modeForFileName('notas.markdown')).toBe('markdown');
    expect(modeForFileName('rascunho.txt')).toBe('text');
  });

  it('código abre na linguagem da extensão', () => {
    expect(modeForFileName('aula.py')).toBe('python');
    expect(modeForFileName('C:\\projetos\\Programa.cs')).toBe('csharp');
    expect(modeForFileName('pagina.html')).toBe('html');
    expect(modeForFileName('main.rs')).toBe('rust');
  });

  it('sem extensão cai em texto', () => {
    expect(modeForFileName('LEIAME')).toBe('text');
    expect(fileExtension('LEIAME')).toBe('');
  });
});

describe('desktop: arquivos suportados e nome base', () => {
  it('aceita documentos e código, recusa binários', () => {
    expect(isSupportedFileName('aula.md')).toBe(true);
    expect(isSupportedFileName('prova.tex')).toBe(true);
    expect(isSupportedFileName('aula.py')).toBe(true);
    expect(isSupportedFileName('Programa.cs')).toBe(true);
    expect(isSupportedFileName('foto.png')).toBe(false);
    expect(isSupportedFileName('programa.exe')).toBe(false);
    expect(isSupportedFileName('sem-extensao')).toBe(false);
  });

  it('extrai o nome de caminhos Windows e POSIX', () => {
    expect(baseName('C:\\Users\\prof\\aula 01.md')).toBe('aula 01.md');
    expect(baseName('/home/prof/aula.md')).toBe('aula.md');
    expect(baseName('aula.md')).toBe('aula.md');
  });
});
