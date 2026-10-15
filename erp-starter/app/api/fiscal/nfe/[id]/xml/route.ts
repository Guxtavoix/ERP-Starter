import { NextResponse } from "next/server";
import { getSessao } from "@/lib/sessao-server";

export const runtime = "nodejs";

// Download do XML da nota (nfeProc quando autorizada). O RLS garante que só membros da empresa leem.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, sessao } = await getSessao();
  if (!sessao) return NextResponse.json({ error: "Não autenticado." }, { status: 401 });

  const { data: nota } = await supabase
    .from("notas_fiscais")
    .select("chave, simulacao, xml, xml_protocolado")
    .eq("id", Number(id))
    .maybeSingle();
  if (!nota) return NextResponse.json({ error: "Nota não encontrada." }, { status: 404 });

  const nome = `${nota.chave}${nota.simulacao ? "-SIMULACAO" : ""}-procNFe.xml`;
  return new NextResponse(nota.xml_protocolado ?? nota.xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${nome}"`,
    },
  });
}
