import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarCep } from "@/lib/consultas";
import { carregarCertificadoEmpresa } from "@/lib/fiscal/certificado-empresa";
import { certificadoDeTeste } from "@/lib/fiscal/certificado-teste";
import { UFS_SUPORTADAS, type Ambiente } from "@/lib/fiscal/sefaz/webservices";
import { assinarNfe } from "./assinatura";
import { autorizarSimulado } from "./autorizacao-simulada";
import { somenteDigitos } from "./formato";
import { validarXmlNfe } from "./validacao";
import { CSOSN_SUPORTADOS, FORMAS_PAGAMENTO } from "./constantes";
import { montarXmlNfe, ratearDesconto, type DadosNfe, type Endereco } from "./xml-nfe";

// Emissão da NF-e de um pedido. Por enquanto só em SIMULAÇÃO: monta, assina, valida no XSD
// e gera um protocolo simulado. O envio real à SEFAZ entra quando houver certificado A1 para testar.

const CRT_POR_REGIME: Record<string, 1 | 4 | undefined> = { "Simples Nacional": 1, MEI: 4 };

export class PendenciasNfe extends Error {
  constructor(public pendencias: string[]) {
    super("Há dados faltando para emitir a NF-e.");
  }
}

type Linha = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v.trim() : v == null ? "" : String(v));

// Completa o código IBGE do município pelo CEP quando o cadastro não tem.
async function municipioPorCep(cep: string) {
  return buscarCep(cep).catch(() => null);
}

async function enderecoDe(
  linha: Linha,
  rotulo: string,
  pendencias: string[],
  salvarCodigo: (codigo: string) => PromiseLike<unknown>
): Promise<Endereco> {
  let codigoMunicipio = somenteDigitos(s(linha.codigo_municipio));
  if (codigoMunicipio.length !== 7 && somenteDigitos(s(linha.cep)).length === 8) {
    const viaCep = await municipioPorCep(s(linha.cep));
    if (viaCep?.codigo_municipio) {
      codigoMunicipio = viaCep.codigo_municipio;
      await salvarCodigo(codigoMunicipio);
    }
  }

  const faltando = [
    !s(linha.logradouro) && "logradouro",
    !s(linha.bairro) && "bairro",
    !s(linha.cidade) && "cidade",
    !s(linha.estado) && "estado",
    somenteDigitos(s(linha.cep)).length !== 8 && "CEP",
    codigoMunicipio.length !== 7 && "código do município (informe o CEP novamente)",
  ].filter(Boolean);
  if (faltando.length) pendencias.push(`${rotulo}: falta ${faltando.join(", ")}.`);

  return {
    logradouro: s(linha.logradouro),
    numero: s(linha.numero) || "S/N",
    complemento: s(linha.complemento) || null,
    bairro: s(linha.bairro),
    codigoMunicipio,
    municipio: s(linha.cidade),
    uf: s(linha.estado),
    cep: s(linha.cep),
    telefone: s(linha.telefone) || null,
  };
}

function indicadorIe(cliente: Linha): 1 | 2 | 9 {
  const ie = s(cliente.inscricao_estadual).toUpperCase();
  if (cliente.tipo_pessoa === "PJ" && ie && ie !== "ISENTO" && somenteDigitos(ie)) return 1;
  if (cliente.tipo_pessoa === "PJ" && ie === "ISENTO") return 2;
  return 9;
}

export async function emitirNfePedido(
  supabase: SupabaseClient,
  opcoes: {
    empresaId: string;
    pedidoId: number;
    formaPagamento: string;
    descricaoPagamento?: string | null;
    somenteVerificar?: boolean;
  }
) {
  const pendencias: string[] = [];

  const [{ data: empresa }, { data: pedido }] = await Promise.all([
    supabase.from("empresas").select("*").eq("id", opcoes.empresaId).single(),
    supabase
      .from("pedidos")
      .select("*, clientes(*), itens_pedido(quantidade, preco_unitario, preco_total, itens(*))")
      .eq("id", opcoes.pedidoId)
      .eq("empresa_id", opcoes.empresaId)
      .single(),
  ]);
  if (!empresa) throw new Error("Empresa não encontrada.");
  if (!pedido) throw new Error("Pedido não encontrado.");

  // ---------- Pedido ----------
  if (pedido.status === "Cancelado") pendencias.push("Pedido cancelado não pode ser faturado.");
  const { data: notaReal } = await supabase
    .from("notas_fiscais")
    .select("id")
    .eq("pedido_id", pedido.id)
    .eq("simulacao", false)
    .eq("status", "autorizada")
    .maybeSingle();
  if (notaReal) pendencias.push("Este pedido já tem NF-e autorizada.");
  if (!FORMAS_PAGAMENTO[opcoes.formaPagamento]) pendencias.push("Selecione a forma de pagamento.");

  // ---------- Emitente ----------
  const crt = CRT_POR_REGIME[s(empresa.regime_tributario)];
  if (!crt) {
    pendencias.push(
      `Empresa: regime "${s(empresa.regime_tributario)}" ainda não suportado. Por enquanto: Simples Nacional e MEI.`
    );
  }
  if (!UFS_SUPORTADAS.includes(s(empresa.estado))) pendencias.push("Empresa: por enquanto, apenas emitentes do PR.");
  if (somenteDigitos(s(empresa.inscricao_estadual)).length < 2) {
    pendencias.push("Empresa: informe a inscrição estadual (obrigatória para emitir NF-e de mercadorias).");
  }
  const enderecoEmitente = await enderecoDe(empresa, "Empresa", pendencias, (codigo) =>
    supabase.from("empresas").update({ codigo_municipio: codigo }).eq("id", empresa.id)
  );

  // ---------- Destinatário ----------
  const cliente = pedido.clientes as Linha | null;
  if (!cliente) throw new Error("Cliente do pedido não encontrado.");
  const documento = somenteDigitos(s(cliente.documento));
  if (documento.length !== 11 && documento.length !== 14) pendencias.push("Cliente: CPF/CNPJ inválido.");
  if (!s(cliente.nome_razao_social)) pendencias.push("Cliente: informe o nome/razão social.");
  const enderecoDestinatario = await enderecoDe(cliente, "Cliente", pendencias, (codigo) =>
    supabase.from("clientes").update({ codigo_municipio: codigo }).eq("id", cliente.id as number)
  );
  const indIe = indicadorIe(cliente);

  // ---------- Itens ----------
  type LinhaItem = { quantidade: number; preco_unitario: number; preco_total: number; itens: Linha | null };
  const linhas = (pedido.itens_pedido ?? []) as LinhaItem[];
  if (linhas.length === 0) pendencias.push("Pedido sem produtos.");
  for (const l of linhas) {
    const nome = s(l.itens?.nome) || "Produto";
    if (somenteDigitos(s(l.itens?.ncm)).length !== 8) pendencias.push(`Produto "${nome}": informe o NCM (8 dígitos).`);
    if (!CSOSN_SUPORTADOS[s(l.itens?.csosn) || "102"]) pendencias.push(`Produto "${nome}": CSOSN não suportado.`);
  }

  if (pendencias.length) throw new PendenciasNfe(pendencias);

  // CFOP: 5102 dentro do estado; fora: 6102 (contribuinte) ou 6108 (não contribuinte)
  const interestadual = enderecoEmitente.uf !== enderecoDestinatario.uf;
  const cfop = !interestadual ? "5102" : indIe === 9 ? "6108" : "6102";
  const descontos = ratearDesconto(
    linhas.map((l) => Number(l.preco_total)),
    Number(pedido.valor_desconto) || 0
  );

  const ambiente = (empresa.ambiente_nfe ?? 2) as Ambiente;
  const numero = Number(empresa.proxima_nfe); // simulação não consome numeração
  const serie = Number(empresa.serie_nfe);

  const dados: DadosNfe = {
    ambiente,
    serie,
    numero,
    dataEmissao: new Date(),
    naturezaOperacao: s(pedido.natureza_operacao) || "Venda de mercadoria",
    emitente: {
      cnpj: somenteDigitos(s(empresa.cnpj)),
      razaoSocial: s(empresa.razao_social),
      nomeFantasia: s(empresa.nome_fantasia),
      inscricaoEstadual: s(empresa.inscricao_estadual),
      crt: crt!,
      endereco: enderecoEmitente,
    },
    destinatario: {
      documento,
      nome: s(cliente.nome_razao_social),
      indicadorIe: indIe,
      inscricaoEstadual: s(cliente.inscricao_estadual),
      email: s(cliente.email) || null,
      endereco: enderecoDestinatario,
    },
    itens: linhas.map((l, i) => ({
      codigo: String(l.itens?.id ?? i + 1),
      descricao: s(l.itens?.nome),
      ncm: s(l.itens?.ncm),
      cest: s(l.itens?.cest) || null,
      gtin: s(l.itens?.gtin) || null,
      cfop,
      unidade: s(l.itens?.unidade) || "UN",
      quantidade: Number(l.quantidade),
      valorUnitario: Number(l.preco_unitario),
      valorDesconto: descontos[i],
      origem: Number(l.itens?.origem ?? 0),
      csosn: s(l.itens?.csosn) || "102",
    })),
    pagamento: { forma: opcoes.formaPagamento, descricao: opcoes.descricaoPagamento },
    informacoesComplementares: [
      `Pedido ${pedido.numero_pedido}.`,
      crt === 1 || crt === 4
        ? "Documento emitido por ME ou EPP optante pelo Simples Nacional. Não gera direito a crédito fiscal de IPI."
        : "",
      s(pedido.observacoes),
    ]
      .filter(Boolean)
      .join(" "),
  };

  // Certificado: o A1 da empresa se houver; senão um certificado de teste (só na simulação)
  let certificado;
  let usandoA1 = true;
  try {
    certificado = await carregarCertificadoEmpresa(supabase, empresa.id);
  } catch {
    usandoA1 = false;
    certificado = certificadoDeTeste(dados.emitente.cnpj, dados.emitente.razaoSocial);
  }

  const montado = montarXmlNfe(dados);
  const assinado = assinarNfe(montado.xml, montado.idInfNFe, certificado);
  const validacao = await validarXmlNfe(assinado.xml);
  if (!validacao.valido) {
    throw new Error(`XML gerado não passou no schema da NF-e: ${validacao.erros.slice(0, 3).join(" | ")}`);
  }

  const resumo = {
    chave: montado.chave,
    numero,
    serie,
    totais: montado.totais,
    usandoA1,
    cfop,
  };
  if (opcoes.somenteVerificar) return { verificacao: resumo };

  const autorizacao = autorizarSimulado({
    xmlAssinado: assinado.xml,
    chave: montado.chave,
    digest: assinado.digest,
    ambiente,
  });

  const { data: nota, error } = await supabase
    .from("notas_fiscais")
    .insert({
      empresa_id: empresa.id,
      pedido_id: pedido.id,
      ambiente,
      simulacao: true,
      serie,
      numero,
      chave: montado.chave,
      status: "autorizada",
      c_stat: autorizacao.cStat,
      x_motivo: autorizacao.xMotivo,
      protocolo: autorizacao.protocolo,
      forma_pagamento: opcoes.formaPagamento,
      valor_total: montado.totais.nota,
      data_emissao: dados.dataEmissao.toISOString(),
      data_autorizacao: autorizacao.dataAutorizacao.toISOString(),
      xml: assinado.xml,
      xml_protocolado: autorizacao.xmlProtocolado,
    })
    .select("id, chave, numero, serie, protocolo, x_motivo, valor_total, simulacao")
    .single();
  if (error) throw new Error(`Não foi possível registrar a nota: ${error.message}`);

  await supabase.from("pedidos").update({ status_nfe: "Simulada" }).eq("id", pedido.id);

  return { nota: { ...nota, usandoA1 } };
}
