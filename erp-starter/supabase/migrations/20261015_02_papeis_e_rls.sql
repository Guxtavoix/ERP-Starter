-- Cadeia de permissões:
--   admin_erp      → administrador master: todas as empresas e todos os usuários
--   admin_empresa  → administra os dados e os usuários da própria empresa
--   usuario_comum  → opera clientes, produtos e pedidos da própria empresa
-- Usuários são criados/alterados pela Edge Function "gerenciar-usuarios" (service role),
-- por isso a tabela usuarios não tem políticas de escrita.

alter table public.usuarios add column if not exists ativo boolean not null default true;

-- ---------- Funções auxiliares (security definer: leem usuarios sem passar pelo RLS) ----------
create or replace function public.meu_papel()
returns text language sql stable security definer set search_path = public as $$
  select role from public.usuarios where id = auth.uid() and ativo
$$;

create or replace function public.minha_empresa_id()
returns uuid language sql stable security definer set search_path = public as $$
  select empresa_id from public.usuarios where id = auth.uid() and ativo
$$;

create or replace function public.eh_admin_erp()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.meu_papel() = 'admin_erp', false)
$$;

create or replace function public.pode_acessar_empresa(p_empresa uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.eh_admin_erp() or (p_empresa is not null and p_empresa = public.minha_empresa_id())
$$;

grant execute on function public.meu_papel(), public.minha_empresa_id(), public.eh_admin_erp(),
  public.pode_acessar_empresa(uuid) to authenticated;

-- ---------- Remove políticas antigas (leitura pública e escrita liberada) ----------
drop policy if exists "Enable read access for all users" on public.clientes;
drop policy if exists "Enable insert for authenticated users only" on public.clientes;
drop policy if exists "Enable update for authenticated users only" on public.clientes;
drop policy if exists "Enable read access for all users" on public.itens;
drop policy if exists "Enable insert for authenticated users only" on public.itens;
drop policy if exists "Enable update for authenticated users only" on public.itens;
drop policy if exists "Enable read access for all users" on public.pedidos;
drop policy if exists "Enable insert for authenticated users only" on public.pedidos;
drop policy if exists "Enable update for authenticated users only" on public.pedidos;
drop policy if exists "Enable read access for all users" on public.itens_pedido;
drop policy if exists "Enable insert for authenticated users only" on public.itens_pedido;
drop policy if exists "usuario le o proprio perfil" on public.usuarios;
drop policy if exists "usuario le a propria empresa" on public.empresas;

-- ---------- Dados da empresa ----------
create policy "acesso clientes" on public.clientes for select to authenticated
  using (public.pode_acessar_empresa(empresa_id));
create policy "cria clientes" on public.clientes for insert to authenticated
  with check (public.pode_acessar_empresa(empresa_id));
create policy "altera clientes" on public.clientes for update to authenticated
  using (public.pode_acessar_empresa(empresa_id)) with check (public.pode_acessar_empresa(empresa_id));

create policy "acesso itens" on public.itens for select to authenticated
  using (public.pode_acessar_empresa(empresa_id));
create policy "cria itens" on public.itens for insert to authenticated
  with check (public.pode_acessar_empresa(empresa_id));
create policy "altera itens" on public.itens for update to authenticated
  using (public.pode_acessar_empresa(empresa_id)) with check (public.pode_acessar_empresa(empresa_id));

create policy "acesso pedidos" on public.pedidos for select to authenticated
  using (public.pode_acessar_empresa(empresa_id));
create policy "cria pedidos" on public.pedidos for insert to authenticated
  with check (public.pode_acessar_empresa(empresa_id));
create policy "altera pedidos" on public.pedidos for update to authenticated
  using (public.pode_acessar_empresa(empresa_id)) with check (public.pode_acessar_empresa(empresa_id));

create policy "acesso itens do pedido" on public.itens_pedido for select to authenticated
  using (exists (select 1 from public.pedidos p where p.id = pedido_id and public.pode_acessar_empresa(p.empresa_id)));
create policy "cria itens do pedido" on public.itens_pedido for insert to authenticated
  with check (exists (select 1 from public.pedidos p where p.id = pedido_id and public.pode_acessar_empresa(p.empresa_id)));

-- ---------- Empresas ----------
create policy "acesso empresas" on public.empresas for select to authenticated
  using (public.pode_acessar_empresa(id));
create policy "admin master cria empresas" on public.empresas for insert to authenticated
  with check (public.eh_admin_erp());
create policy "altera empresas" on public.empresas for update to authenticated
  using (public.eh_admin_erp() or (public.meu_papel() = 'admin_empresa' and id = public.minha_empresa_id()))
  with check (public.eh_admin_erp() or (public.meu_papel() = 'admin_empresa' and id = public.minha_empresa_id()));

-- ---------- Usuários (somente leitura pelo app) ----------
create policy "acesso usuarios" on public.usuarios for select to authenticated
  using (
    id = auth.uid()
    or public.eh_admin_erp()
    or (public.meu_papel() = 'admin_empresa' and empresa_id = public.minha_empresa_id())
  );

-- ---------- Pedido: admin master informa a empresa; demais usam a própria ----------
drop function if exists public.criar_pedido(bigint, jsonb, text, numeric, text);

create or replace function public.criar_pedido(
  p_cliente_id bigint,
  p_itens jsonb,
  p_status text default 'Emitido',
  p_desconto numeric default 0,
  p_observacoes text default null,
  p_empresa_id uuid default null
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

  insert into public.pedidos (empresa_id, cliente_id, status, valor_total, valor_desconto, valor_final, observacoes)
  values (v_empresa, p_cliente_id, coalesce(p_status, 'Emitido'), v_total,
          coalesce(p_desconto, 0), greatest(v_total - coalesce(p_desconto, 0), 0), p_observacoes)
  returning id into v_pedido_id;

  insert into public.itens_pedido (pedido_id, item_id, quantidade, preco_unitario, preco_total, cfop)
  select v_pedido_id, i.id, (x->>'quantidade')::numeric, i.preco,
         i.preco * (x->>'quantidade')::numeric, '5102'
    from jsonb_array_elements(p_itens) x
    join public.itens i on i.id = (x->>'item_id')::bigint and i.empresa_id = v_empresa;

  return v_pedido_id;
end;
$$;

grant execute on function public.criar_pedido(bigint, jsonb, text, numeric, text, uuid) to authenticated;
