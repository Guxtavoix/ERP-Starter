import { NextResponse } from "next/server";
import { getSessao } from "@/lib/sessao-server";
import { lerNfeParaDanfe } from "@/lib/fiscal/danfe/ler-nfe";
import { gerarDanfe } from "@/lib/fiscal/danfe/gerar-danfe";

export const runtime = "nodejs";

// DANFE em PDF gerado a partir do XML guardado da nota. O RLS garante que só membros da empresa leem.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, sessao } = await getSessao();
  if (!sessao) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { data: nota } = await supabase
    .from("notas_fiscais")
    .select("chave, simulacao, status, xml, xml_protocolado")
    .eq("id", Number(id))
    .maybeSingle();
  if (!nota) return NextResponse.json({ error: "Nota não encontrada." }, { status: 404 });

  try {
    const pdf = await gerarDanfe(lerNfeParaDanfe(nota.xml_protocolado ?? nota.xml), {
      simulacao: nota.simulacao,
      cancelada: nota.status === "cancelada",
    });
    const nome = `DANFE-${nota.chave}${nota.simulacao ? "-SIMULACAO" : ""}.pdf`;
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${nome}"`,
      },
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Falha ao gerar o DANFE." }, { status: 500 });
  }
}
