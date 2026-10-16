-- Recursos por plano: o que cada plano libera além do ERP (clientes, produtos, pedidos, kanban, painel).
--   nfe_sefaz      → NF-e emitida pelo próprio sistema, direto na SEFAZ (certificado A1)
--   nfse_nacional  → NFS-e pela API do Sistema Nacional (em construção)
--   nfa_portal     → NFA-e preenchida no portal da Receita/PR pela extensão Nota Fácil PR (integração em andamento)
--   nfse_portal    → NFS-e preenchida no Emissor Nacional pela extensão (em construção)
-- Empresa sem assinatura ou sem plano não tem restrição de recursos.

alter table public.planos
  add column if not exists recursos text[] not null default '{}',
  add column if not exists destaque boolean not null default false,
  add column if not exists ordem smallint not null default 0;

alter table public.planos drop constraint if exists planos_recursos_validos;
alter table public.planos add constraint planos_recursos_validos
  check (recursos <@ array['nfe_sefaz', 'nfse_nacional', 'nfa_portal', 'nfse_portal']::text[]);

-- Recursos da empresa (null = sem restrição)
create or replace function public.recursos_empresa(p_empresa uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select p.recursos
    from public.assinaturas a
    join public.planos p on p.id = a.plano_id
   where a.empresa_id = p_empresa
$$;

create or replace function public.empresa_tem_recurso(p_empresa uuid, p_recurso text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(p_recurso = any (public.recursos_empresa(p_empresa)), true)
$$;

-- Leitura pelo app: só da empresa que o usuário pode acessar.
create or replace function public.meus_recursos(p_empresa uuid)
returns text[] language sql stable security definer set search_path = public as $$
  select case when public.pode_acessar_empresa(p_empresa) then public.recursos_empresa(p_empresa) end
$$;

revoke execute on function public.recursos_empresa(uuid), public.empresa_tem_recurso(uuid, text) from public, anon, authenticated;
revoke execute on function public.meus_recursos(uuid) from public, anon;
grant execute on function public.meus_recursos(uuid) to authenticated;

-- Emissão real (fora da simulação) exige o recurso nfe_sefaz. Vale para telas, API e RPCs.
create or replace function public.barrar_nfe_sem_recurso()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.eh_admin_erp() or new.simulacao then
    return new;
  end if;
  if not public.empresa_tem_recurso(new.empresa_id, 'nfe_sefaz') then
    raise exception 'A emissão de NF-e direto na SEFAZ faz parte do plano Completo. Fale com o administrador do ERP para mudar de plano.'
      using errcode = 'P0001', hint = 'recurso_nfe_sefaz';
  end if;
  return new;
end;
$$;
revoke execute on function public.barrar_nfe_sem_recurso() from public, anon, authenticated;

do $$
declare
  t text;
begin
  foreach t in array array['notas_fiscais', 'nfe_eventos', 'nfe_inutilizacoes'] loop
    execute format('drop trigger if exists barrar_nfe_sem_recurso on public.%I', t);
    execute format(
      'create trigger barrar_nfe_sem_recurso before insert or update on public.%I
         for each row execute function public.barrar_nfe_sem_recurso()', t);
  end loop;
end;
$$;

-- Situação da própria empresa passa a trazer os recursos do plano.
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
    'plano', p.nome,
    'recursos', p.recursos
  )
  from public.assinaturas a
  left join public.planos p on p.id = a.plano_id
  where a.empresa_id = public.minha_empresa_id()
$$;

-- Site público: planos com recursos, destaque e ordem.
drop function if exists public.planos_publicos();
create function public.planos_publicos()
returns table (
  id bigint, nome text, descricao text, preco_mensal numeric, preco_trimestral numeric, preco_anual numeric,
  recursos text[], destaque boolean
)
language sql stable security definer set search_path = public as $$
  select id, nome, descricao, preco_mensal, preco_trimestral, preco_anual, recursos, destaque
    from public.planos
   where ativo
   order by ordem, preco_mensal, id
$$;
revoke execute on function public.planos_publicos() from public;
grant execute on function public.planos_publicos() to anon, authenticated;

-- ---------- Planos: Básico (emissão pelo portal) e Completo (emissão própria) ----------
-- O antigo "Essencial" vira o Completo, mantendo as assinaturas que já apontam para ele.
update public.planos
   set nome = 'Completo',
       descricao = 'Gestão completa e nota fiscal emitida pelo próprio sistema, direto na SEFAZ.',
       preco_mensal = 79.90, preco_trimestral = 215.70, preco_anual = 799.00,
       recursos = array['nfe_sefaz', 'nfse_nacional', 'nfa_portal', 'nfse_portal'],
       destaque = true, ordem = 2
 where nome in ('Essencial', 'Completo');

insert into public.planos (nome, descricao, preco_mensal, preco_trimestral, preco_anual, recursos, destaque, ordem)
select 'Básico', 'Gestão de vendas e nota preenchida automaticamente no portal da Receita, sem certificado digital.',
       39.90, 107.70, 399.00, array['nfa_portal', 'nfse_portal'], false, 1
where not exists (select 1 from public.planos where nome = 'Básico');
