// Onde o save da run e o perfil moram no navegador. Só conhece o `Storage` (getItem/setItem/removeItem),
// então os testes usam um objeto em memória e o jogo usa `localStorage`.
import {
  createProfile, restoreProfile, restoreRun, serializeProfile, serializeRun,
  type Content, type Profile, type RestoreResult, type RunState,
} from "../engine";

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const SAVE_KEY = "cardsofthehero.run";
export const PROFILE_KEY = "cardsofthehero.profile";

/** Armazenamento em memória (testes e navegadores sem `localStorage`). */
export class MemoryStore implements KeyValueStore {
  private data = new Map<string, string>();
  getItem(key: string): string | null { return this.data.get(key) ?? null; }
  setItem(key: string, value: string): void { this.data.set(key, value); }
  removeItem(key: string): void { this.data.delete(key); }
}

export class Persistence {
  /** Verdadeiro se o perfil guardado não pôde ser lido (outra versão): então não o sobrescrevemos. */
  profileLocked = false;
  /** Chamado depois de cada gravação do save ou do perfil (o jogo usa para subir para a nuvem). */
  aoGravar: (() => void) | null = null;

  constructor(private store: KeyValueStore, private content: Content) {}

  /** Texto do save guardado (o que é exportado), ou null. */
  savedText(): string | null {
    return this.safe(() => this.store.getItem(SAVE_KEY));
  }

  /** O save guardado, ou null se não há. Um save que não pôde ser lido volta com o motivo e fica guardado. */
  loadRun(): RestoreResult | null {
    const text = this.savedText();
    return text === null ? null : restoreRun(this.content, text);
  }

  saveRun(run: RunState): void {
    this.safe(() => this.store.setItem(SAVE_KEY, serializeRun(run)));
    this.aoGravar?.();
  }

  saveText(text: string): void {
    this.safe(() => this.store.setItem(SAVE_KEY, text));
    this.aoGravar?.();
  }

  clearRun(): void {
    this.safe(() => this.store.removeItem(SAVE_KEY));
    this.aoGravar?.();
  }

  /** O perfil guardado; novo se não há. Se não pôde ser lido, devolve um novo só para esta sessão e avisa em `error`. */
  loadProfile(): { profile: Profile; error: string | null } {
    const text = this.safe(() => this.store.getItem(PROFILE_KEY));
    if (text === null) return { profile: createProfile(), error: null };
    const r = restoreProfile(text, this.content);
    if (r.ok) return { profile: r.profile, error: null };
    if (r.reason === "tampered") {
      // Perfil editado fora do jogo: guarda uma cópia (para recuperar à mão, se foi engano) e recomeça limpo.
      this.safe(() => this.store.setItem(`${PROFILE_KEY}.rejected`, text));
      return { profile: createProfile(), error: `${r.message}. O perfil foi reiniciado` };
    }
    this.profileLocked = true;
    return { profile: createProfile(), error: r.message };
  }

  saveProfile(profile: Profile): void {
    if (this.profileLocked) return;
    this.safe(() => this.store.setItem(PROFILE_KEY, serializeProfile(profile)));
    this.aoGravar?.();
  }

  /** Storage cheio ou bloqueado não pode derrubar o jogo. */
  private safe<T>(fn: () => T): T | null {
    try {
      return fn();
    } catch {
      return null;
    }
  }
}
