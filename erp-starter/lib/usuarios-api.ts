import { FunctionsHttpError } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Papel } from "@/lib/papeis";

type Acao =
  | { acao: "criar"; nome: string; email: string; senha: string; role: Papel; empresa_id: string | null }
  | { acao: "atualizar"; id: string; nome?: string; role?: Papel; empresa_id?: string | null; ativo?: boolean }
  | { acao: "redefinir_senha"; id: string; senha: string };

// Chama a Edge Function "gerenciar-usuarios" e devolve a mensagem de erro já em português.
export async function gerenciarUsuario(corpo: Acao): Promise<string | null> {
  const { error } = await createClient().functions.invoke("gerenciar-usuarios", { body: corpo });
  if (!error) return null;

  if (error instanceof FunctionsHttpError) {
    const detalhe = await error.context.json().catch(() => null);
    return detalhe?.error ?? "Erro ao processar a solicitação.";
  }
  return error.message;
}

// Senha temporária legível (sem caracteres ambíguos).
export function gerarSenha(tamanho = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const valores = crypto.getRandomValues(new Uint32Array(tamanho));
  return Array.from(valores, (v) => chars[v % chars.length]).join("");
}
