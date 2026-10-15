-- Envio real à SEFAZ: numeração separada para homologação e registro do retorno.

-- A base de homologação da SEFAZ é separada da de produção; os testes não podem consumir
-- a numeração real da empresa.
alter table public.empresas add column if not exists proxima_nfe_homologacao integer not null default 1;

alter table public.notas_fiscais add column if not exists recibo text;        -- nRec (processamento assíncrono)
alter table public.notas_fiscais add column if not exists xml_retorno text;   -- última resposta da SEFAZ

-- Reserva atômica do próximo número, por ambiente (1 = produção, 2 = homologação)
drop function if exists public.reservar_numero_nfe(uuid);

create or replace function public.reservar_numero_nfe(p_empresa_id uuid, p_ambiente smallint)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_numero integer;
begin
  if not (public.eh_admin() and public.pode_acessar_empresa(p_empresa_id)) then
    raise exception 'Sem permissão';
  end if;

  if p_ambiente = 1 then
    update public.empresas set proxima_nfe = proxima_nfe + 1
     where id = p_empresa_id returning proxima_nfe - 1 into v_numero;
  else
    update public.empresas set proxima_nfe_homologacao = proxima_nfe_homologacao + 1
     where id = p_empresa_id returning proxima_nfe_homologacao - 1 into v_numero;
  end if;
  return v_numero;
end;
$$;
grant execute on function public.reservar_numero_nfe(uuid, smallint) to authenticated;
