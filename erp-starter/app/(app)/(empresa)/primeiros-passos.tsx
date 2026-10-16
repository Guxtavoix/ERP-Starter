import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cn } from "cn";
import { somenteDigitos } from "@/lib/format";
import { temRecurso } from "@/lib/assinatura";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Passo = { titulo: string; ajuda: string; feito: boolean; href?: string; acao?: string };

// Lista de implantação para o admin: some sozinha quando tudo estiver pronto.
// Mostra o que falta na ordem em que uma empresa nova costuma configurar o sistema.
export async function PrimeirosPassos({
  supabase,
  empresaId,
  ehMaster,
  recursos,
}: {
  supabase: SupabaseClient;
  empresaId: string;
  ehMaster: boolean;
  recursos: string[] | null;
}) {
  const emiteNfe = temRecurso(recursos, "nfe_sefaz");

  const [empresa, produtos, clientes, equipe, pedidos, certificado, notas] = await Promise.all([
    supabase
      .from("empresas")
      .select("inscricao_estadual, cep, logradouro, numero, bairro, cidade, estado, codigo_municipio")
      .eq("id", empresaId)
      .single(),
    supabase.from("itens").select("ncm").eq("empresa_id", empresaId).neq("ativo", false).limit(500),
    supabase.from("clientes").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId),
    supabase
      .from("usuarios")
      .select("id", { count: "exact", head: true })
      .eq("empresa_id", empresaId)
      .eq("role", "usuario_comum")
      .eq("ativo", true),
    supabase.from("pedidos").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId),
    supabase.from("empresa_certificados").select("valido_ate").eq("empresa_id", empresaId).maybeSingle(),
    supabase.from("notas_fiscais").select("id", { count: "exact", head: true }).eq("empresa_id", empresaId),
  ]);

  const e = empresa.data;
  const enderecoOk = !!e && [e.cep, e.logradouro, e.numero, e.bairro, e.cidade, e.estado, e.codigo_municipio].every((v) => !!v);
  const ieOk = !emiteNfe || !!somenteDigitos(e?.inscricao_estadual ?? "");
  const listaProdutos = produtos.data ?? [];
  const semNcm = listaProdutos.filter((p) => somenteDigitos(p.ncm ?? "").length !== 8).length;
  const certificadoOk = !!certificado.data && new Date(certificado.data.valido_ate) > new Date();

  const passos: Passo[] = [
    {
      titulo: "Complete os dados da empresa",
      ajuda: ehMaster
        ? `Endereço completo com código do município${emiteNfe ? " e inscrição estadual" : ""}: saem em todas as notas.`
        : `Endereço completo com código do município${emiteNfe ? " e inscrição estadual" : ""}. Peça ao administrador do ERP para conferir.`,
      feito: enderecoOk && ieOk,
      href: ehMaster ? "/empresas" : undefined,
      acao: "Abrir empresas",
    },
    {
      titulo: "Cadastre seus produtos com NCM",
      ajuda:
        listaProdutos.length === 0
          ? "Cadastre o que você vende, com preço, unidade e NCM (o código fiscal do produto; seu contador informa)."
          : `${semNcm} produto(s) ativo(s) ainda sem NCM de 8 dígitos. Sem ele a nota não sai.`,
      feito: listaProdutos.length > 0 && semNcm === 0,
      href: "/produtos",
      acao: "Abrir produtos",
    },
    {
      titulo: "Cadastre seus clientes",
      ajuda: "Digite o CNPJ e clique na lupa: nome, endereço e inscrição estadual são preenchidos sozinhos.",
      feito: (clientes.count ?? 0) > 0,
      href: "/clientes",
      acao: "Abrir clientes",
    },
    ...(emiteNfe
      ? [
          {
            titulo: "Envie o certificado digital A1",
            ajuda: "É ele que assina as notas. Na tela Fiscal tem o passo a passo de como tirar um.",
            feito: certificadoOk,
            href: "/fiscal",
            acao: "Abrir Fiscal",
          },
        ]
      : []),
    {
      titulo: "Crie o acesso da sua equipe",
      ajuda: "Quem lança e entrega pedidos usa um login de usuário, sem mexer em preços nem em cadastros.",
      feito: (equipe.count ?? 0) > 0,
      href: "/usuarios",
      acao: "Abrir usuários",
    },
    {
      titulo: "Lance o primeiro pedido",
      ajuda: "Escolha o cliente, os produtos e o dia da entrega. Ele aparece no kanban da equipe.",
      feito: (pedidos.count ?? 0) > 0,
      href: "/pedidos",
      acao: "Abrir pedidos",
    },
    ...(emiteNfe
      ? [
          {
            titulo: "Teste a nota fiscal",
            ajuda: "Finalize um pedido e use Faturar NF-e → Simular. Você vê a nota pronta sem enviar nada à SEFAZ.",
            feito: (notas.count ?? 0) > 0,
            href: "/pedidos",
            acao: "Abrir pedidos",
          },
        ]
      : []),
  ];

  const feitos = passos.filter((p) => p.feito).length;
  if (feitos === passos.length) return null;
  const proximo = passos.find((p) => !p.feito);

  return (
    <Card className="mb-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Primeiros passos</h2>
          <p className="text-sm text-muted-foreground">
            {feitos} de {passos.length} prontos. Siga a ordem e a empresa fica pronta para vender e emitir nota.
          </p>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted sm:w-48" aria-hidden>
          <div className="h-full rounded-full bg-primary" style={{ width: `${(feitos / passos.length) * 100}%` }} />
        </div>
      </div>
      <ol className="mt-4 divide-y">
        {passos.map((p) => {
          const atual = p === proximo;
          return (
            <li key={p.titulo} className="flex items-start gap-3 py-3">
              <span
                className={cn(
                  "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border",
                  p.feito ? "border-success bg-success text-white" : atual ? "border-primary" : "border-border"
                )}
                aria-hidden
              >
                {p.feito && <Check className="size-3" strokeWidth={3} />}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-medium", p.feito && "text-muted-foreground line-through")}>
                  <span className="sr-only">{p.feito ? "Concluído: " : "Pendente: "}</span>
                  {p.titulo}
                </p>
                {!p.feito && <p className="mt-0.5 text-sm text-muted-foreground">{p.ajuda}</p>}
              </div>
              {atual && p.href && (
                <Link href={p.href} className={buttonVariants({ size: "sm", className: "shrink-0" })}>
                  {p.acao}
                  <ArrowRight />
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
