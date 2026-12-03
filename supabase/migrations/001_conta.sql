-- Etapa 13: conta, perfil público e save na nuvem.
-- Rodar uma vez no painel do Supabase (SQL Editor). Este arquivo NÃO é executado pelo jogo.

-- ---------- Tabelas ----------

create table public.perfis (
  user_id   uuid primary key references auth.users on delete cascade,
  apelido   text unique not null
            check (char_length(apelido) between 3 and 16 and apelido ~ '^[A-Za-z0-9_]+$'),
  criado_em timestamptz not null default now()
);

-- dados_perfil e dados_run guardam o save exatamente como o jogo o escreve, dentro de { "texto": "..." }:
-- o save é assinado e o jsonb reordenaria as chaves, o que quebraria a assinatura.
create table public.saves (
  user_id       uuid primary key references auth.users on delete cascade,
  dados_perfil  jsonb not null,
  dados_run     jsonb,
  versao        int not null default 1,
  atualizado_em timestamptz not null default now()
);

-- ---------- RLS: cada conta só enxerga e grava a própria linha ----------

alter table public.perfis enable row level security;
alter table public.saves  enable row level security;

create policy perfis_select on public.perfis for select to authenticated using (auth.uid() = user_id);
create policy perfis_insert on public.perfis for insert to authenticated with check (auth.uid() = user_id);
create policy perfis_update on public.perfis for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy saves_select on public.saves for select to authenticated using (auth.uid() = user_id);
create policy saves_insert on public.saves for insert to authenticated with check (auth.uid() = user_id);
create policy saves_update on public.saves for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------- Permissões explícitas (o projeto não libera acesso automático a tabelas novas) ----------
-- Sem delete: apagar a conta é remover o usuário em auth.users (cascata), pela função apagar_minha_conta() abaixo.

grant usage on schema public to authenticated;
grant select, insert, update on public.perfis to authenticated;
grant select, insert, update on public.saves to authenticated;
revoke all on public.perfis, public.saves from anon;

-- ---------- Funções (além do que foi pedido; ver o relatório da etapa) ----------

-- Apelido livre? Chamada antes do cadastro (ainda sem sessão), porque a RLS não deixa ver o perfil dos outros.
-- Só diz sim ou não; não devolve nenhum dado de ninguém.
create or replace function public.apelido_disponivel(p_apelido text)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select not exists (select 1 from public.perfis where lower(apelido) = lower(p_apelido));
$$;

revoke all on function public.apelido_disponivel(text) from public;
grant execute on function public.apelido_disponivel(text) to anon, authenticated;

-- Apagar a própria conta: remove o usuário da sessão em auth.users e o resto vai junto (on delete cascade).
-- O front-end não tem permissão de apagar usuários; esta função só apaga o dono da sessão.
create or replace function public.apagar_minha_conta()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'sem sessão';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.apagar_minha_conta() from public, anon;
grant execute on function public.apagar_minha_conta() to authenticated;
