import { NextResponse } from "next/server";
import { contextoFiscal } from "@/lib/fiscal/contexto";
import { salvarCertificadoEmpresa } from "@/lib/fiscal/certificado-empresa";
import { ErroCertificado } from "@/lib/fiscal/certificado";

export const runtime = "nodejs";

const TAMANHO_MAXIMO = 100 * 1024; // um .pfx A1 tem poucos KB

// Recebe o certificado A1 (.pfx/.p12 + senha) da empresa ativa, valida e guarda cifrado.
export async function POST(request: Request) {
  const ctx = await contextoFiscal();
  if ("erro" in ctx) return NextResponse.json({ error: ctx.erro }, { status: ctx.status });

  const form = await request.formData().catch(() => null);
  const arquivo = form?.get("arquivo");
  const senha = form?.get("senha");

  if (!(arquivo instanceof File) || typeof senha !== "string" || !senha) {
    return NextResponse.json({ error: "Envie o arquivo do certificado e a senha." }, { status: 400 });
  }
  if (arquivo.size > TAMANHO_MAXIMO) {
    return NextResponse.json({ error: "Arquivo muito grande para um certificado A1." }, { status: 400 });
  }

  try {
    const pfx = Buffer.from(await arquivo.arrayBuffer());
    const certificado = await salvarCertificadoEmpresa(ctx.supabase, ctx.empresa, pfx, senha, ctx.user.id);
    return NextResponse.json({ certificado });
  } catch (e) {
    const status = e instanceof ErroCertificado ? 400 : 500;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erro inesperado." }, { status });
  }
}
