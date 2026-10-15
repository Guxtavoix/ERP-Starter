import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Schemas XSD da NF-e e o binário do validador (wasm) são lidos em tempo de execução
  // pelas rotas fiscais; precisam ir junto no pacote das funções.
  outputFileTracingIncludes: {
    "/api/fiscal/**": ["./lib/fiscal/schemas/**/*", "./node_modules/xmllint-wasm/xmllint.wasm"],
  },
  // O validador carrega o .wasm pelo caminho do próprio pacote; não deve ser empacotado.
  serverExternalPackages: ["xmllint-wasm"],
};

export default nextConfig;
