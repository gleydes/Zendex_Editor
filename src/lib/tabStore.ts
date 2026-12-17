import { sanitizeTabsState, type TabsState } from './tabs';

/**
 * Persistência das abas (Fase 3) em IndexedDB: sem o teto de ~5 MB
 * do localStorage, documentos grandes e imagens embutidas cabem.
 *
 * Se o IndexedDB não estiver disponível (navegador antigo, modo
 * privado restritivo, testes), cai para localStorage — e, se nem isso
 * funcionar, o editor segue em memória sem derrubar a interface.
 */

export interface KeyValueBackend {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

const DB_NAME = 'zendex-editor';
const STORE_NAME = 'state';
const TABS_KEY = 'tabs-v3';
const LOCAL_FALLBACK_KEY = 'zendex-editor-tabs-v3';

export function indexedDbBackend(
  factory: IDBFactory | undefined =
    typeof indexedDB !== 'undefined' ? indexedDB : undefined,
): KeyValueBackend | null {
  if (!factory) return null;

  const open = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const request = factory.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore(STORE_NAME);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

  return {
    async get(key) {
      const db = await open();
      try {
        return await new Promise((resolve, reject) => {
          const request = db
            .transaction(STORE_NAME, 'readonly')
            .objectStore(STORE_NAME)
            .get(key);
          request.onsuccess = () => resolve(request.result ?? null);
          request.onerror = () => reject(request.error);
        });
      } finally {
        db.close();
      }
    },
    async set(key, value) {
      const db = await open();
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = db.transaction(STORE_NAME, 'readwrite');
          transaction.objectStore(STORE_NAME).put(value, key);
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
        });
      } finally {
        db.close();
      }
    },
  };
}

export function localStorageBackend(
  storage: Storage | undefined =
    typeof localStorage !== 'undefined' ? localStorage : undefined,
): KeyValueBackend | null {
  if (!storage) return null;
  return {
    async get(key) {
      const raw = storage.getItem(`${LOCAL_FALLBACK_KEY}:${key}`);
      return raw ? (JSON.parse(raw) as unknown) : null;
    },
    async set(key, value) {
      storage.setItem(`${LOCAL_FALLBACK_KEY}:${key}`, JSON.stringify(value));
    },
  };
}

export interface TabStore {
  load(fallback: TabsState): Promise<TabsState | null>;
  save(state: TabsState): Promise<void>;
}

/**
 * Loja de abas sobre o primeiro backend disponível. `load` devolve
 * null quando ainda não há nada salvo (primeira execução da Fase 3:
 * quem chama migra os slots antigos).
 */
export function createTabStore(
  backends: (KeyValueBackend | null)[] = [
    indexedDbBackend(),
    localStorageBackend(),
  ],
): TabStore {
  const available = backends.filter(
    (backend): backend is KeyValueBackend => backend !== null,
  );
  return {
    async load(fallback) {
      for (const backend of available) {
        try {
          const value = await backend.get(TABS_KEY);
          if (value !== null && value !== undefined) {
            return sanitizeTabsState(value, fallback);
          }
        } catch {
          // Tenta o próximo backend.
        }
      }
      return null;
    },
    async save(state) {
      for (const backend of available) {
        try {
          await backend.set(TABS_KEY, state);
          return;
        } catch {
          // Tenta o próximo backend; sem persistência o app segue.
        }
      }
    },
  };
}
