"use client";

import { useState } from "react";
import { Check, Minus } from "lucide-react";
import { RECURSOS, type Recurso } from "@/lib/assinatura";
import { linkWhatsapp, type PlanoPublico } from "@/lib/site";

type Periodo = "mensal" | "trimestral" | "anual";

const PERIODOS: { valor: Periodo; rotulo: string; meses: number; sufixo: string }[] = [
  { valor: "mensal", rotulo: "Mensal", meses: 1, sufixo: "por mês" },
  { valor: "trimestral", rotulo: "Trimestral", meses: 3, sufixo: "a cada 3 meses" },
  { valor: "anual", rotulo: "Anual", meses: 12, sufixo: "por ano" },
];

// Em todos os planos
const BASE = [
  "Clientes e produtos, com busca automática pelo CNPJ",
  "Pedidos com data de entrega e kanban da equipe",
  "Painel de vendas do mês",
  "Acessos separados para administrador e equipe",
  "Atendimento pelo WhatsApp",
];

// Ordem em que os recursos de nota aparecem nos cartões
const ORDEM_RECURSOS: Recurso[] = ["nfa_portal", "nfse_portal", "nfe_sefaz", "nfse_nacional"];

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function preco(p: PlanoPublico, periodo: Periodo) {
  return Number(periodo === "anual" ? p.preco_anual : periodo === "trimestral" ? p.preco_trimestral : p.preco_mensal);
}

export function Planos({ planos }: { planos: PlanoPublico[] }) {
  const [periodo, setPeriodo] = useState<Periodo>("mensal");
  const info = PERIODOS.find((p) => p.valor === periodo)!;
  // Só mostra recursos de nota que algum plano tem
  const recursosExibidos = ORDEM_RECURSOS.filter((r) => planos.some((p) => p.recursos.includes(r)));

  return (
    <div>
      <div className="inline-flex rounded-full border border-(--linha) bg-white p-1" role="radiogroup" aria-label="Forma de pagamento">
        {PERIODOS.map((p) => (
          <button
            key={p.valor}
            type="button"
            role="radio"
            aria-checked={periodo === p.valor}
            onClick={() => setPeriodo(p.valor)}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${
              periodo === p.valor ? "bg-(--tinta) text-white" : "text-(--tinta-suave) hover:text-(--tinta)"
            }`}
          >
            {p.rotulo}
          </button>
        ))}
      </div>

      <div className={`mt-8 grid items-stretch gap-5 ${planos.length > 1 ? "lg:grid-cols-2" : ""}`}>
        {planos.map((p) => {
          const valor = preco(p, periodo);
          const porMes = valor / info.meses;
          const economia = Math.round((1 - porMes / Number(p.preco_mensal)) * 100);
          const escuro = p.destaque;
          return (
            <article
              key={p.id}
              className={`flex flex-col rounded-3xl border p-7 sm:p-9 ${
                escuro ? "border-(--tinta) bg-(--tinta) text-white" : "border-(--linha) bg-white"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="display text-3xl font-bold">{p.nome}</h3>
                {p.destaque && (
                  <span className="rounded-full bg-(--marca-texto) px-3 py-1 text-sm font-semibold text-(--tinta)">Recomendado</span>
                )}
              </div>
              {p.descricao && <p className={`mt-2 ${escuro ? "text-white/75" : "text-(--tinta-suave)"}`}>{p.descricao}</p>}

              <div className="mt-6">
                <p className="display text-5xl font-bold tabular-nums">{moeda(valor)}</p>
                <p className={`mt-1 ${escuro ? "text-white/70" : "text-(--tinta-suave)"}`}>
                  {info.sufixo}
                  {info.meses > 1 && (
                    <>
                      {" "}
                      (sai por <strong className="tabular-nums">{moeda(porMes)}</strong> ao mês
                      {economia > 0 && `, ${economia}% a menos`})
                    </>
                  )}
                </p>
              </div>

              <ul className={`mt-7 space-y-3 border-t pt-6 text-[15px] leading-snug ${escuro ? "border-white/15" : "border-(--linha)"}`}>
                {recursosExibidos.map((r) => {
                  const tem = p.recursos.includes(r);
                  return (
                    <li key={r} className={`flex gap-2.5 ${tem ? "" : escuro ? "text-white/45" : "text-(--tinta-suave)/70"}`}>
                      {tem ? (
                        <Check className={`mt-0.5 size-4 shrink-0 ${escuro ? "text-(--marca-texto)" : "text-(--autorizado)"}`} aria-hidden />
                      ) : (
                        <Minus className="mt-0.5 size-4 shrink-0" aria-hidden />
                      )}
                      <span>
                        <span className="sr-only">{tem ? "Incluído: " : "Não incluído: "}</span>
                        <span className={tem ? "font-semibold" : ""}>{RECURSOS[r].titulo}</span>
                        {tem && !RECURSOS[r].disponivel && (
                          <span
                            className={`ml-2 rounded px-1.5 py-0.5 text-xs font-semibold ${
                              escuro ? "bg-white/15 text-white" : "bg-(--nevoa) text-(--tinta-suave)"
                            }`}
                          >
                            em breve
                          </span>
                        )}
                        {tem && (
                          <span className={`mt-0.5 block text-sm ${escuro ? "text-white/65" : "text-(--tinta-suave)"}`}>
                            {RECURSOS[r].descricao}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
                {BASE.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Check className={`mt-0.5 size-4 shrink-0 ${escuro ? "text-(--marca-texto)" : "text-(--autorizado)"}`} aria-hidden />
                    {item}
                  </li>
                ))}
              </ul>

              <a
                href={linkWhatsapp(`Olá! Quero testar o plano ${p.nome} (${info.rotulo.toLowerCase()}).`)}
                target="_blank"
                rel="noopener"
                className={`mt-8 block rounded-full px-6 py-3.5 text-center font-semibold transition-colors ${
                  escuro ? "bg-(--marca-texto) text-(--tinta) hover:bg-white" : "bg-(--tinta) text-white hover:bg-(--carbono)"
                }`}
              >
                Testar o {p.nome} por 14 dias
              </a>
            </article>
          );
        })}
      </div>
      <p className="mt-5 text-sm text-(--tinta-suave)">
        Você só paga depois do teste, se quiser continuar. Dá para trocar de plano quando quiser.
      </p>
    </div>
  );
}
