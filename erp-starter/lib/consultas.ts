// Consultas a APIs públicas para preencher endereço (ViaCEP) e dados de empresa (CNPJá aberta).
import { mascaraCep, mascaraTelefone, somenteDigitos } from "@/lib/format";

export type Endereco = {
  logradouro: string;
  bairro: string;
  cidade: string;
  estado: string;
  codigo_municipio: string;
};

export async function buscarCep(cep: string): Promise<Endereco | null> {
  const digitos = somenteDigitos(cep);
  if (digitos.length !== 8) return null;

  const resposta = await fetch(`https://viacep.com.br/ws/${digitos}/json/`);
  if (!resposta.ok) return null;
  const dados = await resposta.json();
  if (dados.erro) return null;

  return {
    logradouro: dados.logradouro ?? "",
    bairro: dados.bairro ?? "",
    cidade: dados.localidade ?? "",
    estado: dados.uf ?? "",
    codigo_municipio: dados.ibge ?? "",
  };
}

export type DadosCnpj = Partial<Endereco> & {
  nome_razao_social: string;
  nome_fantasia_apelido: string;
  email: string;
  telefone: string;
  cep: string;
  numero: string;
  complemento: string;
  inscricao_estadual: string;
};

export type ResultadoCnpj = {
  dados: DadosCnpj;
  // IEs ativas no estado do endereço (pode haver mais de uma; a primeira vai para o formulário)
  inscricoes: string[];
  // false quando a consulta de IE não pôde ser feita (limite da API pública)
  ieConsultada: boolean;
};

// CNPJ.ws (pública): dados cadastrais + inscrições estaduais. Limite: 3 consultas por minuto.
async function viaCnpjWs(digitos: string): Promise<ResultadoCnpj | null | "limite"> {
  const resposta = await fetch(`https://publica.cnpj.ws/cnpj/${digitos}`);
  if (resposta.status === 429) return "limite";
  if (!resposta.ok) return null;
  const d = await resposta.json();
  const e = d.estabelecimento ?? {};
  const uf = e.estado?.sigla ?? "";

  const inscricoes: string[] = (e.inscricoes_estaduais ?? [])
    .filter((ie: { ativo: boolean; estado?: { sigla: string } }) => ie.ativo && ie.estado?.sigla === uf)
    .map((ie: { inscricao_estadual: string }) => ie.inscricao_estadual);

  return {
    dados: {
      nome_razao_social: d.razao_social ?? "",
      nome_fantasia_apelido: e.nome_fantasia ?? "",
      email: (e.email ?? "").toLowerCase(),
      telefone: e.ddd1 && e.telefone1 ? mascaraTelefone(`${e.ddd1}${e.telefone1}`) : "",
      cep: e.cep ? mascaraCep(e.cep) : "",
      logradouro: [e.tipo_logradouro, e.logradouro].filter(Boolean).join(" "),
      numero: e.numero ?? "",
      complemento: e.complemento ?? "",
      bairro: e.bairro ?? "",
      cidade: e.cidade?.nome ?? "",
      estado: uf,
      codigo_municipio: e.cidade?.ibge_id ? String(e.cidade.ibge_id) : "",
      inscricao_estadual: inscricoes[0] ?? "",
    },
    inscricoes,
    ieConsultada: true,
  };
}

// CNPJá aberta: reserva quando a CNPJ.ws atinge o limite (não traz inscrição estadual).
async function viaCnpja(digitos: string): Promise<ResultadoCnpj | null> {
  const resposta = await fetch(`https://open.cnpja.com/office/${digitos}`);
  if (!resposta.ok) return null;
  const d = await resposta.json();
  const endereco = d.address ?? {};
  const telefone = d.phones?.[0];

  return {
    dados: {
      nome_razao_social: d.company?.name ?? "",
      nome_fantasia_apelido: d.alias ?? "",
      email: d.emails?.[0]?.address ?? "",
      telefone: telefone ? mascaraTelefone(`${telefone.area}${telefone.number}`) : "",
      cep: endereco.zip ? mascaraCep(endereco.zip) : "",
      logradouro: endereco.street ?? "",
      numero: endereco.number ?? "",
      complemento: endereco.details ?? "",
      bairro: endereco.district ?? "",
      cidade: endereco.city ?? "",
      estado: endereco.state ?? "",
      codigo_municipio: endereco.municipality ? String(endereco.municipality) : "",
      inscricao_estadual: "",
    },
    inscricoes: [],
    ieConsultada: false,
  };
}

export async function buscarCnpj(cnpj: string): Promise<ResultadoCnpj | null> {
  const digitos = somenteDigitos(cnpj);
  if (digitos.length !== 14) return null;

  const resultado = await viaCnpjWs(digitos).catch(() => "limite" as const);
  if (resultado !== "limite") return resultado;
  return viaCnpja(digitos);
}

// Mensagem para o usuário sobre a inscrição estadual encontrada (ou não).
export function avisoInscricao(r: ResultadoCnpj): { tipo: "success" | "info" | "warning"; texto: string } {
  if (!r.ieConsultada) {
    return { tipo: "warning", texto: "Limite de consultas atingido: dados preenchidos sem a inscrição estadual. Tente de novo em 1 minuto." };
  }
  if (r.inscricoes.length === 0) {
    return { tipo: "info", texto: `Nenhuma inscrição estadual ativa encontrada em ${r.dados.estado || "seu estado"}.` };
  }
  if (r.inscricoes.length > 1) {
    return { tipo: "info", texto: `Mais de uma IE ativa encontrada (${r.inscricoes.join(", ")}). Confira a utilizada.` };
  }
  return { tipo: "success", texto: "Dados e inscrição estadual preenchidos a partir do CNPJ." };
}
