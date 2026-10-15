// Leitura do XML da NF-e (NFe ou nfeProc) para montar o DANFE.
// O DANFE é só uma representação do XML: tudo o que aparece no PDF sai daqui.

function desescapar(v: string) {
  return v.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

// Conteúdo da primeira ocorrência de <tag> dentro de um trecho (ignora prefixos de namespace)
function ler(xml: string | null | undefined, tag: string) {
  if (!xml) return "";
  const m = xml.match(new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`));
  return m ? desescapar(m[1].trim()) : "";
}

function bloco(xml: string | null | undefined, tag: string) {
  if (!xml) return "";
  const m = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?</${tag}>`));
  return m ? m[0] : "";
}

const num = (v: string) => (v ? Number(v) : 0);

export type EnderecoDanfe = {
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  municipio: string;
  uf: string;
  cep: string;
  fone: string;
};

export type ItemDanfe = {
  codigo: string;
  descricao: string;
  ncm: string;
  cst: string; // origem + CSOSN/CST, ex.: "0102"
  cfop: string;
  unidade: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  valorDesconto: number;
  baseIcms: number;
  valorIcms: number;
  valorIpi: number;
  aliquotaIcms: number;
  aliquotaIpi: number;
  infAdProd: string;
};

export type DadosDanfe = {
  chave: string;
  numero: string;
  serie: string;
  tipoOperacao: string; // 0 entrada, 1 saída
  naturezaOperacao: string;
  dataEmissao: string;
  dataSaida: string;
  ambiente: number;
  emitente: { nome: string; fantasia: string; cnpj: string; ie: string; ieSt: string; endereco: EnderecoDanfe };
  destinatario: { nome: string; documento: string; ie: string; email: string; endereco: EnderecoDanfe };
  itens: ItemDanfe[];
  totais: {
    baseIcms: number;
    valorIcms: number;
    baseIcmsSt: number;
    valorIcmsSt: number;
    valorProdutos: number;
    frete: number;
    seguro: number;
    desconto: number;
    outras: number;
    ipi: number;
    valorNota: number;
    tributosAproximados: number;
  };
  modalidadeFrete: string;
  pagamentos: { forma: string; descricao: string; valor: number }[];
  infComplementar: string;
  infFisco: string;
  protocolo: { numero: string; data: string; motivo: string } | null;
};

function endereco(xml: string): EnderecoDanfe {
  return {
    logradouro: ler(xml, "xLgr"),
    numero: ler(xml, "nro"),
    complemento: ler(xml, "xCpl"),
    bairro: ler(xml, "xBairro"),
    municipio: ler(xml, "xMun"),
    uf: ler(xml, "UF"),
    cep: ler(xml, "CEP"),
    fone: ler(xml, "fone"),
  };
}

export function lerNfeParaDanfe(xml: string): DadosDanfe {
  const inf = bloco(xml, "infNFe");
  if (!inf) throw new Error("XML sem o grupo infNFe.");
  const ide = bloco(inf, "ide");
  const emit = bloco(inf, "emit");
  const dest = bloco(inf, "dest");
  const tot = bloco(inf, "ICMSTot");
  const prot = bloco(xml, "infProt");

  const itens: ItemDanfe[] = [...inf.matchAll(/<det nItem="\d+">([\s\S]*?)<\/det>/g)].map(([, det]) => {
    const prod = bloco(det, "prod");
    const icms = bloco(det, "ICMS");
    const ipi = bloco(det, "IPITrib");
    return {
      codigo: ler(prod, "cProd"),
      descricao: ler(prod, "xProd"),
      ncm: ler(prod, "NCM"),
      cst: ler(icms, "orig") + (ler(icms, "CSOSN") || ler(icms, "CST")),
      cfop: ler(prod, "CFOP"),
      unidade: ler(prod, "uCom"),
      quantidade: num(ler(prod, "qCom")),
      valorUnitario: num(ler(prod, "vUnCom")),
      valorTotal: num(ler(prod, "vProd")),
      valorDesconto: num(ler(prod, "vDesc")),
      baseIcms: num(ler(icms, "vBC")),
      valorIcms: num(ler(icms, "vICMS")),
      valorIpi: num(ler(ipi, "vIPI")),
      aliquotaIcms: num(ler(icms, "pICMS")),
      aliquotaIpi: num(ler(ipi, "pIPI")),
      infAdProd: ler(det, "infAdProd"),
    };
  });

  const pagamentos = [...bloco(inf, "pag").matchAll(/<detPag>([\s\S]*?)<\/detPag>/g)].map(([, p]) => ({
    forma: ler(p, "tPag"),
    descricao: ler(p, "xPag"),
    valor: num(ler(p, "vPag")),
  }));

  return {
    chave: (inf.match(/Id="NFe(\d{44})"/) ?? [])[1] ?? "",
    numero: ler(ide, "nNF"),
    serie: ler(ide, "serie"),
    tipoOperacao: ler(ide, "tpNF"),
    naturezaOperacao: ler(ide, "natOp"),
    dataEmissao: ler(ide, "dhEmi"),
    dataSaida: ler(ide, "dhSaiEnt"),
    ambiente: num(ler(ide, "tpAmb")),
    emitente: {
      nome: ler(emit, "xNome"),
      fantasia: ler(emit, "xFant"),
      cnpj: ler(emit, "CNPJ") || ler(emit, "CPF"),
      ie: ler(emit, "IE"),
      ieSt: ler(emit, "IEST"),
      endereco: endereco(bloco(emit, "enderEmit")),
    },
    destinatario: {
      nome: ler(dest, "xNome"),
      documento: ler(dest, "CNPJ") || ler(dest, "CPF") || ler(dest, "idEstrangeiro"),
      ie: ler(dest, "IE"),
      email: ler(dest, "email"),
      endereco: endereco(bloco(dest, "enderDest")),
    },
    itens,
    totais: {
      baseIcms: num(ler(tot, "vBC")),
      valorIcms: num(ler(tot, "vICMS")),
      baseIcmsSt: num(ler(tot, "vBCST")),
      valorIcmsSt: num(ler(tot, "vST")),
      valorProdutos: num(ler(tot, "vProd")),
      frete: num(ler(tot, "vFrete")),
      seguro: num(ler(tot, "vSeg")),
      desconto: num(ler(tot, "vDesc")),
      outras: num(ler(tot, "vOutro")),
      ipi: num(ler(tot, "vIPI")),
      valorNota: num(ler(tot, "vNF")),
      tributosAproximados: num(ler(tot, "vTotTrib")),
    },
    modalidadeFrete: ler(bloco(inf, "transp"), "modFrete"),
    pagamentos,
    infComplementar: ler(bloco(inf, "infAdic"), "infCpl"),
    infFisco: ler(bloco(inf, "infAdic"), "infAdFisco"),
    protocolo: prot
      ? { numero: ler(prot, "nProt"), data: ler(prot, "dhRecbto"), motivo: ler(prot, "xMotivo") }
      : null,
  };
}
