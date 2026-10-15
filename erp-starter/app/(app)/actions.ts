"use server";

import { cookies } from "next/headers";
import { getSessao, COOKIE_EMPRESA_ATIVA } from "@/lib/sessao-server";

// Admin master troca a empresa em que está trabalhando.
export async function selecionarEmpresa(empresaId: string) {
  const { sessao } = await getSessao();
  if (sessao?.papel !== "admin_erp" || !sessao.empresas.some((e) => e.id === empresaId)) return;

  (await cookies()).set(COOKIE_EMPRESA_ATIVA, empresaId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
}
