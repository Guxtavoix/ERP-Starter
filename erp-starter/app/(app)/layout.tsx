import { redirect } from "next/navigation";
import { getSessao } from "@/lib/sessao-server";
import { AppShell } from "@/components/app-shell";
import { SemAcesso } from "@/components/sem-acesso";
import { InactivityHandler } from "@/components/InactivityHandler";
import { SessaoProvider } from "@/lib/empresa-context";
import { formatarDataSimples } from "@/lib/format";
import { AvisoAssinatura } from "@/components/aviso-assinatura";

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
  const resultado = await getSessao();
  const { user, sessao, motivo } = resultado;

  if (!user) redirect("/login");
  if (motivo === "bloqueada") {
    const a = "assinatura" in resultado ? resultado.assinatura : null;
    return (
      <SemAcesso
        email={user.email ?? ""}
        titulo="Acesso suspenso"
        texto={
          a?.suspensa
            ? "O acesso da sua empresa foi suspenso. Fale com o administrador do ERP para regularizar."
            : `A assinatura da sua empresa venceu em ${formatarDataSimples(a?.vence_em)} e o acesso foi suspenso. Fale com o administrador do ERP para regularizar; os dados continuam guardados.`
        }
      />
    );
  }
  if (!sessao) {
    const msg = MENSAGENS[motivo as keyof typeof MENSAGENS];
    return <SemAcesso email={user.email ?? ""} titulo={msg.titulo} texto={msg.texto} />;
  }

  return (
    <SessaoProvider value={sessao}>
      <InactivityHandler timeoutInMinutes={10} />
      <AppShell>
        <AvisoAssinatura />
        {children}
      </AppShell>
    </SessaoProvider>
  );
}
