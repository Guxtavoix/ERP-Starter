import { notFound } from "next/navigation";
import { getSessao } from "@/lib/sessao-server";
import { podeGerenciarEmpresas } from "@/lib/papeis";
import { hojeBrasil } from "@/lib/format";
import type { Assinatura, Pagamento, Plano } from "@/lib/assinatura";
import { AssinaturasPainel, type EmpresaResumo } from "./assinaturas-painel";

export const metadata = { title: "Assinaturas" };

// Admin master: planos, assinaturas das empresas e pagamentos (cobrança manual).
export default async function AssinaturasPage() {
  const { supabase, sessao } = await getSessao();
  if (!sessao || !podeGerenciarEmpresas(sessao.papel)) notFound();

  const [empresas, planos, assinaturas, pagamentos] = await Promise.all([
    supabase.from("empresas").select("id, razao_social, nome_fantasia, cnpj, ativo").order("razao_social"),
    supabase.from("planos").select("*").order("id"),
    supabase.from("assinaturas").select("*"),
    supabase.from("pagamentos_assinatura").select("*").order("pago_em", { ascending: false }).order("id", { ascending: false }),
  ]);

  return (
    <AssinaturasPainel
      hoje={hojeBrasil()}
      empresas={(empresas.data ?? []) as EmpresaResumo[]}
      planos={(planos.data ?? []) as Plano[]}
      assinaturas={(assinaturas.data ?? []) as Assinatura[]}
      pagamentos={(pagamentos.data ?? []) as Pagamento[]}
    />
  );
}
