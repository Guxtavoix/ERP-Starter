import "server-only";
import { getSessao } from "@/lib/sessao-server";
import type { Ambiente } from "./sefaz/webservices";

export type EmpresaFiscal = {
  id: string;
  cnpj: string;
  estado: string;
  ambiente_nfe: Ambiente;
  razao_social: string;
};

// Valida que quem chama é admin e devolve a empresa ativa com os dados fiscais.
export async function contextoFiscal() {
  const { supabase, user, sessao } = await getSessao();
  if (!user || !sessao) return { erro: "Não autenticado.", status: 401 } as const;
  if (sessao.papel === "usuario_comum") return { erro: "Apenas administradores.", status: 403 } as const;
  if (!sessao.empresaId) return { erro: "Nenhuma empresa ativa.", status: 400 } as const;

  const { data: empresa, error } = await supabase
    .from("empresas")
    .select("id, cnpj, estado, ambiente_nfe, razao_social")
    .eq("id", sessao.empresaId)
    .single();
  if (error || !empresa) return { erro: "Empresa não encontrada.", status: 404 } as const;

  return { supabase, user, sessao, empresa: empresa as EmpresaFiscal } as const;
}
