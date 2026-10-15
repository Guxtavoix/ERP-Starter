import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { buscarCep } from "@/lib/consultas";
import { carregarCertificadoEmpresa } from "@/lib/fiscal/certificado-empresa";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import {
  consultarPorChave,
  consultarRecibo,
  enviarNfe,
  montarNfeProc,
  type ResultadoEnvio,
} from "@/lib/fiscal/sefaz/autorizacao";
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
    // "sefaz" envia de verdade (exige A1); "simulacao" gera protocolo simulado
    modo: "simulacao" | "sefaz";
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

  let certificado: CertificadoA1 | null = null;
  try {
    certificado = await carregarCertificadoEmpresa(supabase, empresa.id);
  } catch {
    if (opcoes.modo === "sefaz") pendencias.push("Cadastre o certificado digital A1 na tela Fiscal · NF-e.");
  }
  const ambiente = (empresa.ambiente_nfe ?? 2) as Ambiente;
  if (opcoes.modo === "sefaz" && ambiente === 1) {
    pendencias.push("A emissão em produção ainda não está liberada. Use o ambiente de homologação.");
  }

  if (pendencias.length) throw new PendenciasNfe(pendencias);

  // CFOP: 5102 dentro do estado; fora: 6102 (contribuinte) ou 6108 (não contribuinte)
  const interestadual = enderecoEmitente.uf !== enderecoDestinatario.uf;
  const cfop = !interestadual ? "5102" : indIe === 9 ? "6108" : "6102";
  const descontos = ratearDesconto(
    linhas.map((l) => Number(l.preco_total)),
    Number(pedido.valor_desconto) || 0
  );

  const serie = Number(empresa.serie_nfe);
  const real = opcoes.modo === "sefaz";

  // Numeração: na SEFAZ, reaproveita o número de uma tentativa rejeitada deste pedido
  // (nota rejeitada não consome número), exceto rejeição 539 (número já usado com outra chave).
  const { data: rejeitada } = real
    ? await supabase
        .from("notas_fiscais")
        .select("id, numero, serie")
        .eq("pedido_id", pedido.id)
        .eq("ambiente", ambiente)
        .eq("simulacao", false)
        .eq("status", "rejeitada")
        .neq("c_stat", "539")
        .order("criado_em", { ascending: false })
        .limit(1)
        .maybeSingle()
    : { data: null };

  const contador = Number(ambiente === 1 ? empresa.proxima_nfe : empresa.proxima_nfe_homologacao);
  let numero: number;
  if (rejeitada && rejeitada.serie === serie) numero = rejeitada.numero;
  else if (real && !opcoes.somenteVerificar) {
    const { data, error } = await supabase.rpc("reservar_numero_nfe", { p_empresa_id: empresa.id, p_ambiente: ambiente });
    if (error || !data) throw new Error(`Não foi possível reservar o número da nota: ${error?.message ?? ""}`);
    numero = Number(data);
  } else numero = contador; // prévia / simulação: não consome numeração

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

  // Responsável técnico: só entra se os 4 campos obrigatórios estiverem configurados
  const rt = process.env;
  dados.responsavelTecnico =
    rt.RESP_TEC_CNPJ && rt.RESP_TEC_CONTATO && rt.RESP_TEC_EMAIL && rt.RESP_TEC_FONE
      ? {
          cnpj: rt.RESP_TEC_CNPJ,
          contato: rt.RESP_TEC_CONTATO,
          email: rt.RESP_TEC_EMAIL,
          fone: rt.RESP_TEC_FONE,
          idCsrt: rt.RESP_TEC_ID_CSRT || null,
          csrt: rt.RESP_TEC_CSRT || null,
        }
      : null;

  // Simulação sem A1: assina com certificado de teste
  const usandoA1 = !!certificado;
  const certificadoAssinatura = certificado ?? certificadoDeTeste(dados.emitente.cnpj, dados.emitente.razaoSocial);

  const montado = montarXmlNfe(dados);
  const assinado = assinarNfe(montado.xml, montado.idInfNFe, certificadoAssinatura);
  const validacao = await validarXmlNfe(assinado.xml);
  if (!validacao.valido) {
    throw new Error(`XML gerado não passou no schema da NF-e: ${validacao.erros.slice(0, 3).join(" | ")}`);
  }

  const resumo = { chave: montado.chave, numero, serie, totais: montado.totais, usandoA1, cfop, modo: opcoes.modo };
  if (opcoes.somenteVerificar) return { verificacao: resumo };

  const registroBase = {
    empresa_id: empresa.id,
    pedido_id: pedido.id,
    ambiente,
    serie,
    numero,
    chave: montado.chave,
    forma_pagamento: opcoes.formaPagamento,
    valor_total: montado.totais.nota,
    data_emissao: dados.dataEmissao.toISOString(),
    xml: assinado.xml,
  };

  // ---------- Simulação ----------
  if (!real) {
    const autorizacao = autorizarSimulado({ xmlAssinado: assinado.xml, chave: montado.chave, digest: assinado.digest, ambiente });
    const { data: nota, error } = await supabase
      .from("notas_fiscais")
      .insert({
        ...registroBase,
        simulacao: true,
        status: "autorizada",
        c_stat: autorizacao.cStat,
        x_motivo: autorizacao.xMotivo,
        protocolo: autorizacao.protocolo,
        data_autorizacao: autorizacao.dataAutorizacao.toISOString(),
        xml_protocolado: autorizacao.xmlProtocolado,
      })
      .select(CAMPOS_NOTA)
      .single();
    if (error) throw new Error(`Não foi possível registrar a nota: ${error.message}`);
    await supabase.from("pedidos").update({ status_nfe: "Simulada" }).eq("id", pedido.id);
    return { nota: { ...nota, usandoA1 } };
  }

  // ---------- Envio real à SEFAZ ----------
  // Grava como "pendente" ANTES de enviar: se a conexão cair, a nota fica registrada para consulta.
  const pendente = {
    ...registroBase,
    simulacao: false,
    status: "pendente",
    c_stat: null,
    x_motivo: "Enviando à SEFAZ",
    protocolo: null,
    recibo: null,
    xml_protocolado: null,
  };
  const gravacao = rejeitada
    ? await supabase.from("notas_fiscais").update(pendente).eq("id", rejeitada.id).select("id").single()
    : await supabase.from("notas_fiscais").insert(pendente).select("id").single();
  if (gravacao.error || !gravacao.data) {
    throw new Error(`Não foi possível registrar a nota: ${gravacao.error?.message ?? ""}`);
  }

  const nota = await processarEnvio(supabase, {
    notaId: gravacao.data.id as number,
    pedidoId: pedido.id,
    empresaId: empresa.id,
    uf: enderecoEmitente.uf,
    ambiente,
    certificado: certificado!,
    xmlAssinado: assinado.xml,
    chave: montado.chave,
  });
  return { nota: { ...nota, usandoA1 } };
}

const CAMPOS_NOTA = "id, chave, numero, serie, status, c_stat, protocolo, x_motivo, valor_total, simulacao";

const STATUS_PEDIDO_NFE: Record<string, string> = {
  autorizada: "Autorizada",
  rejeitada: "Rejeitada",
  denegada: "Denegada",
  pendente: "Pendente",
};

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Envia (ou reconsulta) e grava o resultado na nota, no pedido e no histórico.
async function processarEnvio(
  supabase: SupabaseClient,
  o: {
    notaId: number;
    pedidoId: number;
    empresaId: string;
    uf: string;
    ambiente: Ambiente;
    certificado: CertificadoA1;
    xmlAssinado: string;
    chave: string;
    recibo?: string | null;
    apenasConsultar?: boolean;
  }
) {
  const inicio = Date.now();
  let resultado: ResultadoEnvio;
  let erroRede: string | null = null;
  const conexao = { uf: o.uf, ambiente: o.ambiente, certificado: o.certificado };

  try {
    if (o.apenasConsultar) {
      resultado = o.recibo
        ? await consultarRecibo({ ...conexao, recibo: o.recibo })
        : await consultarPorChave({ ...conexao, chave: o.chave });
    } else {
      resultado = await enviarNfe({ ...conexao, xmlNfeAssinado: o.xmlAssinado });
    }

    // Assíncrono: consulta o recibo algumas vezes antes de devolver "pendente"
    for (let tentativa = 0; resultado.tipo === "pendente" && tentativa < 3; tentativa++) {
      await esperar(2000);
      resultado = await consultarRecibo({ ...conexao, recibo: resultado.recibo });
    }

    // 204 = duplicidade: a nota já foi autorizada antes (ex.: resposta perdida). Busca o protocolo.
    if (resultado.tipo !== "pendente" && resultado.cStat === "204") {
      resultado = await consultarPorChave({ ...conexao, chave: o.chave });
    }
  } catch (e) {
    erroRede = e instanceof Error ? e.message : "Falha de comunicação com a SEFAZ.";
    resultado = { tipo: "pendente", recibo: o.recibo ?? "", cStat: "", xMotivo: erroRede, xmlRetorno: "" };
  }

  const atualizacao: Record<string, unknown> = { xml_retorno: resultado.xmlRetorno || null };
  let status: string;
  if (resultado.tipo === "protocolo") {
    status = resultado.situacao;
    Object.assign(atualizacao, {
      status,
      c_stat: resultado.cStat,
      x_motivo: resultado.xMotivo,
      protocolo: resultado.protocolo,
      data_autorizacao: resultado.dataRecebimento,
      xml_protocolado: resultado.situacao === "rejeitada" ? null : montarNfeProc(o.xmlAssinado, resultado.protNFe),
    });
  } else if (resultado.tipo === "lote-rejeitado") {
    status = "rejeitada";
    Object.assign(atualizacao, { status, c_stat: resultado.cStat, x_motivo: resultado.xMotivo });
  } else {
    status = "pendente";
    Object.assign(atualizacao, {
      status,
      recibo: resultado.recibo || null,
      x_motivo: erroRede
        ? `Sem resposta da SEFAZ (${erroRede}). Consulte a situação em instantes.`
        : "Em processamento na SEFAZ. Consulte a situação em instantes.",
    });
  }

  const { data: nota, error } = await supabase
    .from("notas_fiscais")
    .update(atualizacao)
    .eq("id", o.notaId)
    .select(CAMPOS_NOTA)
    .single();
  if (error || !nota) throw new Error(`Resposta da SEFAZ recebida, mas não foi possível gravar: ${error?.message ?? ""}`);

  await Promise.all([
    supabase.from("pedidos").update({ status_nfe: STATUS_PEDIDO_NFE[status] ?? status }).eq("id", o.pedidoId),
    supabase.from("sefaz_consultas").insert({
      empresa_id: o.empresaId,
      servico: o.apenasConsultar ? "NFeConsultaProtocolo4" : "NFeAutorizacao4",
      ambiente: o.ambiente,
      uf: o.uf,
      sucesso: status === "autorizada",
      c_stat: (atualizacao.c_stat as string | undefined) ?? null,
      x_motivo: `NF-e ${nota.numero}: ${atualizacao.x_motivo ?? ""}`,
      tempo_ms: Date.now() - inicio,
    }),
  ]);

  return nota;
}

// Reconsulta uma nota pendente (sem resposta ou em processamento) e grava o resultado.
export async function consultarNotaPendente(supabase: SupabaseClient, empresaId: string, notaId: number) {
  const { data: nota } = await supabase
    .from("notas_fiscais")
    .select("id, pedido_id, ambiente, chave, recibo, xml, simulacao")
    .eq("id", notaId)
    .eq("empresa_id", empresaId)
    .single();
  if (!nota) throw new Error("Nota não encontrada.");
  if (nota.simulacao) throw new Error("Nota de simulação não é consultada na SEFAZ.");

  const { data: empresa } = await supabase.from("empresas").select("estado").eq("id", empresaId).single();
  const certificado = await carregarCertificadoEmpresa(supabase, empresaId);
  return processarEnvio(supabase, {
    notaId: nota.id,
    pedidoId: nota.pedido_id,
    empresaId,
    uf: s(empresa?.estado),
    ambiente: nota.ambiente as Ambiente,
    certificado,
    xmlAssinado: nota.xml,
    chave: nota.chave,
    recibo: nota.recibo,
    apenasConsultar: true,
  });
}
