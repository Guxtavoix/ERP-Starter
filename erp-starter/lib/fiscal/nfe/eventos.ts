import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { carregarCertificadoEmpresa } from "@/lib/fiscal/certificado-empresa";
import { certificadoDeTeste } from "@/lib/fiscal/certificado-teste";
import type { CertificadoA1 } from "@/lib/fiscal/certificado";
import {
  enviarEvento,
  enviarInutilizacao,
  simularEvento,
  simularInutilizacao,
  type RetornoSefaz,
} from "@/lib/fiscal/sefaz/eventos";
import type { Ambiente } from "@/lib/fiscal/sefaz/webservices";
import { assinarElemento } from "./assinatura";
import {
  CODIGO_EVENTO,
  LIMITES,
  SCHEMA_EVENTO,
  loteEvento,
  montarEvento,
  montarInutilizacao,
  procEvento,
  procInutilizacao,
  type TipoEvento,
} from "./eventos-xml";
import { texto as normalizar } from "./formato";
import { validarXml } from "./validacao";

// Cancelamento, carta de correção e inutilização. Seguem o mesmo modelo da emissão:
// nota simulada → evento simulado; nota real → evento enviado à SEFAZ com o A1.

export class ErroEvento extends Error {}

const NOMES: Record<TipoEvento, string> = { cancelamento: "Cancelamento", cce: "Carta de Correcao" };

function conferirTexto(valor: string, limites: { min: number; max: number }, rotulo: string) {
  const t = normalizar(valor);
  if (t.length < limites.min) throw new ErroEvento(`${rotulo} precisa ter pelo menos ${limites.min} caracteres.`);
  if (t.length > limites.max) throw new ErroEvento(`${rotulo} pode ter no máximo ${limites.max} caracteres.`);
  return t;
}

async function certificadoPara(supabase: SupabaseClient, empresa: { id: string; cnpj: string; razao_social: string }, simulacao: boolean) {
  try {
    return await carregarCertificadoEmpresa(supabase, empresa.id);
  } catch {
    if (!simulacao) throw new ErroEvento("Cadastre o certificado digital A1 na tela Fiscal · NF-e.");
    return certificadoDeTeste(empresa.cnpj, empresa.razao_social);
  }
}

async function enviarOuSimular(
  real: boolean,
  envio: () => Promise<RetornoSefaz>,
  simulacao: () => RetornoSefaz
): Promise<{ resultado: RetornoSefaz | null; erro: string | null }> {
  if (!real) return { resultado: simulacao(), erro: null };
  try {
    return { resultado: await envio(), erro: null };
  } catch (e) {
    return { resultado: null, erro: e instanceof Error ? e.message : "Falha de comunicação com a SEFAZ." };
  }
}

// ---------- Cancelamento e CC-e ----------
export async function registrarEvento(
  supabase: SupabaseClient,
  o: { empresaId: string; notaId: number; tipo: TipoEvento; texto: string }
) {
  const [{ data: nota }, { data: empresa }] = await Promise.all([
    supabase
      .from("notas_fiscais")
      .select("id, pedido_id, empresa_id, ambiente, simulacao, status, chave, protocolo, numero")
      .eq("id", o.notaId)
      .eq("empresa_id", o.empresaId)
      .single(),
    supabase.from("empresas").select("id, cnpj, razao_social, estado").eq("id", o.empresaId).single(),
  ]);
  if (!nota || !empresa) throw new ErroEvento("Nota não encontrada.");
  if (nota.status !== "autorizada") {
    throw new ErroEvento(
      nota.status === "cancelada" ? "Esta NF-e já está cancelada." : "Só é possível registrar eventos em NF-e autorizada."
    );
  }

  const textoEvento = conferirTexto(o.texto, LIMITES[o.tipo], o.tipo === "cancelamento" ? "A justificativa" : "A correção");

  // CC-e: cada nova carta substitui a anterior e deve conter todas as correções (até 20 por nota)
  let sequencia = 1;
  if (o.tipo === "cce") {
    const { count } = await supabase
      .from("nfe_eventos")
      .select("id", { count: "exact", head: true })
      .eq("nota_id", nota.id)
      .eq("tipo", "cce")
      .eq("status", "registrado");
    sequencia = (count ?? 0) + 1;
    if (sequencia > 20) throw new ErroEvento("Limite de 20 cartas de correção por NF-e atingido.");
  }

  const real = !nota.simulacao;
  const certificado: CertificadoA1 = await certificadoPara(supabase, empresa, !real);
  const dataEvento = new Date();
  const evento = montarEvento({
    tipo: o.tipo,
    ambiente: nota.ambiente as Ambiente,
    uf: empresa.estado,
    cnpj: empresa.cnpj,
    chave: nota.chave,
    sequencia,
    texto: textoEvento,
    protocoloNota: nota.protocolo,
    dataEvento,
  });
  const assinado = assinarElemento(evento.xml, "infEvento", evento.id, certificado);
  const lote = loteEvento(assinado.xml);
  const validacao = await validarXml(lote, SCHEMA_EVENTO[o.tipo]);
  if (!validacao.valido) throw new Error(`Evento não passou no schema: ${validacao.erros.slice(0, 3).join(" | ")}`);

  const { data: registro, error } = await supabase
    .from("nfe_eventos")
    .insert({
      empresa_id: o.empresaId,
      nota_id: nota.id,
      tipo: o.tipo,
      sequencia,
      texto: textoEvento,
      simulacao: !real,
      status: "pendente",
      data_evento: dataEvento.toISOString(),
      xml: assinado.xml,
    })
    .select("id")
    .single();
  if (error || !registro) throw new Error(`Não foi possível registrar o evento: ${error?.message ?? ""}`);

  const inicio = Date.now();
  const { resultado, erro } = await enviarOuSimular(
    real,
    () => enviarEvento({ uf: empresa.estado, ambiente: nota.ambiente as Ambiente, certificado, lote }),
    () =>
      simularEvento({ ambiente: nota.ambiente, chave: nota.chave, tpEvento: CODIGO_EVENTO[o.tipo], sequencia, descricao: NOMES[o.tipo] })
  );

  const atualizacao = resultado
    ? {
        status: resultado.situacao,
        c_stat: resultado.cStat,
        x_motivo: resultado.xMotivo,
        protocolo: resultado.protocolo,
        data_registro: resultado.dataRegistro,
        xml_protocolado: resultado.situacao === "registrado" ? procEvento(assinado.xml, resultado.retorno) : null,
      }
    : { status: "pendente", x_motivo: `Sem resposta da SEFAZ (${erro}). Tente novamente.` };

  const { data: final } = await supabase
    .from("nfe_eventos")
    .update(atualizacao)
    .eq("id", registro.id)
    .select("id, tipo, sequencia, status, c_stat, x_motivo, protocolo, simulacao")
    .single();

  if (resultado?.situacao === "registrado" && o.tipo === "cancelamento") {
    await Promise.all([
      supabase.from("notas_fiscais").update({ status: "cancelada" }).eq("id", nota.id),
      supabase.from("pedidos").update({ status_nfe: "Cancelada" }).eq("id", nota.pedido_id),
    ]);
  }

  if (real) {
    await supabase.from("sefaz_consultas").insert({
      empresa_id: o.empresaId,
      servico: "NFeRecepcaoEvento4",
      ambiente: nota.ambiente,
      uf: empresa.estado,
      sucesso: resultado?.situacao === "registrado",
      c_stat: resultado?.cStat ?? null,
      x_motivo: `${NOMES[o.tipo]} NF-e ${nota.numero}: ${atualizacao.x_motivo}`,
      tempo_ms: Date.now() - inicio,
    });
  }
  return final;
}

// ---------- Inutilização ----------
export async function inutilizarNumeros(
  supabase: SupabaseClient,
  o: { empresaId: string; serie: number; numeroInicial: number; numeroFinal: number; justificativa: string; modo: "sefaz" | "simulacao" }
) {
  const { data: empresa } = await supabase
    .from("empresas")
    .select("id, cnpj, razao_social, estado, ambiente_nfe, proxima_nfe, proxima_nfe_homologacao")
    .eq("id", o.empresaId)
    .single();
  if (!empresa) throw new ErroEvento("Empresa não encontrada.");

  const { serie, numeroInicial: ini, numeroFinal: fim } = o;
  if (![serie, ini, fim].every(Number.isInteger) || serie < 0 || serie > 999 || ini < 1 || fim < ini || fim > 999_999_999) {
    throw new ErroEvento("Informe série (0 a 999) e uma faixa de números válida (inicial ≤ final).");
  }
  if (fim - ini > 9_999) throw new ErroEvento("Inutilize no máximo 10.000 números por vez.");
  const justificativa = conferirTexto(o.justificativa, LIMITES.inutilizacao, "A justificativa");

  const ambiente = (empresa.ambiente_nfe ?? 2) as Ambiente;
  const real = o.modo === "sefaz";
  if (real && ambiente === 1) throw new ErroEvento("A emissão em produção ainda não está liberada.");

  // Só números já "pulados": abaixo do próximo número e sem nota real emitida
  const proximo = Number(ambiente === 1 ? empresa.proxima_nfe : empresa.proxima_nfe_homologacao);
  if (fim >= proximo) {
    throw new ErroEvento(`Só é possível inutilizar números já pulados, menores que o próximo número (${proximo}).`);
  }
  const [{ data: usadas }, { data: jaInutilizadas }] = await Promise.all([
    supabase
      .from("notas_fiscais")
      .select("numero")
      .eq("empresa_id", empresa.id)
      .eq("ambiente", ambiente)
      .eq("serie", serie)
      .eq("simulacao", false)
      .in("status", ["autorizada", "denegada", "cancelada", "pendente"])
      .gte("numero", ini)
      .lte("numero", fim),
    supabase
      .from("nfe_inutilizacoes")
      .select("numero_inicial, numero_final")
      .eq("empresa_id", empresa.id)
      .eq("ambiente", ambiente)
      .eq("serie", serie)
      .eq("simulacao", false)
      .eq("status", "homologada")
      .lte("numero_inicial", fim)
      .gte("numero_final", ini),
  ]);
  if (usadas?.length) {
    throw new ErroEvento(`A faixa inclui nota já emitida (nº ${usadas.map((n) => n.numero).join(", ")}).`);
  }
  if (real && jaInutilizadas?.length) throw new ErroEvento("Parte dessa faixa já foi inutilizada.");

  const certificado = await certificadoPara(supabase, empresa, !real);
  const ano = new Date().getFullYear();
  const pedido = montarInutilizacao({
    ambiente,
    uf: empresa.estado,
    cnpj: empresa.cnpj,
    ano,
    serie,
    numeroInicial: ini,
    numeroFinal: fim,
    justificativa,
  });
  const assinado = assinarElemento(pedido.xml, "infInut", pedido.id, certificado);
  const validacao = await validarXml(assinado.xml, "inutNFe_v4.00.xsd");
  if (!validacao.valido) throw new Error(`Inutilização não passou no schema: ${validacao.erros.slice(0, 3).join(" | ")}`);

  const { data: registro, error } = await supabase
    .from("nfe_inutilizacoes")
    .insert({
      empresa_id: empresa.id,
      ambiente,
      simulacao: !real,
      serie,
      numero_inicial: ini,
      numero_final: fim,
      justificativa,
      status: "pendente",
      xml: assinado.xml,
    })
    .select("id")
    .single();
  if (error || !registro) throw new Error(`Não foi possível registrar a inutilização: ${error?.message ?? ""}`);

  const inicio = Date.now();
  const { resultado, erro } = await enviarOuSimular(
    real,
    () => enviarInutilizacao({ uf: empresa.estado, ambiente, certificado, xml: assinado.xml }),
    () =>
      simularInutilizacao({
        ambiente,
        ano: String(ano % 100).padStart(2, "0"),
        cnpj: empresa.cnpj,
        serie,
        numeroInicial: ini,
        numeroFinal: fim,
      })
  );

  const atualizacao = resultado
    ? {
        status: resultado.situacao === "registrado" ? "homologada" : "rejeitada",
        c_stat: resultado.cStat,
        x_motivo: resultado.xMotivo,
        protocolo: resultado.protocolo,
        xml_protocolado: resultado.situacao === "registrado" ? procInutilizacao(assinado.xml, resultado.retorno) : null,
      }
    : { status: "pendente", x_motivo: `Sem resposta da SEFAZ (${erro}). Tente novamente.` };

  const { data: final } = await supabase
    .from("nfe_inutilizacoes")
    .update(atualizacao)
    .eq("id", registro.id)
    .select("id, serie, numero_inicial, numero_final, status, c_stat, x_motivo, protocolo, simulacao")
    .single();

  if (real) {
    await supabase.from("sefaz_consultas").insert({
      empresa_id: empresa.id,
      servico: "NFeInutilizacao4",
      ambiente,
      uf: empresa.estado,
      sucesso: resultado?.situacao === "registrado",
      c_stat: resultado?.cStat ?? null,
      x_motivo: `Inutilização ${ini}-${fim}: ${atualizacao.x_motivo}`,
      tempo_ms: Date.now() - inicio,
    });
  }
  return final;
}
