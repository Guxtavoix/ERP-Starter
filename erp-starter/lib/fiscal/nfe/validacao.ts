import { readFile } from "node:fs/promises";
import path from "node:path";
import { validateXML } from "xmllint-wasm";

// Validação do XML contra os schemas oficiais da NF-e (pacote PL_010 v1.30), a mesma
// checagem de estrutura que a SEFAZ faz antes das regras de negócio (rejeição 225).

const PASTA = path.join(process.cwd(), "lib/fiscal/schemas/PL_010_V1.30");
const DEPENDENCIAS = [
  "leiauteNFe_v4.00.xsd",
  "tiposBasico_v4.00.xsd",
  "xmldsig-core-schema_v1.01.xsd",
  "DFeTiposBasicos_v1.00.xsd",
];

type Arquivo = { fileName: string; contents: string };
let cache: Promise<{ principal: Arquivo; dependencias: Arquivo[] }> | null = null;

function carregarSchemas() {
  cache ??= (async () => {
    const ler = async (fileName: string) => ({ fileName, contents: await readFile(path.join(PASTA, fileName), "utf8") });
    return { principal: await ler("nfe_v4.00.xsd"), dependencias: await Promise.all(DEPENDENCIAS.map(ler)) };
  })();
  return cache;
}

export async function validarXmlNfe(xml: string) {
  const { principal, dependencias } = await carregarSchemas();
  const resultado = await validateXML({
    xml: [{ fileName: "nfe.xml", contents: xml }],
    schema: [principal],
    preload: dependencias,
  });

  // Mensagens do libxml2 vêm como "nfe.xml:1: Schemas validity error : Element '...': ..."
  const erros = resultado.errors.map((e) =>
    e.message.replace(/^.*?Schemas validity error : /, "").replace(/\{http:\/\/www\.portalfiscal\.inf\.br\/nfe\}/g, "")
  );
  return { valido: resultado.valid, erros };
}
