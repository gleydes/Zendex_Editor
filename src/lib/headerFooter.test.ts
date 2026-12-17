import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyPreset,
  buildVariables,
  loadHeaderFooter,
  saveHeaderFooter,
  sectionHasContent,
  substituteVariables,
  DEFAULT_HEADER_FOOTER,
} from './headerFooter';

describe('cabeçalho e rodapé', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('substitui as variáveis {titulo}/{arquivo}/{data}/{modo}', () => {
    const variables = buildVariables('meu-artigo.md', 'Markdown');
    expect(variables.titulo).toBe('meu-artigo');
    expect(variables.arquivo).toBe('meu-artigo.md');
    expect(variables.modo).toBe('Markdown');
    expect(variables.data).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(
      substituteVariables('{titulo} ({arquivo}) — {modo}', variables),
    ).toBe('meu-artigo (meu-artigo.md) — Markdown');
  });

  it('presets preenchem e limpam a configuração', () => {
    const academico = applyPreset('academico');
    expect(academico.header.enabled).toBe(true);
    expect(academico.footer.left).toBe('{titulo}');
    expect(academico.showPageNumbers).toBe(true);

    const simples = applyPreset('simples');
    expect(simples.header.left).toBe('{titulo}');
    expect(simples.footer.enabled).toBe(false);

    expect(applyPreset('limpar')).toEqual(DEFAULT_HEADER_FOOTER);
  });

  it('salva e recarrega do localStorage; lixo volta ao padrão', () => {
    const config = applyPreset('academico');
    saveHeaderFooter(config);
    expect(loadHeaderFooter()).toEqual(config);

    localStorage.setItem('zendex-header-footer-v1', '{invalido');
    expect(loadHeaderFooter()).toEqual(DEFAULT_HEADER_FOOTER);
  });

  it('sectionHasContent exige seção ativa e campo preenchido', () => {
    expect(
      sectionHasContent({ enabled: true, left: 'x', center: '', right: '' }),
    ).toBe(true);
    expect(
      sectionHasContent({ enabled: true, left: ' ', center: '', right: '' }),
    ).toBe(false);
    expect(
      sectionHasContent({ enabled: false, left: 'x', center: '', right: '' }),
    ).toBe(false);
  });
});
