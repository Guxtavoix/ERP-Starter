"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { linkWhatsapp, type PlanoPublico } from "@/lib/site";

type Periodo = "mensal" | "trimestral" | "anual";

const PERIODOS: { valor: Periodo; rotulo: string; meses: number; sufixo: string }[] = [
  { valor: "mensal", rotulo: "Mensal", meses: 1, sufixo: "por mês" },
  { valor: "trimestral", rotulo: "Trimestral", meses: 3, sufixo: "a cada 3 meses" },
  { valor: "anual", rotulo: "Anual", meses: 12, sufixo: "por ano" },
];

const INCLUSO = [
  "Clientes e produtos, com busca automática pelo CNPJ",
  "Pedidos com data de entrega e kanban da equipe",
  "Emissão de NF-e, DANFE em PDF e XML para o contador",
  "Cancelamento, carta de correção e inutilização de notas",
  "Painel de vendas do mês",
  "Acessos separados para administrador e equipe",
  "Atendimento pelo WhatsApp",
];

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function preco(p: PlanoPublico, periodo: Periodo) {
  return Number(periodo === "anual" ? p.preco_anual : periodo === "trimestral" ? p.preco_trimestral : p.preco_mensal);
}

export function Planos({ planos }: { planos: PlanoPublico[] }) {
  const [periodo, setPeriodo] = useState<Periodo>("anual");
  const info = PERIODOS.find((p) => p.valor === periodo)!;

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

      <div className="mt-8 space-y-6">
        {planos.map((p) => {
          const valor = preco(p, periodo);
          const porMes = valor / info.meses;
          const economia = Math.round((1 - porMes / Number(p.preco_mensal)) * 100);
          return (
            <article
              key={p.id}
              className="grid overflow-hidden rounded-3xl border border-(--linha) bg-white lg:grid-cols-[1.3fr_1fr]"
            >
              <div className="p-7 sm:p-10">
                <h3 className="display text-3xl font-bold">Plano {p.nome}</h3>
                {p.descricao && <p className="mt-2 max-w-prose text-(--tinta-suave)">{p.descricao}</p>}
                <ul className="mt-6 grid gap-x-6 gap-y-3 sm:grid-cols-2">
                  {INCLUSO.map((item) => (
                    <li key={item} className="flex gap-2.5 text-[15px] leading-snug">
                      <Check className="mt-0.5 size-4 shrink-0 text-(--autorizado)" aria-hidden />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-col justify-between gap-6 bg-(--tinta) p-7 text-white sm:p-10">
                <div>
                  <p className="text-sm text-white/70">{info.rotulo}</p>
                  <p className="display mt-1 text-5xl font-bold tabular-nums sm:text-6xl">{moeda(valor)}</p>
                  <p className="mt-1 text-white/70">{info.sufixo}</p>
                  {info.meses > 1 && (
                    <p className="mt-4 text-[15px]">
                      Sai por <strong className="tabular-nums">{moeda(porMes)}</strong> ao mês
                      {economia > 0 && (
                        <>
                          , <span className="rounded bg-(--marca-texto) px-1.5 py-0.5 font-semibold text-(--tinta)">{economia}% a menos</span> que
                          no mensal
                        </>
                      )}
                      .
                    </p>
                  )}
                </div>
                <div>
                  <a
                    href={linkWhatsapp(`Olá! Quero testar o ERP Starter no plano ${p.nome} (${info.rotulo.toLowerCase()}).`)}
                    target="_blank"
                    rel="noopener"
                    className="block rounded-full bg-(--marca-texto) px-6 py-3.5 text-center font-semibold text-(--tinta) transition-colors hover:bg-white"
                  >
                    Começar 14 dias grátis
                  </a>
                  <p className="mt-3 text-center text-sm text-white/70">Você só paga depois do teste, se quiser continuar.</p>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
