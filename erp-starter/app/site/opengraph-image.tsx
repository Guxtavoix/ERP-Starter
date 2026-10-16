import { ImageResponse } from "next/og";
import { MARCA } from "@/lib/marca";

// Imagem que aparece ao compartilhar o link (WhatsApp, redes sociais).
export const alt = `${MARCA}: do pedido à nota fiscal, sem planilha no meio`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagem() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "#0f1e3d",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34, fontWeight: 700 }}>
          <div style={{ width: 56, height: 56, borderRadius: 14, background: "#2450d8" }} />
          {MARCA}
        </div>
        <div style={{ display: "flex", fontSize: 84, fontWeight: 800, lineHeight: 1.02, letterSpacing: -2 }}>
          Do pedido à nota fiscal, sem planilha no meio.
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 20, fontSize: 30, color: "#c9d3e8" }}>
          <div style={{ background: "#ffe14d", color: "#0f1e3d", padding: "8px 18px", borderRadius: 999, fontWeight: 700 }}>
            14 dias grátis
          </div>
          Pedidos, entregas e NF-e para pequenas empresas
        </div>
      </div>
    ),
    size
  );
}
