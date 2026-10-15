import { NextResponse } from "next/server";
import { contextoFiscal } from "@/lib/fiscal/contexto";
import { consultarNotaPendente } from "@/lib/fiscal/nfe/emissao";

export const runtime = "nodejs";

// Reconsulta na SEFAZ uma nota pendente (sem resposta ou em processamento) e grava o resultado.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoFiscal();
  if ("erro" in ctx) return NextResponse.json({ error: ctx.erro }, { status: ctx.status });

  try {
    const nota = await consultarNotaPendente(ctx.supabase, ctx.empresa.id, Number(id));
    return NextResponse.json({ nota });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro inesperado." }, { status: 500 });
  }
}
