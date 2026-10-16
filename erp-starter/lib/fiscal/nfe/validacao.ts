import { readFile } from "node:fs/promises";
import path from "node:path";
import { validateXML } from "xmllint-wasm";

// Validação contra os schemas oficiais da NF-e (pacote PL_010 v1.30), a mesma checagem de
// estrutura que a SEFAZ faz antes das regras de negócio (rejeição 225).
// As dependências (include/import) de cada schema são carregadas automaticamente.

const PASTA = path.join(process.cwd(), "lib/fiscal/schemas/PL_010_V1.30");

type Arquivo = { fileName: string; contents: string };
const cache = new Map<string, Promise<{ principal: Arquivo; dependencias: Arquivo[] }>>();

async function carregarSchema(nome: string) {
  const lidos = new Map<string, Arquivo>();
  async function ler(fileName: string) {
    if (lidos.has(fileName)) return;
    const contents = await readFile(path.join(PASTA, fileName), "utf8");
    lidos.set(fileName, { fileName, contents });
    for (const [, dep] of contents.matchAll(/schemaLocation="([^"]+)"/g)) await ler(dep);
  }
  await ler(nome);
  const principal = lidos.get(nome)!;
  lidos.delete(nome);
  return { principal, dependencias: [...lidos.values()] };
}

export async function validarXml(xml: string, schema: string) {
  if (!cache.has(schema)) cache.set(schema, carregarSchema(schema));
  const { principal, dependencias } = await cache.get(schema)!;
  const resultado = await validateXML({
    xml: [{ fileName: "documento.xml", contents: xml }],
    schema: [principal],
    preload: dependencias,
  });

  // Mensagens do libxml2 vêm como "documento.xml:1: Schemas validity error : Element '...': ..."
  const erros = resultado.errors.map((e) =>
    e.message.replace(/^.*?Schemas validity error : /, "").replace(/\{http:\/\/www\.portalfiscal\.inf\.br\/nfe\}/g, "")
  );
  return { valido: resultado.valid, erros };
}

export const validarXmlNfe = (xml: string) => validarXml(xml, "nfe_v4.00.xsd");
