import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="mb-6 flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Compass className="size-7" />
      </span>
      <p className="text-sm font-semibold text-primary">Erro 404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Página não encontrada</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        O endereço que você acessou não existe ou foi movido.
      </p>
      <Link href="/" className={buttonVariants({ className: "mt-8" })}>
        <ArrowLeft />
        Voltar para o início
      </Link>
    </main>
  );
}
