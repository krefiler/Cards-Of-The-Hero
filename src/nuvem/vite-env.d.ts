interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Só no `npm run dev`: "1" pula a tela de login. No build de produção não tem efeito (nem existe no código). */
  readonly VITE_PULAR_LOGIN?: string;
  /** "0" esconde o botão "Entrar com o Google". */
  readonly VITE_GOOGLE_LOGIN?: string;
  /** Verdadeiro só no servidor de desenvolvimento do Vite. */
  readonly DEV?: boolean;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
