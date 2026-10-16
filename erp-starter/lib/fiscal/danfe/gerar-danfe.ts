import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { FORMAS_PAGAMENTO } from "@/lib/fiscal/nfe/constantes";
import { code128C } from "./code128";
import type { DadosDanfe, EnderecoDanfe, ItemDanfe } from "./ler-nfe";
import { MARCA } from "@/lib/marca";

// DANFE (Documento Auxiliar da NF-e) em A4 retrato, conforme o Manual de Orientação do Contribuinte.
// Coordenadas trabalhadas "de cima para baixo" (top) e convertidas para o PDF (origem embaixo).

const A4 = { largura: 595.28, altura: 841.89 };
const M = 18; // margem
const CW = A4.largura - 2 * M; // largura útil
const PRETO = rgb(0, 0, 0);
const CINZA = rgb(0.45, 0.45, 0.45);
const LINHA = rgb(0.75, 0.75, 0.75);

const MODALIDADE_FRETE: Record<string, string> = {
  "0": "0 - Por conta do Remetente (CIF)",
  "1": "1 - Por conta do Destinatário (FOB)",
  "2": "2 - Por conta de Terceiros",
  "3": "3 - Próprio por conta do Remetente",
  "4": "4 - Próprio por conta do Destinatário",
  "9": "9 - Sem Ocorrência de Transporte",
};

// ---------- formatação ----------
const moeda = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const decimal = (v: number, casas: number) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const numeroNota = (n: string) => n.padStart(9, "0").replace(/(\d{3})(\d{3})(\d{3})/, "$1.$2.$3");
const chaveFormatada = (c: string) => c.replace(/(\d{4})(?=\d)/g, "$1 ");
const data = (iso: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const hora = (iso: string) => (iso ? iso.slice(11, 19) : "");
function documento(d: string) {
  if (d.length === 14) return d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  if (d.length === 11) return d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  return d;
}
const cep = (c: string) => (c.length === 8 ? `${c.slice(0, 5)}-${c.slice(5)}` : c);
function fone(f: string) {
  if (f.length === 11) return f.replace(/(\d{2})(\d{5})(\d{4})/, "($1) $2-$3");
  if (f.length === 10) return f.replace(/(\d{2})(\d{4})(\d{4})/, "($1) $2-$3");
  return f;
}
const enderecoLinha = (e: EnderecoDanfe) =>
  [e.logradouro, e.numero, e.complemento].filter(Boolean).join(", ");

// A fonte padrão (WinAnsi) só tem Latin-1; o XML da NF-e já vem nesse conjunto, mas por garantia:
const seguro = (t: string) => t.replace(/[^\x20-\x7E\xA0-\xFF]/g, "");

// ---------- primitivas de desenho ----------
type Fontes = { normal: PDFFont; negrito: PDFFont };
type Alinhamento = "esquerda" | "centro" | "direita";

class Folha {
  constructor(
    public page: PDFPage,
    public f: Fontes
  ) {}

  caixa(x: number, top: number, w: number, h: number, espessura = 0.6) {
    this.page.drawRectangle({
      x,
      y: A4.altura - top - h,
      width: w,
      height: h,
      borderColor: PRETO,
      borderWidth: espessura,
    });
  }

  linha(x1: number, top1: number, x2: number, top2: number, cor = PRETO, espessura = 0.6, tracejada = false) {
    this.page.drawLine({
      start: { x: x1, y: A4.altura - top1 },
      end: { x: x2, y: A4.altura - top2 },
      thickness: espessura,
      color: cor,
      dashArray: tracejada ? [3, 2] : undefined,
    });
  }

  // Texto numa linha; reduz a fonte até 5pt e, se ainda não couber, corta com reticências.
  texto(
    t: string,
    x: number,
    baseline: number,
    largura: number,
    tamanho = 8,
    opcoes: { negrito?: boolean; alinhar?: Alinhamento; cor?: ReturnType<typeof rgb> } = {}
  ) {
    const fonte = opcoes.negrito ? this.f.negrito : this.f.normal;
    let texto = seguro(t);
    let tam = tamanho;
    while (tam > 5 && fonte.widthOfTextAtSize(texto, tam) > largura) tam -= 0.5;
    while (texto.length > 1 && fonte.widthOfTextAtSize(texto, tam) > largura) texto = texto.slice(0, -2) + "…";
    const w = fonte.widthOfTextAtSize(texto, tam);
    const dx = opcoes.alinhar === "centro" ? (largura - w) / 2 : opcoes.alinhar === "direita" ? largura - w : 0;
    this.page.drawText(texto, { x: x + dx, y: A4.altura - baseline, size: tam, font: fonte, color: opcoes.cor ?? PRETO });
  }

  // Quebra o texto em linhas que caibam na largura
  quebrar(t: string, largura: number, tamanho: number, negrito = false) {
    const fonte = negrito ? this.f.negrito : this.f.normal;
    const linhas: string[] = [];
    for (const paragrafo of seguro(t).split("\n")) {
      let atual = "";
      for (const palavra of paragrafo.split(" ")) {
        const tentativa = atual ? `${atual} ${palavra}` : palavra;
        if (fonte.widthOfTextAtSize(tentativa, tamanho) <= largura) atual = tentativa;
        else {
          if (atual) linhas.push(atual);
          atual = palavra;
          // palavra maior que a linha: corta à força
          while (fonte.widthOfTextAtSize(atual, tamanho) > largura && atual.length > 1) {
            let corte = atual.length - 1;
            while (corte > 1 && fonte.widthOfTextAtSize(atual.slice(0, corte), tamanho) > largura) corte--;
            linhas.push(atual.slice(0, corte));
            atual = atual.slice(corte);
          }
        }
      }
      linhas.push(atual);
    }
    return linhas;
  }

  paragrafo(
    t: string,
    x: number,
    top: number,
    largura: number,
    tamanho: number,
    opcoes: { negrito?: boolean; alinhar?: Alinhamento; maxLinhas?: number; entrelinha?: number } = {}
  ) {
    let linhas = this.quebrar(t, largura, tamanho, opcoes.negrito);
    if (opcoes.maxLinhas && linhas.length > opcoes.maxLinhas) {
      linhas = linhas.slice(0, opcoes.maxLinhas);
      linhas[linhas.length - 1] += " …";
    }
    const entre = opcoes.entrelinha ?? tamanho * 1.2;
    linhas.forEach((l, i) => this.texto(l, x, top + tamanho + i * entre, largura, tamanho, opcoes));
    return linhas.length * entre;
  }

  // Campo padrão do DANFE: caixa com rótulo pequeno em cima e valor embaixo
  campo(
    x: number,
    top: number,
    w: number,
    h: number,
    rotulo: string,
    valor: string,
    opcoes: { alinhar?: Alinhamento; tamanho?: number; negrito?: boolean } = {}
  ) {
    this.caixa(x, top, w, h);
    this.texto(rotulo.toUpperCase(), x + 2, top + 6.5, w - 4, 5.5, { cor: CINZA });
    this.texto(valor, x + 3, top + h - 4.5, w - 6, opcoes.tamanho ?? 8, {
      alinhar: opcoes.alinhar ?? "esquerda",
      negrito: opcoes.negrito,
    });
  }

  titulo(t: string, top: number) {
    this.texto(t, M, top + 7.5, CW, 6.5, { negrito: true });
  }

  barras(digitos: string, x: number, top: number, largura: number, altura: number) {
    const larguras = code128C(digitos);
    const modulos = larguras.reduce((s, w) => s + w, 0);
    const modulo = largura / modulos;
    let cursor = x;
    larguras.forEach((w, i) => {
      if (i % 2 === 0) {
        this.page.drawRectangle({ x: cursor, y: A4.altura - top - altura, width: w * modulo, height: altura, color: PRETO });
      }
      cursor += w * modulo;
    });
  }
}

// ---------- tabela de produtos ----------
type Coluna = { titulo: string; largura: number; alinhar: Alinhamento; valor: (i: ItemDanfe) => string };

const COLUNAS_FIXAS: Coluna[] = [
  { titulo: "CÓDIGO", largura: 40, alinhar: "esquerda", valor: (i) => i.codigo },
  { titulo: "DESCRIÇÃO DO PRODUTO / SERVIÇO", largura: 0, alinhar: "esquerda", valor: (i) => i.descricao },
  { titulo: "NCM/SH", largura: 36, alinhar: "centro", valor: (i) => i.ncm },
  { titulo: "O/CSOSN", largura: 26, alinhar: "centro", valor: (i) => i.cst },
  { titulo: "CFOP", largura: 24, alinhar: "centro", valor: (i) => i.cfop },
  { titulo: "UN", largura: 20, alinhar: "centro", valor: (i) => i.unidade },
  { titulo: "QUANT.", largura: 38, alinhar: "direita", valor: (i) => decimal(i.quantidade, 4) },
  { titulo: "VALOR UNIT.", largura: 40, alinhar: "direita", valor: (i) => decimal(i.valorUnitario, 4) },
  { titulo: "VALOR TOTAL", largura: 42, alinhar: "direita", valor: (i) => moeda(i.valorTotal) },
  { titulo: "VALOR DESC.", largura: 34, alinhar: "direita", valor: (i) => moeda(i.valorDesconto) },
  { titulo: "BC ICMS", largura: 32, alinhar: "direita", valor: (i) => moeda(i.baseIcms) },
  { titulo: "VALOR ICMS", largura: 30, alinhar: "direita", valor: (i) => moeda(i.valorIcms) },
  { titulo: "VALOR IPI", largura: 28, alinhar: "direita", valor: (i) => moeda(i.valorIpi) },
  { titulo: "ALÍQ. ICMS", largura: 22, alinhar: "direita", valor: (i) => decimal(i.aliquotaIcms, 2) },
  { titulo: "ALÍQ. IPI", largura: 22, alinhar: "direita", valor: (i) => decimal(i.aliquotaIpi, 2) },
];
const COLUNAS = COLUNAS_FIXAS.map((c) =>
  c.largura ? c : { ...c, largura: CW - COLUNAS_FIXAS.reduce((s, x) => s + x.largura, 0) }
);
const TAM_ITEM = 6.5;
const ALTURA_CABECALHO_TABELA = 16;

function linhasDescricao(folha: Folha, item: ItemDanfe) {
  const texto = item.infAdProd ? `${item.descricao} — ${item.infAdProd}` : item.descricao;
  return folha.quebrar(texto, COLUNAS[1].largura - 4, TAM_ITEM);
}
const alturaItem = (linhas: number) => linhas * (TAM_ITEM + 1.5) + 4;

function desenharTabela(folha: Folha, top: number, itens: { item: ItemDanfe; linhas: string[] }[], fundo: number) {
  // cabeçalho
  folha.caixa(M, top, CW, ALTURA_CABECALHO_TABELA);
  let x = M;
  for (const c of COLUNAS) {
    folha.paragrafo(c.titulo, x + 1, top + 1.5, c.largura - 2, 5.2, { alinhar: "centro", negrito: true, maxLinhas: 2, entrelinha: 6 });
    x += c.largura;
  }
  // linhas
  let y = top + ALTURA_CABECALHO_TABELA;
  for (const { item, linhas } of itens) {
    const h = alturaItem(linhas.length);
    x = M;
    for (const [indice, c] of COLUNAS.entries()) {
      if (indice === 1) {
        linhas.forEach((l, n) => folha.texto(l, x + 2, y + TAM_ITEM + 1.5 + n * (TAM_ITEM + 1.5), c.largura - 4, TAM_ITEM));
      } else {
        folha.texto(c.valor(item), x + 2, y + TAM_ITEM + 1.5, c.largura - 4, TAM_ITEM, { alinhar: c.alinhar });
      }
      x += c.largura;
    }
    y += h;
    folha.linha(M, y, M + CW, y, LINHA, 0.3);
  }
  // moldura e colunas até o fim da área
  folha.caixa(M, top, CW, fundo - top);
  x = M;
  for (const c of COLUNAS.slice(0, -1)) {
    x += c.largura;
    folha.linha(x, top, x, fundo, PRETO, 0.4);
  }
}

// ---------- quadros ----------
function quadroIdentificacao(folha: Folha, d: DadosDanfe, top: number, pagina: number, total: number) {
  const H = 120;
  const wEmit = 230;
  const wDanfe = 100;
  const wBarras = CW - wEmit - wDanfe;

  // Emitente
  folha.caixa(M, top, wEmit, H);
  folha.texto("IDENTIFICAÇÃO DO EMITENTE", M + 2, top + 6.5, wEmit - 4, 5.5, { cor: CINZA });
  let y = top + 14;
  y += folha.paragrafo(d.emitente.nome, M + 6, y, wEmit - 12, 10, { negrito: true, alinhar: "centro", maxLinhas: 3 });
  y += 4;
  const e = d.emitente.endereco;
  const linhasEndereco = [
    enderecoLinha(e),
    [e.bairro, cep(e.cep)].filter(Boolean).join(" - "),
    `${e.municipio} - ${e.uf}`,
    e.fone ? `Fone: ${fone(e.fone)}` : "",
  ].filter(Boolean);
  for (const l of linhasEndereco) {
    y += folha.paragrafo(l, M + 6, y, wEmit - 12, 7.5, { alinhar: "centro", maxLinhas: 2 });
  }

  // DANFE
  const xd = M + wEmit;
  folha.caixa(xd, top, wDanfe, H);
  folha.texto("DANFE", xd, top + 18, wDanfe, 15, { negrito: true, alinhar: "centro" });
  folha.paragrafo("DOCUMENTO AUXILIAR DA NOTA FISCAL ELETRÔNICA", xd + 6, top + 21, wDanfe - 12, 6.2, { alinhar: "centro", entrelinha: 7 });
  folha.texto("0 - ENTRADA", xd + 10, top + 57, 60, 7);
  folha.texto("1 - SAÍDA", xd + 10, top + 66, 60, 7);
  folha.caixa(xd + 68, top + 50, 20, 18);
  folha.texto(d.tipoOperacao, xd + 68, top + 63.5, 20, 11, { negrito: true, alinhar: "centro" });
  folha.texto(`Nº ${numeroNota(d.numero)}`, xd, top + 84, wDanfe, 9, { negrito: true, alinhar: "centro" });
  folha.texto(`SÉRIE ${d.serie.padStart(3, "0")}`, xd, top + 95, wDanfe, 9, { negrito: true, alinhar: "centro" });
  folha.texto(`FOLHA ${pagina}/${total}`, xd, top + 108, wDanfe, 7.5, { alinhar: "centro" });

  // Código de barras + chave + consulta
  const xb = xd + wDanfe;
  folha.caixa(xb, top, wBarras, 44);
  folha.barras(d.chave, xb + 8, top + 6, wBarras - 16, 32);
  folha.campo(xb, top + 44, wBarras, 24, "Chave de acesso", chaveFormatada(d.chave), { alinhar: "centro", negrito: true, tamanho: 7.5 });
  folha.caixa(xb, top + 68, wBarras, H - 68);
  folha.paragrafo(
    "Consulta de autenticidade no portal nacional da NF-e www.nfe.fazenda.gov.br/portal ou no site da Sefaz Autorizadora",
    xb + 10,
    top + 76,
    wBarras - 20,
    7.5,
    { alinhar: "centro" }
  );
  return top + H;
}

function marcaDagua(folha: Folha, simulacao: boolean, ambiente: number, cancelada: boolean) {
  if (!simulacao && !cancelada && ambiente === 1) return;
  const linhas = cancelada
    ? ["NF-e CANCELADA", ...(simulacao || ambiente === 2 ? ["SEM VALOR FISCAL"] : [])]
    : simulacao
      ? ["SIMULAÇÃO", "SEM VALOR FISCAL"]
      : ["SEM VALOR FISCAL"];
  linhas.forEach((t, i) => {
    const tam = 54;
    const w = folha.f.negrito.widthOfTextAtSize(t, tam);
    const angulo = 35;
    const rad = (angulo * Math.PI) / 180;
    const cx = A4.largura / 2 - (w / 2) * Math.cos(rad) + i * 40 * Math.sin(rad);
    const cy = A4.altura / 2 - (w / 2) * Math.sin(rad) - i * 70;
    folha.page.drawText(t, { x: cx, y: cy, size: tam, font: folha.f.negrito, color: rgb(0.85, 0.2, 0.2), opacity: 0.13, rotate: degrees(angulo) });
  });
}

// ---------- documento ----------
export async function gerarDanfe(d: DadosDanfe, opcoes: { simulacao: boolean; cancelada?: boolean }) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`DANFE NF-e ${d.numero} - ${d.chave}`);
  pdf.setProducer(MARCA);
  pdf.setCreator(MARCA);
  const f: Fontes = {
    normal: await pdf.embedFont(StandardFonts.Helvetica),
    negrito: await pdf.embedFont(StandardFonts.HelveticaBold),
  };

  // Paginação dos itens: a 1ª folha tem todos os quadros; as demais, só identificação + produtos
  const medidor = new Folha(pdf.addPage([A4.largura, A4.altura]), f);
  pdf.removePage(0);
  const itens = d.itens.map((item) => ({ item, linhas: linhasDescricao(medidor, item) }));

  const TOPO_TABELA_P1 = 468;
  const FUNDO_TABELA_P1 = A4.altura - M - 84;
  const TOPO_TABELA_DEMAIS = M + 120 + 12;
  const FUNDO_TABELA_DEMAIS = A4.altura - M;

  const paginas: (typeof itens)[] = [[]];
  let disponivel = FUNDO_TABELA_P1 - TOPO_TABELA_P1 - 10 - ALTURA_CABECALHO_TABELA;
  for (const it of itens) {
    const h = alturaItem(it.linhas.length);
    if (h > disponivel && paginas[paginas.length - 1].length > 0) {
      paginas.push([]);
      disponivel = FUNDO_TABELA_DEMAIS - TOPO_TABELA_DEMAIS - 10 - ALTURA_CABECALHO_TABELA;
    }
    paginas[paginas.length - 1].push(it);
    disponivel -= h;
  }

  paginas.forEach((itensPagina, indice) => {
    const folha = new Folha(pdf.addPage([A4.largura, A4.altura]), f);
    marcaDagua(folha, opcoes.simulacao, d.ambiente, !!opcoes.cancelada);
    const numeroFolha = indice + 1;

    if (indice > 0) {
      const fim = quadroIdentificacao(folha, d, M, numeroFolha, paginas.length);
      folha.titulo("DADOS DOS PRODUTOS / SERVIÇOS (continuação)", fim + 2);
      desenharTabela(folha, fim + 12, itensPagina, FUNDO_TABELA_DEMAIS);
      return;
    }

    // ----- Canhoto -----
    const wNum = 110;
    folha.caixa(M, M, CW - wNum, 22);
    const dest = d.destinatario;
    folha.paragrafo(
      `RECEBEMOS DE ${d.emitente.nome} OS PRODUTOS E/OU SERVIÇOS CONSTANTES DA NOTA FISCAL ELETRÔNICA INDICADA AO LADO. ` +
        `EMISSÃO: ${data(d.dataEmissao)} VALOR TOTAL: R$ ${moeda(d.totais.valorNota)} DESTINATÁRIO: ${dest.nome} - ` +
        `${enderecoLinha(dest.endereco)} ${dest.endereco.bairro} ${dest.endereco.municipio}-${dest.endereco.uf}`,
      M + 3,
      M + 2,
      CW - wNum - 6,
      5.8,
      { maxLinhas: 3, entrelinha: 6.4 }
    );
    folha.campo(M, M + 22, 120, 26, "Data de recebimento", "");
    folha.campo(M + 120, M + 22, CW - wNum - 120, 26, "Identificação e assinatura do recebedor", "");
    folha.caixa(M + CW - wNum, M, wNum, 48);
    folha.texto("NF-e", M + CW - wNum, M + 16, wNum, 12, { negrito: true, alinhar: "centro" });
    folha.texto(`Nº ${numeroNota(d.numero)}`, M + CW - wNum, M + 30, wNum, 9, { negrito: true, alinhar: "centro" });
    folha.texto(`SÉRIE ${d.serie.padStart(3, "0")}`, M + CW - wNum, M + 41, wNum, 9, { negrito: true, alinhar: "centro" });
    folha.linha(M, M + 54, M + CW, M + 54, CINZA, 0.6, true);

    // ----- Identificação -----
    let top = quadroIdentificacao(folha, d, M + 60, numeroFolha, paginas.length);

    // ----- Natureza / protocolo -----
    const prot = d.protocolo
      ? `${d.protocolo.numero} - ${data(d.protocolo.data)} ${hora(d.protocolo.data)}`
      : "NF-e sem protocolo de autorização";
    folha.campo(M, top, 330, 22, "Natureza da operação", d.naturezaOperacao);
    folha.campo(M + 330, top, CW - 330, 22, opcoes.simulacao ? "Protocolo (simulação)" : "Protocolo de autorização de uso", prot, {
      alinhar: "centro",
      negrito: true,
    });
    top += 22;
    const terco = CW / 3;
    folha.campo(M, top, terco, 22, "Inscrição estadual", d.emitente.ie);
    folha.campo(M + terco, top, terco, 22, "Inscrição estadual do subst. trib.", d.emitente.ieSt);
    folha.campo(M + 2 * terco, top, terco, 22, "CNPJ", documento(d.emitente.cnpj));
    top += 24;

    // ----- Destinatário -----
    folha.titulo("DESTINATÁRIO / REMETENTE", top);
    top += 10;
    const e = dest.endereco;
    folha.campo(M, top, CW - 190, 22, "Nome / razão social", dest.nome, { negrito: true });
    folha.campo(M + CW - 190, top, 110, 22, "CNPJ / CPF", documento(dest.documento), { alinhar: "centro" });
    folha.campo(M + CW - 80, top, 80, 22, "Data da emissão", data(d.dataEmissao), { alinhar: "centro" });
    top += 22;
    folha.campo(M, top, 250, 22, "Endereço", enderecoLinha(e));
    folha.campo(M + 250, top, CW - 250 - 150, 22, "Bairro / distrito", e.bairro);
    folha.campo(M + CW - 150, top, 70, 22, "CEP", cep(e.cep), { alinhar: "centro" });
    folha.campo(M + CW - 80, top, 80, 22, "Data da saída/entrada", data(d.dataSaida), { alinhar: "centro" });
    top += 22;
    folha.campo(M, top, 190, 22, "Município", e.municipio);
    folha.campo(M + 190, top, 100, 22, "Fone / fax", fone(e.fone));
    folha.campo(M + 290, top, 30, 22, "UF", e.uf, { alinhar: "centro" });
    folha.campo(M + 320, top, CW - 320 - 80, 22, "Inscrição estadual", dest.ie);
    folha.campo(M + CW - 80, top, 80, 22, "Hora da saída/entrada", hora(d.dataSaida), { alinhar: "centro" });
    top += 24;

    // ----- Pagamento -----
    folha.titulo("FATURA / PAGAMENTO", top);
    top += 10;
    const wPag = CW / 4;
    const pags = d.pagamentos.length ? d.pagamentos.slice(0, 4) : [{ forma: "", descricao: "", valor: 0 }];
    pags.forEach((p, i) =>
      folha.campo(M + i * wPag, top, wPag, 20, "Forma de pagamento", p.forma ? `${FORMAS_PAGAMENTO[p.forma] ?? p.descricao ?? p.forma}: R$ ${moeda(p.valor)}` : "")
    );
    if (pags.length < 4) folha.caixa(M + pags.length * wPag, top, CW - pags.length * wPag, 20);
    top += 22;

    // ----- Cálculo do imposto -----
    folha.titulo("CÁLCULO DO IMPOSTO", top);
    top += 10;
    const t = d.totais;
    const sexto = CW / 6;
    [
      ["Base de cálculo do ICMS", t.baseIcms],
      ["Valor do ICMS", t.valorIcms],
      ["Base de cálc. ICMS S.T.", t.baseIcmsSt],
      ["Valor do ICMS subst.", t.valorIcmsSt],
      ["V. aprox. tributos", t.tributosAproximados],
      ["Valor total dos produtos", t.valorProdutos],
    ].forEach(([r, v], i) => folha.campo(M + i * sexto, top, sexto, 22, r as string, moeda(v as number), { alinhar: "direita" }));
    top += 22;
    [
      ["Valor do frete", t.frete],
      ["Valor do seguro", t.seguro],
      ["Desconto", t.desconto],
      ["Outras despesas", t.outras],
      ["Valor total do IPI", t.ipi],
      ["Valor total da nota", t.valorNota],
    ].forEach(([r, v], i) =>
      folha.campo(M + i * sexto, top, sexto, 22, r as string, moeda(v as number), { alinhar: "direita", negrito: i === 5 })
    );
    top += 24;

    // ----- Transporte -----
    folha.titulo("TRANSPORTADOR / VOLUMES TRANSPORTADOS", top);
    top += 10;
    folha.campo(M, top, 190, 22, "Nome / razão social", "");
    folha.campo(M + 190, top, 120, 22, "Frete", MODALIDADE_FRETE[d.modalidadeFrete] ?? d.modalidadeFrete);
    folha.campo(M + 310, top, 60, 22, "Código ANTT", "");
    folha.campo(M + 370, top, 60, 22, "Placa do veículo", "");
    folha.campo(M + 430, top, 25, 22, "UF", "");
    folha.campo(M + 455, top, CW - 455, 22, "CNPJ / CPF", "");
    top += 22;
    ["Quantidade", "Espécie", "Marca", "Numeração", "Peso bruto", "Peso líquido"].forEach((r, i) =>
      folha.campo(M + i * sexto, top, sexto, 22, r, "")
    );
    top += 24;

    // ----- Produtos -----
    folha.titulo("DADOS DOS PRODUTOS / SERVIÇOS", top);
    desenharTabela(folha, top + 10, itensPagina, FUNDO_TABELA_P1);

    // ----- Dados adicionais -----
    const topAdic = FUNDO_TABELA_P1 + 2;
    folha.titulo("DADOS ADICIONAIS", topAdic);
    const hAdic = A4.altura - M - (topAdic + 10);
    const wInf = CW * 0.66;
    folha.caixa(M, topAdic + 10, wInf, hAdic);
    folha.texto("INFORMAÇÕES COMPLEMENTARES", M + 2, topAdic + 16.5, wInf - 4, 5.5, { cor: CINZA });
    const complementar = [
      d.ambiente === 2 ? "NF-E EMITIDA EM AMBIENTE DE HOMOLOGAÇÃO - SEM VALOR FISCAL." : "",
      opcoes.simulacao ? "DOCUMENTO GERADO EM SIMULAÇÃO, SEM ENVIO À SEFAZ." : "",
      d.infComplementar,
      dest.email ? `E-mail do destinatário: ${dest.email}` : "",
    ]
      .filter(Boolean)
      .join(" ");
    folha.paragrafo(complementar, M + 3, topAdic + 19, wInf - 6, 6.5, { maxLinhas: 7, entrelinha: 7.6 });
    folha.caixa(M + wInf, topAdic + 10, CW - wInf, hAdic);
    folha.texto("RESERVADO AO FISCO", M + wInf + 2, topAdic + 16.5, CW - wInf - 4, 5.5, { cor: CINZA });
    if (d.infFisco) folha.paragrafo(d.infFisco, M + wInf + 3, topAdic + 19, CW - wInf - 6, 6.5, { maxLinhas: 7 });
  });

  return pdf.save();
}
