-- Limite de acessos por empresa: o plano define quantos administradores e usuários estão incluídos;
-- acessos a mais são licenças extras na assinatura, cobradas por mês (preco_usuario_extra do plano).
-- Contam só os logins ativos: desativar um usuário libera a vaga.

alter table public.planos
  add column if not exists limite_admins smallint not null default 1 check (limite_admins >= 0),
  add column if not exists limite_usuarios smallint not null default 3 check (limite_usuarios >= 0),
  add column if not exists preco_usuario_extra numeric(12, 2) not null default 19.90 check (preco_usuario_extra >= 0);

alter table public.assinaturas
  add column if not exists admins_extras smallint not null default 0 check (admins_extras between 0 and 100),
  add column if not exists usuarios_extras smallint not null default 0 check (usuarios_extras between 0 and 100);

-- Limites e uso da empresa (null = empresa sem assinatura, sem limite)
create or replace function public.limites_empresa(p_empresa uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'admins_limite', coalesce(p.limite_admins, 1) + a.admins_extras,
    'usuarios_limite', coalesce(p.limite_usuarios, 3) + a.usuarios_extras,
    'admins_usados', (select count(*) from public.usuarios u
                       where u.empresa_id = p_empresa and u.ativo and u.role = 'admin_empresa'),
    'usuarios_usados', (select count(*) from public.usuarios u
                         where u.empresa_id = p_empresa and u.ativo and u.role = 'usuario_comum'),
    'admins_extras', a.admins_extras,
    'usuarios_extras', a.usuarios_extras,
    'preco_extra', coalesce(p.preco_usuario_extra, 0)
  )
  from public.assinaturas a
  left join public.planos p on p.id = a.plano_id
  where a.empresa_id = p_empresa
$$;

-- Leitura pelo app: só da empresa que o usuário pode acessar
create or replace function public.meus_limites(p_empresa uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.pode_acessar_empresa(p_empresa) then public.limites_empresa(p_empresa) end
$$;

revoke execute on function public.limites_empresa(uuid) from public, anon, authenticated;
revoke execute on function public.meus_limites(uuid) from public, anon;
grant execute on function public.meus_limites(uuid) to authenticated;

-- Vale para qualquer caminho, inclusive a Edge Function (service role).
create or replace function public.validar_limite_usuarios()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_lim jsonb;
  v_limite int;
  v_usados int;
begin
  if not new.ativo or new.empresa_id is null or new.role not in ('admin_empresa', 'usuario_comum') then
    return new;
  end if;
  -- Já ocupava a vaga (mesmo papel e empresa, ativo): nada muda
  if tg_op = 'UPDATE' and old.ativo and old.role = new.role and old.empresa_id is not distinct from new.empresa_id then
    return new;
  end if;

  v_lim := public.limites_empresa(new.empresa_id);
  if v_lim is null then
    return new;
  end if;

  v_limite := case when new.role = 'admin_empresa' then (v_lim->>'admins_limite')::int else (v_lim->>'usuarios_limite')::int end;
  select count(*) into v_usados
    from public.usuarios u
   where u.empresa_id = new.empresa_id and u.ativo and u.role = new.role and u.id <> new.id;

  if v_usados >= v_limite then
    raise exception '%', case when new.role = 'admin_empresa'
      then format('O plano inclui %s administrador(es) e todos já estão em uso. Desative um administrador ou contrate um acesso extra.', v_limite)
      else format('O plano inclui %s usuário(s) e todos já estão em uso. Desative um usuário ou contrate um acesso extra.', v_limite)
    end using errcode = 'P0001', hint = 'limite_usuarios';
  end if;
  return new;
end;
$$;
revoke execute on function public.validar_limite_usuarios() from public, anon, authenticated;

drop trigger if exists validar_limite_usuarios on public.usuarios;
create trigger validar_limite_usuarios before insert or update on public.usuarios
  for each row execute function public.validar_limite_usuarios();
