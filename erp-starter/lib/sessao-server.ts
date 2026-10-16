import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { Papel } from "@/lib/papeis";
import type { Sessao } from "@/lib/empresa-context";
import type { MinhaAssinatura } from "@/lib/assinatura";

export const COOKIE_EMPRESA_ATIVA = "empresa_ativa";

type EmpresaResumo = { id: string; nome_fantasia: string | null; razao_social: string };

const nomeEmpresa = (e: EmpresaResumo) => e.nome_fantasia || e.razao_social;

// Usuário logado, perfil e empresa ativa. Cacheado por requisição para layouts e páginas.
// - admin_erp escolhe a empresa ativa (cookie); se não escolheu, usa a primeira.
// - demais papéis usam sempre a empresa do próprio perfil.
export const getSessao = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { supabase, user: null, sessao: null, motivo: "sem_login" as const };

  const [{ data: perfil }, { data: assinaturaDados }] = await Promise.all([
    supabase
      .from("usuarios")
      .select("nome, role, ativo, empresa_id, empresas(id, nome_fantasia, razao_social)")
      .eq("id", user.id)
      .maybeSingle(),
    supabase.rpc("minha_assinatura"),
  ]);

  if (!perfil) return { supabase, user, sessao: null, motivo: "sem_perfil" as const };
  if (!perfil.ativo) return { supabase, user, sessao: null, motivo: "inativo" as const };

  const papel = perfil.role as Papel;
  // O admin master não tem assinatura; empresa bloqueada nem consegue ler os próprios dados.
  const assinatura = papel === "admin_erp" ? null : ((assinaturaDados as MinhaAssinatura | null) ?? null);
  if (assinatura?.fase === "bloqueada") {
    return { supabase, user, sessao: null, motivo: "bloqueada" as const, assinatura };
  }
  let empresas: { id: string; nome: string }[] = [];
  let empresa: { id: string; nome: string } | null = null;

  if (papel === "admin_erp") {
    const { data } = await supabase
      .from("empresas")
      .select("id, nome_fantasia, razao_social")
      .eq("ativo", true)
      .order("nome_fantasia");
    empresas = (data ?? []).map((e) => ({ id: e.id, nome: nomeEmpresa(e) }));
    const escolhida = (await cookies()).get(COOKIE_EMPRESA_ATIVA)?.value;
    empresa = empresas.find((e) => e.id === escolhida) ?? empresas[0] ?? null;
  } else {
    const propria = perfil.empresas as unknown as EmpresaResumo | null;
    if (!propria) return { supabase, user, sessao: null, motivo: "sem_empresa" as const };
    empresa = { id: propria.id, nome: nomeEmpresa(propria) };
  }

  // Recursos do plano: o usuário da empresa já recebe na assinatura; o admin master consulta a empresa ativa.
  let recursos: string[] | null = assinatura ? (assinatura.recursos ?? null) : null;
  if (papel === "admin_erp" && empresa) {
    const { data } = await supabase.rpc("meus_recursos", { p_empresa: empresa.id });
    recursos = (data as string[] | null) ?? null;
  }

  const sessao: Sessao = {
    papel,
    usuarioId: user.id,
    usuarioNome: perfil.nome || user.email || "",
    usuarioEmail: user.email ?? "",
    empresaId: empresa?.id ?? null,
    empresaNome: empresa?.nome ?? null,
    empresas,
    assinatura,
    recursos,
  };

  return { supabase, user, sessao, motivo: null };
});
