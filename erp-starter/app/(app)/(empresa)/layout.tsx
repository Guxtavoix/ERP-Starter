import Link from "next/link";
import { Building2, Plus } from "lucide-react";
import { getSessao } from "@/lib/sessao-server";
import { buttonVariants } from "@/components/ui/button";

// Páginas que operam dados de uma empresa: exigem uma empresa ativa.
// Só o admin master pode chegar aqui sem empresa (quando ainda não cadastrou nenhuma).
export default async function EmpresaLayout({ children }: { children: React.ReactNode }) {
  const { sessao } = await getSessao();

  if (!sessao?.empresaId) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-6 py-20 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <Building2 className="size-6" />
        </span>
        <h1 className="text-lg font-semibold">Nenhuma empresa cadastrada</h1>
        <p className="max-w-sm text-sm text-muted-foreground">
          Cadastre a primeira empresa para começar a registrar clientes, produtos e pedidos.
        </p>
        <Link href="/empresas" className={buttonVariants({ className: "mt-2" })}>
          <Plus />
          Cadastrar empresa
        </Link>
      </div>
    );
  }

  return children;
}
