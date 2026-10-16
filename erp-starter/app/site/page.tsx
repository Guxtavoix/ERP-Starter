import type { Metadata } from "next";
import Link from "next/link";
import { Boxes, Plus } from "lucide-react";
import { createClient } from "@supabase/supabase-js";
import { SITE_DESCRICAO, SITE_NOME, SITE_TITULO, SITE_URL, linkWhatsapp, type PlanoPublico } from "@/lib/site";
import { Bancada } from "./bancada";
import { Planos } from "./planos";
import { MARCA } from "@/lib/marca";

// Página pública (visitantes e Google). Os preços vêm dos planos ativos e são atualizados a cada hora.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: { absolute: SITE_TITULO },
  robots: { index: true, follow: true },
  description: SITE_DESCRICAO,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "/",
    siteName: SITE_NOME,
    title: SITE_TITULO,
    description: SITE_DESCRICAO,
  },
  twitter: { card: "summary_large_image", title: SITE_TITULO, description: SITE_DESCRICAO },
};

const anoAtual = () => new Date().getFullYear();

async function carregarPlanos(): Promise<PlanoPublico[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chave) return [];
  const { data } = await createClient(url, chave, { auth: { persistSession: false } }).rpc("planos_publicos");
  return (data ?? []) as PlanoPublico[];
}

const WHATS_TESTE = linkWhatsapp(`Olá! Quero testar o ${MARCA} por 14 dias.`);

const PASSOS = [
  {
    titulo: "Cadastre o cliente pelo CNPJ",
    texto: "Digite o CNPJ e o sistema preenche razão social, endereço e inscrição estadual. Nada de copiar e colar do site da Receita.",
  },
  {
    titulo: "Lance o pedido",
    texto: "Escolha os produtos, a quantidade e o dia da entrega. O preço vem do cadastro, então ninguém erra o valor.",
  },
  {
    titulo: "Entregue no dia certo",
    texto: "Os pedidos se organizam sozinhos em hoje, amanhã, semana e mês. Quem entrega finaliza o pedido pelo celular.",
  },
  {
    titulo: "Emita a nota fiscal",
    texto: "O pedido vira NF-e com um clique, autorizada direto na SEFAZ. O DANFE sai em PDF e o XML fica guardado para o contador.",
  },
];

const RECURSOS = [
  {
    titulo: "Painel de vendas",
    texto: "Faturamento do mês, ticket médio, vendas dos últimos 7 dias e os pedidos mais recentes assim que você entra.",
  },
  {
    titulo: "Equipe com acessos certos",
    texto: "O administrador cadastra, fatura e cancela. A equipe lança e finaliza pedidos, sem mexer em preço nem em cadastro.",
  },
  {
    titulo: "Seus dados só seus",
    texto: "Cada empresa enxerga apenas os próprios dados. O certificado digital fica guardado criptografado e o login expira sozinho.",
  },
  {
    titulo: "No computador e no celular",
    texto: "Funciona no navegador, sem instalar nada e sem servidor na sua empresa. A tela se ajusta ao celular de quem está na rua.",
  },
  {
    titulo: "Produtos prontos para a nota",
    texto: "NCM, origem, unidade e situação tributária ficam no cadastro do produto, e o sistema avisa o que falta antes de emitir.",
  },
  {
    titulo: "Sem planilha paralela",
    texto: "Cliente, pedido, entrega e nota ficam ligados. Abra um pedido e veja os produtos, a nota emitida e o histórico dela.",
  },
];

const PERGUNTAS = [
  {
    p: "Preciso instalar alguma coisa?",
    r: `Não. O ${MARCA} funciona no navegador do computador e do celular. Você recebe um login e já começa a usar.`,
  },
  {
    p: "Preciso de certificado digital?",
    r: "No plano Básico, não: a nota é preenchida no portal da Receita com o seu próprio login. No plano Completo, sim: o sistema emite a NF-e direto na SEFAZ com o certificado A1 (arquivo .pfx), o mesmo que o seu contador usa.",
  },
  {
    p: "Serve para MEI e Simples Nacional?",
    r: "Sim. A emissão de NF-e atende empresas do Simples Nacional e MEI.",
  },
  {
    p: "Em quais estados posso emitir nota?",
    r: "A emissão começa pelo Paraná, ligada direto à SEFAZ-PR. Outros estados entram em seguida; fale com a gente para saber do seu.",
  },
  {
    p: "Qual a diferença entre o Básico e o Completo?",
    r: "Os dois têm clientes, produtos, pedidos, kanban e painel. No Básico, a nota é feita no portal da Receita, preenchida automaticamente. No Completo, o sistema emite a NF-e sozinho, com DANFE, XML, cancelamento e carta de correção, sem abrir o portal.",
  },
  {
    p: "Quantas pessoas da minha equipe podem usar?",
    r: "Você cadastra a sua equipe com acesso de administrador ou de usuário. Cada pessoa tem o próprio login.",
  },
  {
    p: "E se eu atrasar o pagamento?",
    r: "Você tem 5 dias de tolerância com tudo funcionando. Depois, o sistema fica 30 dias só para consulta, e você continua baixando suas notas. Os seus dados nunca são apagados.",
  },
  {
    p: "Posso cancelar quando quiser?",
    r: "No plano mensal, sim, sem multa. Nos planos trimestral e anual você paga o período adiantado com desconto e usa até o fim dele.",
  },
];

export default async function SitePage() {
  const planos = await carregarPlanos();

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE_NOME,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      description: SITE_DESCRICAO,
      url: SITE_URL,
      inLanguage: "pt-BR",
      offers: planos.map((p) => ({
        "@type": "Offer",
        name: `Plano ${p.nome}`,
        price: Number(p.preco_mensal).toFixed(2),
        priceCurrency: "BRL",
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: PERGUNTAS.map((q) => ({
        "@type": "Question",
        name: q.p,
        acceptedAnswer: { "@type": "Answer", text: q.r },
      })),
    },
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      {/* ---------- Topo ---------- */}
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-(--carbono) text-white">
            <Boxes className="size-5" aria-hidden />
          </span>
          <span className="display text-lg font-bold">{MARCA}</span>
        </Link>
        <nav aria-label="Seções" className="hidden items-center gap-7 text-[15px] text-(--tinta-suave) md:flex">
          <a href="#como-funciona" className="hover:text-(--tinta)">Como funciona</a>
          <a href="#recursos" className="hover:text-(--tinta)">Recursos</a>
          <a href="#planos" className="hover:text-(--tinta)">Planos</a>
          <a href="#duvidas" className="hover:text-(--tinta)">Dúvidas</a>
        </nav>
        <div className="flex items-center gap-2">
          <Link href="/login" className="rounded-full px-4 py-2 text-[15px] font-medium hover:bg-(--nevoa)">
            Entrar
          </Link>
          <a
            href={WHATS_TESTE}
            target="_blank"
            rel="noopener"
            className="hidden rounded-full bg-(--tinta) px-4 py-2 text-[15px] font-medium text-white hover:bg-(--carbono) sm:block"
          >
            Testar grátis
          </a>
        </div>
      </header>

      <main>
        {/* ---------- Hero ---------- */}
        <section className="mx-auto max-w-6xl px-4 pt-10 pb-16 sm:px-6 sm:pt-16">
          <h1 className="display max-w-4xl text-[clamp(2.6rem,7vw,5.4rem)] leading-[0.98] font-bold [font-stretch:92%]">
            Do pedido à nota fiscal, sem planilha no meio.
          </h1>
          <div className="mt-7 grid gap-8 md:grid-cols-[1.4fr_1fr] md:items-end">
            <p className="max-w-[58ch] text-lg leading-relaxed text-(--tinta-suave) sm:text-xl">
              O {MARCA} organiza clientes, produtos, pedidos e entregas da sua empresa e emite a NF-e direto com a SEFAZ.
              Feito para quem vende, entrega e fatura todo dia.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row md:justify-end">
              <a
                href={WHATS_TESTE}
                target="_blank"
                rel="noopener"
                className="rounded-full bg-(--carbono) px-7 py-3.5 text-center font-semibold text-white hover:bg-(--carbono-escuro)"
              >
                Testar 14 dias grátis
              </a>
              <a href="#planos" className="rounded-full border border-(--linha) px-7 py-3.5 text-center font-semibold hover:bg-(--nevoa)">
                Ver planos
              </a>
            </div>
          </div>
          <p className="mt-4 text-sm text-(--tinta-suave) md:text-right">Sem cartão de crédito e sem instalar nada.</p>

          <div className="mt-14 rounded-[2rem] bg-(--nevoa) px-5 py-8 sm:px-10 sm:py-12">
            <Bancada />
          </div>
        </section>

        {/* ---------- Problema ---------- */}
        <section className="bg-(--tinta) text-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 md:grid-cols-2 md:py-24">
            <h2 className="display text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.05] font-bold">
              Pedido no caderno, entrega no grupo do WhatsApp e nota em outro sistema?
            </h2>
            <div className="space-y-4 text-lg leading-relaxed text-white/80">
              <p>
                É assim que muita empresa boa perde venda: o pedido some, a entrega atrasa e alguém digita tudo de novo na hora
                de emitir a nota.
              </p>
              <p>
                No {MARCA} cada venda é registrada uma vez só. Dela sai a lista de entregas da equipe, a nota fiscal e o
                número do mês.
              </p>
            </div>
          </div>
        </section>

        {/* ---------- Como funciona (sequência real) ---------- */}
        <section id="como-funciona" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-6 md:py-28">
          <h2 className="display max-w-3xl text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.05] font-bold">
            Como uma venda anda no sistema
          </h2>
          <ol className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {PASSOS.map((passo, i) => (
              <li key={passo.titulo} className="border-t-2 border-(--tinta) pt-5">
                <span className="display text-5xl font-bold text-(--carbono) tabular-nums" aria-hidden>
                  {i + 1}
                </span>
                <h3 className="mt-3 text-lg font-semibold">{passo.titulo}</h3>
                <p className="mt-2 leading-relaxed text-(--tinta-suave)">{passo.texto}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- Recursos ---------- */}
        <section id="recursos" className="scroll-mt-8 bg-(--nevoa)">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 md:py-28">
            <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
              <div>
                <h2 className="display text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.05] font-bold">
                  Nota fiscal própria, sem pagar sistema à parte
                </h2>
                <p className="mt-5 max-w-[56ch] text-lg leading-relaxed text-(--tinta-suave)">
                  A emissão é feita pelo próprio {MARCA}, conectado direto aos servidores da SEFAZ. Você não precisa contratar
                  emissor separado nem pagar por nota.
                </p>
                <ul className="mt-6 space-y-2.5 text-[15px]">
                  {[
                    "NF-e modelo 55 para Simples Nacional e MEI",
                    "DANFE em PDF pronto para imprimir ou mandar ao cliente",
                    "XML guardado para o contador baixar quando quiser",
                    "Cancelamento, carta de correção e inutilização de numeração",
                    "Certificado A1 guardado criptografado",
                  ].map((t) => (
                    <li key={t} className="flex gap-3">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-(--carbono)" aria-hidden />
                      {t}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Lista de notas, como aparece na tela Fiscal */}
              <div className="rounded-3xl border border-(--linha) bg-white p-2 sm:p-3" aria-hidden>
                {[
                  { n: "128", cliente: "Mercado Bom Preço", valor: "R$ 1.284,50", status: "Autorizada", cor: "autorizado" },
                  { n: "127", cliente: "Padaria Central", valor: "R$ 642,00", status: "Autorizada", cor: "autorizado", cce: true },
                  { n: "126", cliente: "Lanchonete do Zé", valor: "R$ 318,90", status: "Cancelada", cor: "cancelada" },
                  { n: "125", cliente: "Empório Santa Fé", valor: "R$ 2.106,30", status: "Autorizada", cor: "autorizado" },
                ].map((nota) => (
                  <div key={nota.n} className="flex items-center gap-3 rounded-2xl px-3 py-3 odd:bg-(--nevoa)/60">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{nota.cliente}</p>
                      <p className="text-sm text-(--tinta-suave) tabular-nums">
                        NF-e nº {nota.n}
                        {nota.cce && " · com carta de correção"}
                      </p>
                    </div>
                    <p className="text-sm font-medium tabular-nums">{nota.valor}</p>
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        nota.cor === "autorizado" ? "bg-(--autorizado)/12 text-(--autorizado)" : "bg-(--linha) text-(--tinta-suave)"
                      }`}
                    >
                      {nota.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <h2 className="display mt-24 max-w-3xl text-[clamp(1.7rem,3.5vw,2.5rem)] leading-[1.1] font-bold">
              E o dia a dia da empresa, organizado
            </h2>
            <div className="mt-10 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {RECURSOS.map((r) => (
                <div key={r.titulo}>
                  <h3 className="text-lg font-semibold">{r.titulo}</h3>
                  <p className="mt-2 leading-relaxed text-(--tinta-suave)">{r.texto}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Planos ---------- */}
        <section id="planos" className="mx-auto max-w-6xl scroll-mt-8 px-4 py-20 sm:px-6 md:py-28">
          <div className="max-w-3xl">
            <h2 className="display text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.05] font-bold">Dois planos, do tamanho da sua empresa</h2>
            <p className="mt-4 text-lg leading-relaxed text-(--tinta-suave)">
              No Básico a nota é preenchida sozinha no portal da Receita, com o seu login e sem certificado digital. No
              Completo o próprio sistema emite a nota na SEFAZ. Os dois têm 14 dias grátis e saem mais baratos no trimestral
              e no anual.
            </p>
          </div>
          <div className="mt-10">
            {planos.length > 0 ? (
              <Planos planos={planos} />
            ) : (
              <a href={WHATS_TESTE} target="_blank" rel="noopener" className="font-semibold text-(--carbono) underline">
                Fale com a gente pelo WhatsApp para receber os valores.
              </a>
            )}
          </div>
        </section>

        {/* ---------- Dúvidas ---------- */}
        <section id="duvidas" className="scroll-mt-8 border-t border-(--linha)">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 md:grid-cols-[1fr_1.6fr] md:py-28">
            <h2 className="display text-[clamp(2rem,4.5vw,3.2rem)] leading-[1.05] font-bold">Perguntas frequentes</h2>
            <div className="divide-y divide-(--linha) border-y border-(--linha)">
              {PERGUNTAS.map((q) => (
                <details key={q.p} className="group py-5">
                  <summary className="flex items-center justify-between gap-4 text-lg font-semibold">
                    {q.p}
                    <Plus className="sinal size-5 shrink-0 text-(--carbono) transition-transform" aria-hidden />
                  </summary>
                  <p className="mt-3 max-w-[64ch] leading-relaxed text-(--tinta-suave)">{q.r}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* ---------- Chamada final ---------- */}
        <section className="px-4 pb-20 sm:px-6">
          <div className="mx-auto max-w-6xl rounded-[2rem] bg-(--carbono) px-6 py-14 text-white sm:px-12 md:py-20">
            <h2 className="display max-w-3xl text-[clamp(2rem,5vw,3.6rem)] leading-[1.02] font-bold">
              Teste com os seus pedidos de verdade, por 14 dias.
            </h2>
            <p className="mt-4 max-w-[56ch] text-lg text-white/85">
              Chame no WhatsApp, a gente cria o acesso da sua empresa e você começa no mesmo dia.
            </p>
            <a
              href={WHATS_TESTE}
              target="_blank"
              rel="noopener"
              className="mt-8 inline-block rounded-full bg-(--marca-texto) px-7 py-3.5 font-semibold text-(--tinta) hover:bg-white"
            >
              Chamar no WhatsApp
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-(--linha)">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-(--tinta-suave) sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {anoAtual()} {MARCA}. Gestão e nota fiscal para pequenas e médias empresas.</p>
          <div className="flex gap-5">
            <Link href="/login" className="hover:text-(--tinta)">Entrar no sistema</Link>
            <a href={WHATS_TESTE} target="_blank" rel="noopener" className="hover:text-(--tinta)">WhatsApp</a>
          </div>
        </div>
      </footer>
    </>
  );
}
