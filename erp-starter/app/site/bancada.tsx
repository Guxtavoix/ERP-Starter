import { code128C } from "@/lib/fiscal/danfe/code128";

// Ilustração do topo: o caminho de uma venda dentro do sistema, com peças reais da interface.
// Pedido → kanban de entregas → DANFE autorizado (código de barras Code-128C de verdade).

const CHAVE = "41261063094348000105550010000001281000001288";

function CodigoBarras() {
  const larguras = code128C(CHAVE);
  const total = larguras.reduce((t, l) => t + l, 0);
  let x = 0;
  const barras: { x: number; w: number }[] = [];
  larguras.forEach((l, i) => {
    if (i % 2 === 0) barras.push({ x, w: l });
    x += l;
  });
  return (
    <svg viewBox={`0 0 ${total} 40`} preserveAspectRatio="none" className="h-10 w-full" aria-hidden>
      {barras.map((b) => (
        <rect key={b.x} x={b.x} y={0} width={b.w} height={40} fill="currentColor" />
      ))}
    </svg>
  );
}

function CartaoPedido({ className = "" }: { className?: string }) {
  return (
    <div className={`rounded-2xl border border-(--linha) bg-white p-4 shadow-[0_1px_0_var(--linha),0_8px_24px_-12px_rgb(15_30_61/0.25)] ${className}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">Mercado Bom Preço</p>
          <p className="text-sm text-(--tinta-suave) tabular-nums">Pedido #128</p>
        </div>
        <p className="font-semibold whitespace-nowrap tabular-nums">R$ 1.284,50</p>
      </div>
      <ul className="mt-3 space-y-1.5 border-t border-dashed border-(--linha) pt-3 text-sm text-(--tinta-suave)">
        <li className="flex justify-between">
          <span>Farinha de trigo 5 kg</span>
          <span className="tabular-nums">40 un</span>
        </li>
        <li className="flex justify-between">
          <span>Açúcar cristal 1 kg</span>
          <span className="tabular-nums">60 un</span>
        </li>
        <li className="flex justify-between">
          <span>Óleo de soja 900 ml</span>
          <span className="tabular-nums">24 un</span>
        </li>
      </ul>
    </div>
  );
}

export function Bancada() {
  return (
    <div className="relative grid items-start gap-6 md:grid-cols-[1fr_1.3fr_1fr] md:gap-0" role="img" aria-label="Um pedido lançado, organizado no kanban de entregas e faturado como NF-e autorizada">
      {/* 1. Pedido lançado */}
      <figure className="md:pr-5">
        <figcaption className="mb-3 text-[15px] font-semibold">Você lança o pedido</figcaption>
        <CartaoPedido />
      </figure>

      {/* 2. Kanban de entregas */}
      <figure className="relative md:px-5">
        <div className="caminho absolute top-[4.75rem] right-full hidden h-2 w-5 md:block" />
        <figcaption className="mb-3 text-[15px] font-semibold">A equipe vê o que sai hoje</figcaption>
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-white/70 p-2">
          {[
            { titulo: "Hoje", total: "R$ 3.940,00", cartoes: ["Padaria Central", "Lanchonete do Zé"] },
            { titulo: "Amanhã", total: "R$ 2.106,30", cartoes: ["Empório Santa Fé"] },
          ].map((c, i) => (
            <div key={c.titulo} className="space-y-1.5 rounded-xl p-1.5">
              <div className="px-1">
                <p className="text-sm font-semibold">{c.titulo}</p>
                <p className="text-xs text-(--tinta-suave) tabular-nums">{c.total}</p>
              </div>
              {c.cartoes.map((nome) => (
                <div key={nome} className="truncate rounded-lg border border-(--linha) bg-white px-2 py-2 text-[13px]">
                  {nome}
                </div>
              ))}
              {i === 1 && (
                <div className="chega truncate rounded-lg border-2 border-(--carbono) bg-white px-2 py-2 text-[13px] font-semibold">
                  Mercado Bom Preço
                </div>
              )}
            </div>
          ))}
        </div>
        <div className="caminho absolute top-[4.75rem] left-full hidden h-2 w-5 md:block" />
      </figure>

      {/* 3. DANFE saindo da impressora */}
      <figure className="md:pl-5">
        <figcaption className="mb-3 text-[15px] font-semibold">E a nota sai autorizada</figcaption>
        <div className="h-2.5 rounded-full bg-(--tinta)" aria-hidden />
        <div className="imprime mx-2 -mt-1 rounded-b-md border border-t-0 border-(--linha) bg-white px-4 pt-3 pb-4 font-mono text-xs leading-snug shadow-[0_18px_30px_-18px_rgb(15_30_61/0.45)]">
          <div className="flex items-start justify-between gap-2 border-b border-(--tinta) pb-2">
            <div>
              <p className="display text-base font-bold tracking-normal">DANFE</p>
              <p className="text-(--tinta-suave)">Documento auxiliar da NF-e</p>
            </div>
            <p className="text-right text-[11px] whitespace-nowrap tabular-nums">
              Nº 000.000.128
              <br />
              Série 1
            </p>
          </div>
          <div className="py-2 text-(--tinta)">
            <CodigoBarras />
            <p className="mt-1.5 text-[10px] tracking-tight tabular-nums">
              {CHAVE.replace(/(\d{4})/g, "$1 ").trim()}
            </p>
          </div>
          <div className="space-y-0.5 border-t border-dashed border-(--linha) pt-2">
            <p className="flex justify-between">
              <span>Destinatário</span>
              <span>Mercado Bom Preço</span>
            </p>
            <p className="flex justify-between">
              <span>Valor total</span>
              <span className="grifo font-semibold tabular-nums">R$ 1.284,50</span>
            </p>
          </div>
          <div className="mt-5 flex justify-end">
            <p className="carimbo rotate-[-5deg] rounded border-2 border-(--autorizado) px-2 py-0.5 font-sans text-xs font-bold text-(--autorizado)">
              Autorizada pela SEFAZ
            </p>
          </div>
        </div>
      </figure>
    </div>
  );
}
