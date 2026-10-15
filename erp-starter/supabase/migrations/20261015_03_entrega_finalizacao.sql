-- Data de entrega (base do kanban), finalização de pedido e cadastros restritos aos admins.

alter table public.pedidos add column if not exists data_entrega date;
alter table public.pedidos add column if not exists data_finalizacao timestamptz;
alter table public.pedidos add column if not exists finalizado_por uuid references auth.users (id);

-- "Concluído" passa a se chamar "Finalizado" (futuro: "Faturado", com emissão de NF-e)
update public.pedidos set status = 'Finalizado' where status = 'Concluído';

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() in ('admin_erp', 'admin_empresa'), false)
$$;
grant execute on function public.eh_admin() to authenticated;

-- Clientes e produtos: todos da empresa leem; só admins cadastram/alteram.
drop policy if exists "cria clientes" on public.clientes;
drop policy if exists "altera clientes" on public.clientes;
drop policy if exists "cria itens" on public.itens;
drop policy if exists "altera itens" on public.itens;

create policy "admin cria clientes" on public.clientes for insert to authenticated
  with check (public.eh_admin() and public.pode_acessar_empresa(empresa_id));
create policy "admin altera clientes" on public.clientes for update to authenticated
  using (public.eh_admin() and public.pode_acessar_empresa(empresa_id))
  with check (public.eh_admin() and public.pode_acessar_empresa(empresa_id));

create policy "admin cria itens" on public.itens for insert to authenticated
  with check (public.eh_admin() and public.pode_acessar_empresa(empresa_id));
create policy "admin altera itens" on public.itens for update to authenticated
  using (public.eh_admin() and public.pode_acessar_empresa(empresa_id))
  with check (public.eh_admin() and public.pode_acessar_empresa(empresa_id));

-- Pedidos: alteração livre só para admins; usuário comum apenas finaliza (função abaixo).
drop policy if exists "altera pedidos" on public.pedidos;
create policy "admin altera pedidos" on public.pedidos for update to authenticated
  using (public.eh_admin() and public.pode_acessar_empresa(empresa_id))
  with check (public.eh_admin() and public.pode_acessar_empresa(empresa_id));

create or replace function public.finalizar_pedido(p_pedido_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pedido public.pedidos%rowtype;
begin
  select * into v_pedido from public.pedidos where id = p_pedido_id;

  if not found or not public.pode_acessar_empresa(v_pedido.empresa_id) then
    raise exception 'Pedido não encontrado';
  end if;
  if v_pedido.status in ('Finalizado', 'Cancelado') then
    raise exception 'Pedido já está %', lower(v_pedido.status);
  end if;

  update public.pedidos
     set status = 'Finalizado', data_finalizacao = now(), finalizado_por = auth.uid()
   where id = p_pedido_id;
end;
$$;
grant execute on function public.finalizar_pedido(bigint) to authenticated;

-- criar_pedido ganha a data de entrega
drop function if exists public.criar_pedido(bigint, jsonb, text, numeric, text, uuid);

create or replace function public.criar_pedido(
  p_cliente_id bigint,
  p_itens jsonb,
  p_status text default 'Emitido',
  p_desconto numeric default 0,
  p_observacoes text default null,
  p_empresa_id uuid default null,
  p_data_entrega date default null
)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_empresa uuid := case when public.eh_admin_erp() then p_empresa_id else public.minha_empresa_id() end;
  v_pedido_id bigint;
  v_total numeric;
begin
  if v_empresa is null then
    raise exception 'Empresa não definida para o pedido';
  end if;

  if not exists (select 1 from public.clientes where id = p_cliente_id and empresa_id = v_empresa) then
    raise exception 'Cliente não pertence à empresa';
  end if;

  if p_itens is null or jsonb_array_length(p_itens) = 0 then
    raise exception 'O pedido precisa de pelo menos um produto';
  end if;

  -- Preço vem do cadastro do produto, não do navegador.
  select coalesce(sum(i.preco * (x->>'quantidade')::numeric), 0)
    into v_total
    from jsonb_array_elements(p_itens) x
    join public.itens i on i.id = (x->>'item_id')::bigint and i.empresa_id = v_empresa;

  insert into public.pedidos (empresa_id, cliente_id, status, valor_total, valor_desconto, valor_final, observacoes, data_entrega)
  values (v_empresa, p_cliente_id, coalesce(p_status, 'Emitido'), v_total,
          coalesce(p_desconto, 0), greatest(v_total - coalesce(p_desconto, 0), 0), p_observacoes,
          coalesce(p_data_entrega, (now() at time zone 'America/Sao_Paulo')::date))
  returning id into v_pedido_id;

  insert into public.itens_pedido (pedido_id, item_id, quantidade, preco_unitario, preco_total, cfop)
  select v_pedido_id, i.id, (x->>'quantidade')::numeric, i.preco,
         i.preco * (x->>'quantidade')::numeric, '5102'
    from jsonb_array_elements(p_itens) x
    join public.itens i on i.id = (x->>'item_id')::bigint and i.empresa_id = v_empresa;

  return v_pedido_id;
end;
$$;

grant execute on function public.criar_pedido(bigint, jsonb, text, numeric, text, uuid, date) to authenticated;
