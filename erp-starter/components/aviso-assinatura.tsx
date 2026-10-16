"use client";

import { AlertTriangle, Clock, Lock } from "lucide-react";
import { cn } from "cn";
import { useSessao } from "@/lib/empresa-context";
import { formatarDataSimples } from "@/lib/format";

// Faixa no topo das páginas sobre a assinatura da empresa:
// - vencendo em até 5 dias (só admins da empresa);
// - vencida, ainda com acesso total (tolerância);
// - somente leitura (passou da tolerância).
export function AvisoAssinatura() {
  const { assinatura: a, papel } = useSessao();
  if (!a) return null;

  let icone = Clock;
  let tom: "aviso" | "erro" = "aviso";
  let texto: string | null = null;

  if (a.fase === "somente_leitura") {
    icone = Lock;
    tom = "erro";
    texto = `Assinatura vencida em ${formatarDataSimples(a.vence_em)}: o sistema está em modo somente leitura (consulta e download de notas). O acesso será suspenso em ${formatarDataSimples(a.bloqueio_em)}. Fale com o administrador do ERP para regularizar.`;
  } else if (a.fase === "tolerancia") {
    icone = AlertTriangle;
    tom = "erro";
    texto = `Assinatura vencida em ${formatarDataSimples(a.vence_em)}. Regularize até ${formatarDataSimples(a.somente_leitura_em)} para não entrar em modo somente leitura.`;
  } else if (papel === "admin_empresa" && a.dias_para_vencer <= 5) {
    const quando = a.dias_para_vencer === 0 ? "hoje" : a.dias_para_vencer === 1 ? "amanhã" : `em ${a.dias_para_vencer} dias`;
    texto = a.teste
      ? `Seu período de teste termina ${quando} (${formatarDataSimples(a.vence_em)}). Fale com o administrador do ERP para contratar um plano.`
      : `A assinatura${a.plano ? ` do plano ${a.plano}` : ""} vence ${quando} (${formatarDataSimples(a.vence_em)}).`;
  }

  if (!texto) return null;
  const Icone = icone;

  return (
    <div
      role="status"
      className={cn(
        "mb-6 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm",
        tom === "erro" ? "border-destructive/30 bg-destructive/5" : "border-warning/40 bg-warning/10"
      )}
    >
      <Icone className={cn("mt-0.5 size-4 shrink-0", tom === "erro" ? "text-destructive" : "text-warning-foreground")} />
      <p>{texto}</p>
    </div>
  );
}
