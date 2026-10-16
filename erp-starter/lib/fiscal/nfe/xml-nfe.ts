import { createHash } from "node:crypto";
import { CODIGO_UF, type Ambiente } from "@/lib/fiscal/sefaz/webservices";
import { gerarCodigoNumerico, montarChave } from "./chave";
import { arredondar, dataHoraBrasilia, dec, grupo, somenteDigitos, tag, texto } from "./formato";
import { MARCA } from "@/lib/marca";

// Montagem do XML da NF-e modelo 55, leiaute 4.00 (schemas PL_010).
// Escopo atual: emitente do Simples Nacional (CRT 1) e MEI (CRT 4), venda de mercadoria,
// ICMS por CSOSN e PIS/COFINS sem destaque.

export const NS_NFE = "http://www.portalfiscal.inf.br/nfe";

// hashCSRT = Base64(SHA-1(CSRT + chave de acesso)) — NT 2018.005
export function hashCsrt(csrt: string, chave: string) {
  return createHash("sha1").update(csrt + chave, "utf8").digest("base64");
}

export type Endereco = {
  logradouro: string;
  numero: string;
  complemento?: string | null;
  bairro: string;
  codigoMunicipio: string;
  municipio: string;
  uf: string;
  cep: string;
  telefone?: string | null;
};

export type ItemNfe = {
  codigo: string;
  descricao: string;
  ncm: string;
  cest?: string | null;
  gtin?: string | null;
  cfop: string;
  unidade: string;
  quantidade: number;
  valorUnitario: number;
  valorDesconto: number;
  origem: number;
  csosn: string;
};

export type DadosNfe = {
  ambiente: Ambiente;
  serie: number;
  numero: number;
  dataEmissao: Date;
  naturezaOperacao: string;
  emitente: {
    cnpj: string;
    razaoSocial: string;
    nomeFantasia?: string | null;
    inscricaoEstadual: string;
    crt: 1 | 4;
    endereco: Endereco;
  };
  destinatario: {
    documento: string; // CPF (11) ou CNPJ (14)
    nome: string;
    indicadorIe: 1 | 2 | 9; // 1 contribuinte, 2 isento, 9 não contribuinte
    inscricaoEstadual?: string | null;
    email?: string | null;
    endereco: Endereco;
  };
  itens: ItemNfe[];
  pagamento: { forma: string; descricao?: string | null };
  informacoesComplementares?: string | null;
  // Responsável técnico pelo sistema emissor (exigido por algumas UFs)
  responsavelTecnico?: {
    cnpj: string;
    contato: string;
    email: string;
    fone: string;
    // CSRT: código fornecido pela SEFAZ ao desenvolvedor credenciado (sigiloso) e seu identificador
    idCsrt?: string | null;
    csrt?: string | null;
  } | null;
};

// Textos obrigatórios em homologação (regras da SEFAZ)
const DEST_HOMOLOGACAO = "NF-E EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";
const PROD_HOMOLOGACAO = "NOTA FISCAL EMITIDA EM AMBIENTE DE HOMOLOGACAO - SEM VALOR FISCAL";

function endereco(nome: "enderEmit" | "enderDest", e: Endereco) {
  return grupo(
    nome,
    tag("xLgr", texto(e.logradouro, 60)) +
      tag("nro", texto(e.numero, 60) || "S/N") +
      tag("xCpl", texto(e.complemento, 60)) +
      tag("xBairro", texto(e.bairro, 60)) +
      tag("cMun", e.codigoMunicipio) +
      tag("xMun", texto(e.municipio, 60)) +
      tag("UF", e.uf) +
      tag("CEP", somenteDigitos(e.cep)) +
      tag("cPais", "1058") +
      tag("xPais", "BRASIL") +
      tag("fone", somenteDigitos(e.telefone).slice(0, 14) || null)
  );
}

export type ResultadoXml = {
  xml: string; // <NFe> sem assinatura
  chave: string;
  idInfNFe: string;
  totais: { produtos: number; desconto: number; nota: number };
};

export function montarXmlNfe(d: DadosNfe): ResultadoXml {
  const cUF = CODIGO_UF[d.emitente.endereco.uf];
  if (!cUF) throw new Error(`UF do emitente ${d.emitente.endereco.uf} não suportada.`);

  const homologacao = d.ambiente === 2;
  const dhEmi = dataHoraBrasilia(d.dataEmissao);
  const codigoNumerico = gerarCodigoNumerico(d.numero);
  const { chave, digito } = montarChave({
    cUF,
    dataEmissao: dhEmi,
    cnpj: d.emitente.cnpj,
    modelo: "55",
    serie: d.serie,
    numero: d.numero,
    tipoEmissao: 1,
    codigoNumerico,
  });

  const interestadual = d.emitente.endereco.uf !== d.destinatario.endereco.uf;
  const consumidorFinal = d.destinatario.indicadorIe === 9;

  // ---------- ide ----------
  const ide = grupo(
    "ide",
    tag("cUF", cUF) +
      tag("cNF", codigoNumerico) +
      tag("natOp", texto(d.naturezaOperacao, 60)) +
      tag("mod", "55") +
      tag("serie", d.serie) +
      tag("nNF", d.numero) +
      tag("dhEmi", dhEmi) +
      tag("tpNF", 1) + // saída
      tag("idDest", interestadual ? 2 : 1) +
      tag("cMunFG", d.emitente.endereco.codigoMunicipio) +
      tag("tpImp", 1) + // DANFE retrato
      tag("tpEmis", 1) + // emissão normal
      tag("cDV", digito) +
      tag("tpAmb", d.ambiente) +
      tag("finNFe", 1) + // normal
      tag("indFinal", consumidorFinal ? 1 : 0) +
      tag("indPres", 9) + // operação não presencial (pedido)
      tag("indIntermed", 0) + // sem intermediador (marketplace)
      tag("procEmi", 0) + // aplicativo do contribuinte
      tag("verProc", `${MARCA} 1.0`)
  );

  // ---------- emit ----------
  const e = d.emitente;
  const emit = grupo(
    "emit",
    tag("CNPJ", somenteDigitos(e.cnpj)) +
      tag("xNome", texto(e.razaoSocial, 60)) +
      tag("xFant", texto(e.nomeFantasia, 60)) +
      endereco("enderEmit", e.endereco) +
      tag("IE", somenteDigitos(e.inscricaoEstadual)) +
      tag("CRT", e.crt)
  );

  // ---------- dest ----------
  const dst = d.destinatario;
  const doc = somenteDigitos(dst.documento);
  const dest = grupo(
    "dest",
    (doc.length === 14 ? tag("CNPJ", doc) : tag("CPF", doc)) +
      tag("xNome", homologacao ? DEST_HOMOLOGACAO : texto(dst.nome, 60)) +
      endereco("enderDest", dst.endereco) +
      tag("indIEDest", dst.indicadorIe) +
      (dst.indicadorIe === 1 ? tag("IE", somenteDigitos(dst.inscricaoEstadual)) : "") +
      tag("email", texto(dst.email, 60))
  );

  // ---------- det (itens) ----------
  let totalProdutos = 0;
  let totalDesconto = 0;
  const det = d.itens
    .map((item, i) => {
      const vProd = arredondar(item.quantidade * item.valorUnitario);
      const vDesc = arredondar(item.valorDesconto);
      totalProdutos += vProd;
      totalDesconto += vDesc;
      const gtin = somenteDigitos(item.gtin) || "SEM GTIN";

      const prod = grupo(
        "prod",
        tag("cProd", texto(item.codigo, 60)) +
          tag("cEAN", gtin) +
          tag("xProd", homologacao && i === 0 ? PROD_HOMOLOGACAO : texto(item.descricao, 120)) +
          tag("NCM", somenteDigitos(item.ncm)) +
          tag("CEST", somenteDigitos(item.cest) || null) +
          tag("CFOP", item.cfop) +
          tag("uCom", texto(item.unidade, 6)) +
          tag("qCom", dec(item.quantidade, 4)) +
          tag("vUnCom", dec(item.valorUnitario, 4)) +
          tag("vProd", dec(vProd)) +
          tag("cEANTrib", gtin) +
          tag("uTrib", texto(item.unidade, 6)) +
          tag("qTrib", dec(item.quantidade, 4)) +
          tag("vUnTrib", dec(item.valorUnitario, 4)) +
          (vDesc > 0 ? tag("vDesc", dec(vDesc)) : "") +
          tag("indTot", 1)
      );

      // Simples Nacional: ICMS por CSOSN, sem destaque; PIS/COFINS "outras operações" zerados
      const icms = grupo(
        "ICMS",
        grupo(`ICMSSN${item.csosn === "103" || item.csosn === "300" || item.csosn === "400" ? "102" : item.csosn}`,
          tag("orig", item.origem) + tag("CSOSN", item.csosn))
      );
      const pis = grupo("PIS", grupo("PISOutr", tag("CST", "99") + tag("vBC", "0.00") + tag("pPIS", "0.0000") + tag("vPIS", "0.00")));
      const cofins = grupo(
        "COFINS",
        grupo("COFINSOutr", tag("CST", "99") + tag("vBC", "0.00") + tag("pCOFINS", "0.0000") + tag("vCOFINS", "0.00"))
      );

      return grupo("det", prod + grupo("imposto", icms + pis + cofins), ` nItem="${i + 1}"`);
    })
    .join("");

  totalProdutos = arredondar(totalProdutos);
  totalDesconto = arredondar(totalDesconto);
  const totalNota = arredondar(totalProdutos - totalDesconto);

  // ---------- total ----------
  const zero = "0.00";
  const total = grupo(
    "total",
    grupo(
      "ICMSTot",
      tag("vBC", zero) +
        tag("vICMS", zero) +
        tag("vICMSDeson", zero) +
        tag("vFCP", zero) +
        tag("vBCST", zero) +
        tag("vST", zero) +
        tag("vFCPST", zero) +
        tag("vFCPSTRet", zero) +
        tag("vProd", dec(totalProdutos)) +
        tag("vFrete", zero) +
        tag("vSeg", zero) +
        tag("vDesc", dec(totalDesconto)) +
        tag("vII", zero) +
        tag("vIPI", zero) +
        tag("vIPIDevol", zero) +
        tag("vPIS", zero) +
        tag("vCOFINS", zero) +
        tag("vOutro", zero) +
        tag("vNF", dec(totalNota))
    )
  );

  const transp = grupo("transp", tag("modFrete", 9)); // sem frete
  const pag = grupo(
    "pag",
    grupo(
      "detPag",
      tag("tPag", d.pagamento.forma) +
        (d.pagamento.forma === "99" ? tag("xPag", texto(d.pagamento.descricao || "Outros", 60)) : "") +
        tag("vPag", dec(totalNota))
    )
  );
  const infCpl = texto(d.informacoesComplementares, 5000);
  const infAdic = infCpl ? grupo("infAdic", tag("infCpl", infCpl)) : "";
  const rt = d.responsavelTecnico;
  const infRespTec = rt
    ? grupo(
        "infRespTec",
        tag("CNPJ", somenteDigitos(rt.cnpj)) +
          tag("xContato", texto(rt.contato, 60)) +
          tag("email", texto(rt.email, 60)) +
          tag("fone", somenteDigitos(rt.fone)) +
          (rt.idCsrt && rt.csrt ? tag("idCSRT", rt.idCsrt.padStart(2, "0")) + tag("hashCSRT", hashCsrt(rt.csrt, chave)) : "")
      )
    : "";

  const idInfNFe = `NFe${chave}`;
  const infNFe = grupo("infNFe", ide + emit + dest + det + total + transp + pag + infAdic + infRespTec, ` Id="${idInfNFe}" versao="4.00"`);

  return {
    xml: `<NFe xmlns="${NS_NFE}">${infNFe}</NFe>`,
    chave,
    idInfNFe,
    totais: { produtos: totalProdutos, desconto: totalDesconto, nota: totalNota },
  };
}

// Rateia o desconto do pedido entre os itens, proporcional ao valor de cada um.
export function ratearDesconto(valores: number[], desconto: number) {
  const total = valores.reduce((s, v) => s + v, 0);
  if (desconto <= 0 || total <= 0) return valores.map(() => 0);
  let distribuido = 0;
  return valores.map((v, i) => {
    if (i === valores.length - 1) return arredondar(desconto - distribuido);
    const parte = arredondar((v / total) * desconto);
    distribuido += parte;
    return parte;
  });
}
