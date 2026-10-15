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

export async function buscarCnpj(cnpj: string): Promise<DadosCnpj | null> {
  const digitos = somenteDigitos(cnpj);
  if (digitos.length !== 14) return null;

  const resposta = await fetch(`https://open.cnpja.com/office/${digitos}`);
  if (!resposta.ok) return null;
  const d = await resposta.json();

  const endereco = d.address ?? {};
  const telefone = d.phones?.[0];
  const ie = (d.registrations ?? []).find(
    (r: { state?: string; enabled?: boolean }) => r.enabled && r.state === endereco.state
  );

  return {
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
    inscricao_estadual: ie?.number ?? "",
  };
}
