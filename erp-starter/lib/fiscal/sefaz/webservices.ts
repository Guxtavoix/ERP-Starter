// Endereços dos webservices da NF-e 4.00 por UF autorizadora.
// Por enquanto só o Paraná (SEFAZ-PR, autorizador próprio). Outras UFs entram aqui depois.

export type Ambiente = 1 | 2; // 1 = produção, 2 = homologação (tpAmb)

export type ServicoNfe =
  | "NFeStatusServico4"
  | "NFeAutorizacao4"
  | "NFeRetAutorizacao4"
  | "NFeConsultaProtocolo4"
  | "NFeRecepcaoEvento4"
  | "NFeInutilizacao4"
  | "CadConsultaCadastro4";

// Operação SOAP de cada serviço (vai no "action" do Content-Type)
export const OPERACAO: Record<ServicoNfe, string> = {
  NFeStatusServico4: "nfeStatusServicoNF",
  NFeAutorizacao4: "nfeAutorizacaoLote",
  NFeRetAutorizacao4: "nfeRetAutorizacaoLote",
  NFeConsultaProtocolo4: "nfeConsultaNF",
  NFeRecepcaoEvento4: "nfeRecepcaoEvento",
  NFeInutilizacao4: "nfeInutilizacaoNF",
  CadConsultaCadastro4: "consultaCadastro",
};

export const CODIGO_UF: Record<string, string> = { PR: "41" };

const HOSTS: Record<string, Record<Ambiente, string>> = {
  PR: {
    1: "https://nfe.sefa.pr.gov.br/nfe",
    2: "https://homologacao.nfe.sefa.pr.gov.br/nfe",
  },
};

export const UFS_SUPORTADAS = Object.keys(HOSTS);

export function urlServico(uf: string, ambiente: Ambiente, servico: ServicoNfe) {
  const host = HOSTS[uf]?.[ambiente];
  if (!host) throw new Error(`UF ${uf} ainda não suportada para NF-e.`);
  return `${host}/${servico}`;
}

export const NOME_AMBIENTE: Record<Ambiente, string> = { 1: "Produção", 2: "Homologação" };
