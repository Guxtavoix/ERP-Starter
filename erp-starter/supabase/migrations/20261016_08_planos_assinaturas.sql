-- Planos e assinaturas: cada empresa paga um plano (mensal, trimestral ou anual) ao admin master.
-- Cobrança manual: o admin master registra cada pagamento, que estende o vencimento.
--
-- Fases da assinatura (fase_assinatura):
--   ativa            → até o vencimento (ou empresa sem assinatura cadastrada)
--   tolerancia       → venceu há até dias_tolerancia dias: tudo funciona, com aviso
--   somente_leitura  → passou da tolerância: consulta e baixa XML/DANFE, mas não grava nada
--   bloqueada        → passou do prazo de leitura, ou suspensa manualmente: sem acesso aos dados
-- O admin master nunca é bloqueado.

-- ---------- Tabelas ----------
create table if not exists public.planos (
  id bigint generated always as identity primary key,
  nome text not null,
  descricao text,
  preco_mensal numeric(12, 2) not null check (preco_mensal >= 0),
  preco_trimestral numeric(12, 2) not null check (preco_trimestral >= 0),
  preco_anual numeric(12, 2) not null check (preco_anual >= 0),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create table if not exists public.assinaturas (
  empresa_id uuid primary key references public.empresas (id) on delete cascade,
  plano_id bigint references public.planos (id),
  periodicidade text not null default 'mensal' check (periodicidade in ('mensal', 'trimestral', 'anual')),
  valor numeric(12, 2) not null default 0 check (valor >= 0),
  vence_em date not null,
  teste boolean not null default false,
  dias_tolerancia smallint not null default 5 check (dias_tolerancia between 0 and 60),
  dias_somente_leitura smallint not null default 30 check (dias_somente_leitura between 0 and 365),
  suspensa boolean not null default false,
  observacoes text,
  atualizado_em timestamptz not null default now()
);

create table if not exists public.pagamentos_assinatura (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas (id) on delete cascade,
  plano_id bigint references public.planos (id),
  periodicidade text not null check (periodicidade in ('mensal', 'trimestral', 'anual')),
  valor numeric(12, 2) not null check (valor >= 0),
  forma text not null check (forma in ('pix', 'boleto', 'cartao', 'transferencia', 'dinheiro', 'outro')),
  pago_em date not null,
  referencia_inicio date not null,
  referencia_fim date not null,
  observacoes text,
  registrado_por uuid references auth.users (id),
  criado_em timestamptz not null default now()
);
create index if not exists pagamentos_assinatura_empresa on public.pagamentos_assinatura (empresa_id, pago_em desc);

-- ---------- Fase da assinatura ----------
create or replace function public.hoje_brasil()
returns date language sql stable set search_path = public as $$
  select (now() at time zone 'America/Sao_Paulo')::date
$$;

create or replace function public.fase_assinatura(p_empresa uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select case
      when a.suspensa then 'bloqueada'
      when public.hoje_brasil() <= a.vence_em then 'ativa'
      when public.hoje_brasil() <= a.vence_em + a.dias_tolerancia then 'tolerancia'
      when public.hoje_brasil() <= a.vence_em + a.dias_tolerancia + a.dias_somente_leitura then 'somente_leitura'
      else 'bloqueada'
    end
    from public.assinaturas a where a.empresa_id = p_empresa
  ), 'ativa')
$$;

-- Leitura: bloqueada perde acesso aos dados (o admin master continua vendo tudo).
create or replace function public.pode_acessar_empresa(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_admin_erp()
      or (p_empresa is not null and p_empresa = public.minha_empresa_id()
          and public.fase_assinatura(p_empresa) <> 'bloqueada')
$$;

-- Escrita: só nas fases ativa e tolerância.
create or replace function public.pode_operar_empresa(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_admin_erp() or public.fase_assinatura(p_empresa) in ('ativa', 'tolerancia')
$$;

-- fase_assinatura e pode_operar_empresa são usadas só por dentro (RLS, trigger e funções security definer).
revoke execute on function public.fase_assinatura(uuid), public.pode_operar_empresa(uuid) from public, anon, authenticated;

-- Trigger de escrita: vale para qualquer caminho (telas, RPCs security definer, API).
-- Chamadas sem usuário (service role, Edge Functions) não são barradas.
create or replace function public.barrar_escrita_sem_assinatura()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_linha jsonb := to_jsonb(coalesce(new, old));
  v_empresa uuid;
begin
  if auth.uid() is null then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'itens_pedido' then
    select empresa_id into v_empresa from public.pedidos where id = (v_linha->>'pedido_id')::bigint;
  elsif tg_table_name = 'empresas' then
    v_empresa := (v_linha->>'id')::uuid;
  else
    v_empresa := (v_linha->>'empresa_id')::uuid;
  end if;

  if v_empresa is not null and not public.pode_operar_empresa(v_empresa) then
    raise exception 'Assinatura vencida: o sistema está em modo somente leitura. Fale com o administrador do ERP para regularizar.'
      using errcode = 'P0001', hint = 'assinatura_vencida';
  end if;
  return coalesce(new, old);
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['clientes', 'itens', 'pedidos', 'itens_pedido', 'notas_fiscais', 'nfe_eventos',
                           'nfe_inutilizacoes', 'empresa_certificados', 'sefaz_consultas', 'empresas']
  loop
    execute format('drop trigger if exists barrar_escrita_sem_assinatura on public.%I', t);
    execute format(
      'create trigger barrar_escrita_sem_assinatura before insert or update or delete on public.%I
         for each row execute function public.barrar_escrita_sem_assinatura()', t);
  end loop;
end;
$$;

-- ---------- Situação da própria empresa (funciona mesmo bloqueada, para a tela de aviso) ----------
create or replace function public.minha_assinatura()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'fase', public.fase_assinatura(a.empresa_id),
    'vence_em', a.vence_em,
    'dias_para_vencer', a.vence_em - public.hoje_brasil(),
    'somente_leitura_em', a.vence_em + a.dias_tolerancia + 1,
    'bloqueio_em', a.vence_em + a.dias_tolerancia + a.dias_somente_leitura + 1,
    'teste', a.teste,
    'suspensa', a.suspensa,
    'periodicidade', a.periodicidade,
    'valor', a.valor,
    'plano', p.nome
  )
  from public.assinaturas a
  left join public.planos p on p.id = a.plano_id
  where a.empresa_id = public.minha_empresa_id()
$$;
grant execute on function public.minha_assinatura() to authenticated;

-- ---------- Pagamento: registra e estende o vencimento ----------
-- Pago dentro da tolerância: o novo período começa no vencimento anterior (mantém o ciclo).
-- Pago depois: começa na data do pagamento (não cobra o tempo em que ficou bloqueado).
create or replace function public.registrar_pagamento_assinatura(
  p_empresa_id uuid,
  p_valor numeric,
  p_forma text,
  p_pago_em date,
  p_periodicidade text,
  p_observacoes text default null
)
returns public.pagamentos_assinatura
language plpgsql security definer set search_path = public as $$
declare
  v_ass public.assinaturas%rowtype;
  v_inicio date;
  v_fim date;
  v_pag public.pagamentos_assinatura;
begin
  if not public.eh_admin_erp() then
    raise exception 'Somente o admin master registra pagamentos';
  end if;
  select * into v_ass from public.assinaturas where empresa_id = p_empresa_id for update;
  if not found then
    raise exception 'Empresa sem assinatura cadastrada';
  end if;

  v_inicio := case when p_pago_em <= v_ass.vence_em + v_ass.dias_tolerancia then v_ass.vence_em else p_pago_em end;
  v_fim := (v_inicio + case p_periodicidade
                         when 'mensal' then interval '1 month'
                         when 'trimestral' then interval '3 months'
                         when 'anual' then interval '1 year'
                       end)::date;
  if v_fim is null then
    raise exception 'Periodicidade inválida';
  end if;

  insert into public.pagamentos_assinatura
    (empresa_id, plano_id, periodicidade, valor, forma, pago_em, referencia_inicio, referencia_fim, observacoes, registrado_por)
  values
    (p_empresa_id, v_ass.plano_id, p_periodicidade, p_valor, p_forma, p_pago_em, v_inicio, v_fim, p_observacoes, auth.uid())
  returning * into v_pag;

  update public.assinaturas
     set vence_em = v_fim, periodicidade = p_periodicidade, valor = p_valor,
         teste = false, suspensa = false, atualizado_em = now()
   where empresa_id = p_empresa_id;

  return v_pag;
end;
$$;
grant execute on function public.registrar_pagamento_assinatura(uuid, numeric, text, date, text, text) to authenticated;

-- ---------- Nova empresa começa com 14 dias de teste no primeiro plano ativo ----------
create or replace function public.criar_assinatura_teste()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.assinaturas (empresa_id, plano_id, periodicidade, valor, vence_em, teste)
  select new.id, p.id, 'mensal', coalesce(p.preco_mensal, 0), public.hoje_brasil() + 14, true
    from (select 1) x left join lateral (select * from public.planos where ativo order by id limit 1) p on true
  on conflict (empresa_id) do nothing;
  return new;
end;
$$;
drop trigger if exists criar_assinatura_teste on public.empresas;
create trigger criar_assinatura_teste after insert on public.empresas
  for each row execute function public.criar_assinatura_teste();

-- ---------- RLS ----------
alter table public.planos enable row level security;
alter table public.assinaturas enable row level security;
alter table public.pagamentos_assinatura enable row level security;

create policy "admin master le planos" on public.planos for select to authenticated using (public.eh_admin_erp());
create policy "admin master cria planos" on public.planos for insert to authenticated with check (public.eh_admin_erp());
create policy "admin master altera planos" on public.planos for update to authenticated
  using (public.eh_admin_erp()) with check (public.eh_admin_erp());

create policy "le assinaturas" on public.assinaturas for select to authenticated
  using (public.eh_admin_erp() or (public.eh_admin() and empresa_id = public.minha_empresa_id()));
create policy "admin master cria assinaturas" on public.assinaturas for insert to authenticated
  with check (public.eh_admin_erp());
create policy "admin master altera assinaturas" on public.assinaturas for update to authenticated
  using (public.eh_admin_erp()) with check (public.eh_admin_erp());

create policy "le pagamentos" on public.pagamentos_assinatura for select to authenticated
  using (public.eh_admin_erp() or (public.eh_admin() and empresa_id = public.minha_empresa_id()));
-- Pagamentos são gravados só pela função registrar_pagamento_assinatura.

-- ---------- Dados iniciais ----------
-- Plano de exemplo (preços editáveis na tela Assinaturas).
insert into public.planos (nome, descricao, preco_mensal, preco_trimestral, preco_anual)
select 'Essencial', 'Clientes, produtos, pedidos, kanban e emissão de NF-e', 99.90, 269.70, 958.80
where not exists (select 1 from public.planos);

-- Empresas já cadastradas: 30 dias de teste.
insert into public.assinaturas (empresa_id, plano_id, periodicidade, valor, vence_em, teste)
select e.id, (select id from public.planos order by id limit 1), 'mensal',
       (select preco_mensal from public.planos order by id limit 1), public.hoje_brasil() + 30, true
  from public.empresas e
on conflict (empresa_id) do nothing;

-- ---------- Permissões das funções ----------
-- Funções de trigger não são chamadas pela API; as RPCs são só para usuários logados.
revoke execute on function public.barrar_escrita_sem_assinatura(), public.criar_assinatura_teste() from public, anon, authenticated;
revoke execute on function public.minha_assinatura(),
  public.registrar_pagamento_assinatura(uuid, numeric, text, date, text, text) from public, anon;
