import { ShieldAlert } from "lucide-react";
import { SairButton } from "@/components/sair-button";

// Tela exibida quando o login não tem perfil ativo/empresa para usar o sistema.
export function SemAcesso({ email, titulo, texto }: { email: string; titulo: string; texto: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <ShieldAlert className="size-6" />
        </div>
        <h1 className="text-lg font-semibold">{titulo}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{texto}</p>
        <p className="mt-4 text-xs text-muted-foreground">
          Conectado como <strong className="text-foreground">{email}</strong>
        </p>
        <SairButton className="mt-6" />
      </div>
    </main>
  );
}
