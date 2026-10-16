-- Planos ativos para o site público (sem login): só nome, descrição e preços.
create or replace function public.planos_publicos()
returns table (id bigint, nome text, descricao text, preco_mensal numeric, preco_trimestral numeric, preco_anual numeric)
language sql stable security definer set search_path = public as $$
  select id, nome, descricao, preco_mensal, preco_trimestral, preco_anual
    from public.planos
   where ativo
   order by preco_mensal, id
$$;
revoke execute on function public.planos_publicos() from public;
grant execute on function public.planos_publicos() to anon, authenticated;
