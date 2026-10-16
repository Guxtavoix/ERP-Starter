"use client";

import { createContext, useContext } from "react";
import type { Papel } from "@/lib/papeis";
import type { MinhaAssinatura } from "@/lib/assinatura";

export type Sessao = {
  papel: Papel;
  usuarioId: string;
  usuarioNome: string;
  usuarioEmail: string;
  // Empresa em que o usuário está trabalhando (admin master pode trocar; null = nenhuma cadastrada)
  empresaId: string | null;
  empresaNome: string | null;
  // Lista para o seletor de empresa (preenchida só para admin master)
  empresas: { id: string; nome: string }[];
  // Assinatura da própria empresa (null para o admin master ou empresa sem assinatura)
  assinatura: MinhaAssinatura | null;
  // Recursos do plano da empresa ativa (null = sem restrição)
  recursos: string[] | null;
};

const SessaoContext = createContext<Sessao | null>(null);

export function SessaoProvider({ value, children }: { value: Sessao; children: React.ReactNode }) {
  return <SessaoContext.Provider value={value}>{children}</SessaoContext.Provider>;
}

// Dados do usuário logado e da empresa ativa (carregados no layout do app).
export function useSessao() {
  const sessao = useContext(SessaoContext);
  if (!sessao) throw new Error("useSessao precisa estar dentro de SessaoProvider");
  return sessao;
}

// Para páginas que operam dados de uma empresa (o layout garante que existe uma ativa).
export function useEmpresaAtiva() {
  const { empresaId, empresaNome } = useSessao();
  if (!empresaId) throw new Error("Nenhuma empresa ativa");
  return { empresaId, empresaNome: empresaNome ?? "" };
}
