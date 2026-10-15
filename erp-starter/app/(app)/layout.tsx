import { redirect } from "next/navigation";
import { getSessao } from "@/lib/sessao-server";
import { AppShell } from "@/components/app-shell";
import { SemAcesso } from "@/components/sem-acesso";
import { InactivityHandler } from "@/components/InactivityHandler";
import { SessaoProvider } from "@/lib/empresa-context";

const MENSAGENS = {
  sem_perfil: {
    titulo: "Login sem perfil no sistema",
    texto: "Seu login existe, mas ainda não foi cadastrado como usuário do ERP. Fale com o administrador.",
  },
  inativo: {
    titulo: "Usuário desativado",
    texto: "Seu acesso foi desativado. Fale com o administrador da sua empresa.",
  },
  sem_empresa: {
    titulo: "Usuário sem empresa vinculada",
    texto: "Seu login ainda não está associado a nenhuma empresa. Fale com o administrador.",
  },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, sessao, motivo } = await getSessao();

  if (!user) redirect("/login");
  if (!sessao) {
    const msg = MENSAGENS[motivo as keyof typeof MENSAGENS];
    return <SemAcesso email={user.email ?? ""} titulo={msg.titulo} texto={msg.texto} />;
  }

  return (
    <SessaoProvider value={sessao}>
      <InactivityHandler timeoutInMinutes={10} />
      <AppShell>{children}</AppShell>
    </SessaoProvider>
  );
}
