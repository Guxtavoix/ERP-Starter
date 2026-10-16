import { MARCA } from "@/lib/marca";
// Dados do site público (página inicial para visitantes e Google).

// Endereço oficial do site (canonical, sitemap, Open Graph). Ao apontar o domínio próprio
// (ex.: notafacilpr.com.br), basta definir NEXT_PUBLIC_SITE_URL na Vercel.
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://erp-starter-mocha.vercel.app").replace(/\/$/, "");

export const SITE_NOME = MARCA;

export const SITE_TITULO = `${MARCA}: pedidos, entregas e NF-e para pequenas empresas`;

export const SITE_DESCRICAO =
  "Sistema de gestão online para pequenas e médias empresas: clientes, produtos, pedidos, kanban de entregas, painel de vendas e emissão de NF-e direto com a SEFAZ. Teste 14 dias grátis.";

// WhatsApp de vendas (só dígitos, com DDI 55). Pode ser trocado pela variável NEXT_PUBLIC_WHATSAPP_VENDAS.
const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_VENDAS ?? "5545999979061";

export function linkWhatsapp(mensagem: string) {
  return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensagem)}`;
}

export type PlanoPublico = {
  id: number;
  nome: string;
  descricao: string | null;
  preco_mensal: number;
  preco_trimestral: number;
  preco_anual: number;
  recursos: string[];
  destaque: boolean;
};
