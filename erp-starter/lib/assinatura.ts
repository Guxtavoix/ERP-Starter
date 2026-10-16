// Planos e assinaturas das empresas (cobrança manual pelo admin master).
// As regras de bloqueio ficam no banco (migration 08): fase_assinatura, RLS e trigger de escrita.

export type FaseAssinatura = "ativa" | "tolerancia" | "somente_leitura" | "bloqueada";
export type Periodicidade = "mensal" | "trimestral" | "anual";

// Recursos que o plano libera além do ERP (coluna planos.recursos)
export type Recurso = "nfe_sefaz" | "nfse_nacional" | "nfa_portal" | "nfse_portal";

export const RECURSOS: Record<Recurso, { titulo: string; descricao: string; disponivel: boolean }> = {
  nfe_sefaz: {
    titulo: "NF-e emitida pelo sistema",
    descricao: "Nota de venda autorizada direto na SEFAZ, com DANFE, XML, cancelamento e carta de correção (certificado A1)",
    disponivel: true,
  },
  nfse_nacional: {
    titulo: "NFS-e emitida pelo sistema",
    descricao: "Nota de serviço pela API do Emissor Nacional (certificado A1)",
    disponivel: false,
  },
  nfa_portal: {
    titulo: "NFA-e no portal da Receita/PR",
    descricao: "Nota avulsa preenchida automaticamente no portal com o seu login, sem certificado digital",
    disponivel: false,
  },
  nfse_portal: {
    titulo: "NFS-e no Emissor Nacional",
    descricao: "Nota de serviço preenchida automaticamente no nfse.gov.br com o seu login",
    disponivel: false,
  },
};

// recursos null = empresa sem plano definido (sem restrição)
export const temRecurso = (recursos: string[] | null | undefined, recurso: Recurso) =>
  recursos == null || recursos.includes(recurso);

// Situação da própria empresa, vinda da função minha_assinatura()
export type MinhaAssinatura = {
  fase: FaseAssinatura;
  vence_em: string;
  dias_para_vencer: number;
  somente_leitura_em: string;
  bloqueio_em: string;
  teste: boolean;
  suspensa: boolean;
  periodicidade: Periodicidade;
  valor: number;
  plano: string | null;
  recursos: Recurso[] | null;
};

// Acessos incluídos no plano + extras contratados, e quantos estão em uso (função meus_limites)
export type LimitesEmpresa = {
  admins_limite: number;
  usuarios_limite: number;
  admins_usados: number;
  usuarios_usados: number;
  admins_extras: number;
  usuarios_extras: number;
  preco_extra: number;
};

export type Plano = {
  id: number;
  nome: string;
  descricao: string | null;
  preco_mensal: number;
  preco_trimestral: number;
  preco_anual: number;
  ativo: boolean;
  recursos: Recurso[];
  destaque: boolean;
  ordem: number;
  limite_admins: number;
  limite_usuarios: number;
  preco_usuario_extra: number;
};

export type Assinatura = {
  empresa_id: string;
  plano_id: number | null;
  periodicidade: Periodicidade;
  valor: number;
  vence_em: string;
  teste: boolean;
  dias_tolerancia: number;
  dias_somente_leitura: number;
  suspensa: boolean;
  observacoes: string | null;
  admins_extras: number;
  usuarios_extras: number;
};

export type Pagamento = {
  id: number;
  empresa_id: string;
  periodicidade: Periodicidade;
  valor: number;
  forma: string;
  pago_em: string;
  referencia_inicio: string;
  referencia_fim: string;
  observacoes: string | null;
};

export const PERIODICIDADES: Record<Periodicidade, string> = {
  mensal: "Mensal",
  trimestral: "Trimestral",
  anual: "Anual",
};

export const MESES_PERIODO: Record<Periodicidade, number> = { mensal: 1, trimestral: 3, anual: 12 };

export const FORMAS_PAGAMENTO_ASSINATURA: Record<string, string> = {
  pix: "Pix",
  boleto: "Boleto",
  cartao: "Cartão",
  transferencia: "Transferência",
  dinheiro: "Dinheiro",
  outro: "Outro",
};

export const FASES: Record<FaseAssinatura, string> = {
  ativa: "Em dia",
  tolerancia: "Vencida (tolerância)",
  somente_leitura: "Somente leitura",
  bloqueada: "Bloqueada",
};

// Preço do plano para a periodicidade escolhida
export function precoPlano(plano: Plano | undefined, periodicidade: Periodicidade) {
  if (!plano) return 0;
  return Number(
    periodicidade === "anual" ? plano.preco_anual : periodicidade === "trimestral" ? plano.preco_trimestral : plano.preco_mensal
  );
}

// Valor sugerido do período: plano + acessos extras (preço extra é mensal)
export function valorAssinatura(plano: Plano | undefined, periodicidade: Periodicidade, extras: number) {
  const base = precoPlano(plano, periodicidade);
  if (!plano) return base;
  return Math.round((base + extras * Number(plano.preco_usuario_extra) * MESES_PERIODO[periodicidade]) * 100) / 100;
}

// Mesma regra de fase_assinatura() no banco, para a tela do admin master.
export function faseDe(a: Assinatura, hoje: string): FaseAssinatura {
  if (a.suspensa) return "bloqueada";
  const dias = (Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${a.vence_em}T00:00:00Z`)) / 86_400_000;
  if (dias <= 0) return "ativa";
  if (dias <= a.dias_tolerancia) return "tolerancia";
  if (dias <= a.dias_tolerancia + a.dias_somente_leitura) return "somente_leitura";
  return "bloqueada";
}
