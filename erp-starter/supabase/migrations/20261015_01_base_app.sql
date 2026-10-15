-- Ajustes base para o app (aditivos: não removem nenhum acesso existente).

-- Empresa do usuário logado, usada pelo app e pelas políticas de RLS.
create or replace function public.minha_empresa_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select empresa_id from public.usuarios where id = auth.uid()
$$;

-- Usuário lê o próprio perfil e a própria empresa.
create policy "usuario le o proprio perfil" on public.usuarios
  for select to authenticated using (id = auth.uid());

create policy "usuario le a propria empresa" on public.empresas
  for select to authenticated using (id = public.minha_empresa_id());

-- Edição/inativação de registros (antes só existia INSERT/SELECT).
create policy "Enable update for authenticated users only" on public.clientes
  for update to authenticated using (true) with check (true);
create policy "Enable update for authenticated users only" on public.itens
  for update to authenticated using (true) with check (true);
create policy "Enable update for authenticated users only" on public.pedidos
  for update to authenticated using (true) with check (true);

-- Observações do pedido (o formulário já tinha o campo, mas a coluna não existia).
alter table public.pedidos add column if not exists observacoes text;

-- Defaults incorretos: o texto literal 'NOT NULL' era gravado quando o campo vinha vazio.
alter table public.itens alter column nome drop default;
alter table public.clientes alter column documento drop default;

-- Cria pedido + itens numa única transação: se um item falhar, nada é gravado.
create or replace function public.criar_pedido(
  p_cliente_id bigint,
  p_itens jsonb,
  p_status text default 'Emitido',
  p_desconto numeric default 0,
  p_observacoes text default null
)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_empresa uuid := public.minha_empresa_id();
  v_pedido_id bigint;
  v_total numeric;
begin
  if v_empresa is null then
    raise exception 'Usuário sem empresa vinculada';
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

grant execute on function public.criar_pedido(bigint, jsonb, text, numeric, text) to authenticated;
grant execute on function public.minha_empresa_id() to authenticated;
