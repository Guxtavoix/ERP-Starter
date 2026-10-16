import { NextResponse } from "next/server";
import { getSessao } from "@/lib/sessao-server";

export const runtime = "nodejs";

// Download do XML de um evento (procEventoNFe) ou de uma inutilização (ProcInutNFe).
// O RLS garante que só membros da empresa leem.
const FONTES = {
  evento: { tabela: "nfe_eventos", nome: (r: Registro) => `${r.tipo === "cce" ? "CCe" : "Cancelamento"}-${r.id}` },
  inutilizacao: { tabela: "nfe_inutilizacoes", nome: (r: Registro) => `Inutilizacao-${r.serie}-${r.numero_inicial}-${r.numero_final}` },
} as const;

type Registro = {
  id: number;
  tipo?: string;
  serie?: number;
  numero_inicial?: number;
  numero_final?: number;
  simulacao: boolean;
  xml: string;
  xml_protocolado: string | null;
};

export async function GET(_request: Request, { params }: { params: Promise<{ tipo: string; id: string }> }) {
  const { tipo, id } = await params;
  const fonte = FONTES[tipo as keyof typeof FONTES];
  if (!fonte) return NextResponse.json({ error: "Documento inválido." }, { status: 404 });

  const { supabase, sessao } = await getSessao();
  if (!sessao) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { data } = await supabase.from(fonte.tabela).select("*").eq("id", Number(id)).maybeSingle();
  if (!data) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  const registro = data as Registro;

  const nome = `${fonte.nome(registro)}${registro.simulacao ? "-SIMULACAO" : ""}.xml`;
  return new NextResponse(registro.xml_protocolado ?? registro.xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
    },
  });
}
