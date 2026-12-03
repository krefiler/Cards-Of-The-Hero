// O save local no navegador, visto pelo Sincronizador: os mesmos textos que o jogo guarda, mais uma chave com a história da sincronização.
import { META_VAZIA, type ArmazenamentoLocal, type MetaDaNuvem, type PacoteLocal } from "./sincronia";
import { PROFILE_KEY, SAVE_KEY, type KeyValueStore } from "../ui/storage";

export const NUVEM_KEY = "cardsofthehero.nuvem";

export class ArmazenamentoLocalDoNavegador implements ArmazenamentoLocal {
  constructor(private store: KeyValueStore) {}

  private seguro<T>(fn: () => T, padrao: T): T {
    try {
      return fn();
    } catch {
      return padrao;
    }
  }

  ler(): PacoteLocal {
    return {
      perfil: this.seguro(() => this.store.getItem(PROFILE_KEY), null),
      run: this.seguro(() => this.store.getItem(SAVE_KEY), null),
    };
  }

  gravar(p: PacoteLocal): void {
    this.seguro(() => {
      if (p.perfil === null) this.store.removeItem(PROFILE_KEY); else this.store.setItem(PROFILE_KEY, p.perfil);
      if (p.run === null) this.store.removeItem(SAVE_KEY); else this.store.setItem(SAVE_KEY, p.run);
    }, undefined);
  }

  lerMeta(): MetaDaNuvem {
    return this.seguro(() => {
      const texto = this.store.getItem(NUVEM_KEY);
      if (!texto) return META_VAZIA;
      const m = JSON.parse(texto) as Partial<MetaDaNuvem>;
      return {
        usuarioId: typeof m.usuarioId === "string" ? m.usuarioId : null,
        sincronizadoEm: typeof m.sincronizadoEm === "string" ? m.sincronizadoEm : null,
        pendente: m.pendente === true,
        modificadoEm: typeof m.modificadoEm === "string" ? m.modificadoEm : null,
      };
    }, META_VAZIA);
  }

  gravarMeta(meta: MetaDaNuvem): void {
    this.seguro(() => this.store.setItem(NUVEM_KEY, JSON.stringify(meta)), undefined);
  }
}
