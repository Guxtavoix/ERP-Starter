// Tipos das tabelas do Supabase usadas pelo app.

export type Cliente = {
  id: number;
  empresa_id: string;
  nome_razao_social: string;
  nome_fantasia_apelido: string;
  tipo_pessoa: string;
  documento: string | null;
  email: string | null;
  telefone: string | null;
  cep: string | null;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  codigo_municipio: string | null;
  estado: string | null;
  ativo: boolean | null;
  inscricao_estadual: string | null;
  data_criacao: string;
};

export type Produto = {
  id: number;
  empresa_id: string;
  nome: string | null;
  descricao: string | null;
  preco: number | null;
  unidade: string | null;
  ncm: string | null;
  cest: string | null;
  gtin: string | null;
  origem: number | null;
  csosn: string | null;
  ativo: boolean | null;
  data_criacao: string;
};

export type Pedido = {
  id: number;
  numero_pedido: number;
  empresa_id: string;
  cliente_id: number;
  status: string;
  valor_total: number;
  valor_desconto: number;
  valor_final: number;
  observacoes: string | null;
  status_nfe: string | null;
  data_criacao: string;
  data_entrega: string | null;
  data_finalizacao: string | null;
  clientes?: { nome_razao_social: string } | null;
};

export type ItemPedido = {
  id: number;
  pedido_id: number;
  item_id: number;
  quantidade: number;
  preco_unitario: number;
  preco_total: number;
  itens?: { nome: string | null; unidade: string | null } | null;
};

export type Empresa = {
  id: string;
  razao_social: string;
  nome_fantasia: string;
  cnpj: string;
  inscricao_estadual: string;
  regime_tributario: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string | null;
  bairro: string;
  cidade: string;
  estado: string;
  codigo_municipio: string | null;
  ativo: boolean;
  data_criacao: string;
};

export type Usuario = {
  id: string;
  nome: string;
  email: string;
  role: import("@/lib/papeis").Papel;
  empresa_id: string | null;
  ativo: boolean;
  created_at: string;
  empresas?: { nome_fantasia: string; razao_social: string } | null;
};

export const REGIMES_TRIBUTARIOS: Record<string, string> = {
  "Simples Nacional": "Simples Nacional",
  MEI: "MEI",
  "Lucro Presumido": "Lucro Presumido",
  "Lucro Real": "Lucro Real",
};

export const STATUS_PEDIDO = ["Emitido", "Em andamento", "Finalizado", "Cancelado"] as const;

// Status em que o pedido ainda está "aberto" (aparece no kanban e pode ser finalizado)
export const STATUS_ABERTOS = ["Emitido", "Em andamento"];

export const UNIDADES: Record<string, string> = {
  UN: "Unidade",
  KG: "Quilo",
  LT: "Litro",
  CX: "Caixa",
};

export const ESTADOS: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão",
  MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará",
  PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};
