import { ChevronDown, ExternalLink } from "lucide-react";

// Passo a passo para quem nunca tirou um certificado digital. Aberto quando a empresa ainda não tem certificado.
const PASSOS: { titulo: string; texto: React.ReactNode }[] = [
  {
    titulo: "Escolha o tipo certo: e-CNPJ A1",
    texto: (
      <>
        O <strong>A1</strong> é um arquivo no computador e vale 1 ano. Não serve o <strong>A3</strong> (cartão ou token USB) nem o
        e-CPF: precisa ser o certificado da empresa (e-CNPJ), inclusive para MEI.
      </>
    ),
  },
  {
    titulo: "Compre numa certificadora",
    texto: (
      <>
        Qualquer certificadora credenciada na ICP-Brasil serve (Serasa Experian, Certisign, Valid, Soluti, Safeweb, entre
        outras). Muitos contadores também vendem. Compare preço e veja se a validação pode ser por videoconferência.
      </>
    ),
  },
  {
    titulo: "Faça a validação",
    texto: (
      <>
        Por vídeo ou presencial, com o responsável pela empresa. Tenha em mãos documento com foto (RG ou CNH), o CNPJ e o
        documento de abertura: o CCMEI para MEI ou o contrato social para as demais empresas.
      </>
    ),
  },
  {
    titulo: "Baixe o certificado como arquivo .pfx",
    texto: (
      <>
        Depois da validação, a certificadora manda um link para baixar. Salve como arquivo <strong>.pfx</strong> (ou .p12) e
        crie uma senha. Anote a senha: sem ela o arquivo não funciona e ninguém consegue recuperá-la. Se o certificado foi
        instalado direto no Windows, exporte em “Gerenciar certificados de usuário” → Pessoal → Exportar, marcando “Sim,
        exportar a chave privada”.
      </>
    ),
  },
  {
    titulo: "Envie aqui",
    texto: (
      <>
        Escolha o arquivo, digite a senha e clique em Enviar certificado. O sistema confere se o certificado é do mesmo CNPJ
        da empresa e mostra até quando ele vale. Faltando 30 dias, aparece o aviso para renovar.
      </>
    ),
  },
];

export function GuiaCertificadoA1({ aberto }: { aberto: boolean }) {
  return (
    <details open={aberto} className="group rounded-xl border bg-muted/40 text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 font-medium [&::-webkit-details-marker]:hidden">
        Ainda não tem certificado? Veja como tirar
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <ol className="space-y-3 border-t px-3 pt-3 pb-3.5">
        {PASSOS.map((p, i) => (
          <li key={p.titulo} className="flex gap-3">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums">
              {i + 1}
            </span>
            <div>
              <p className="font-medium">{p.titulo}</p>
              <p className="mt-0.5 leading-relaxed text-muted-foreground">{p.texto}</p>
            </div>
          </li>
        ))}
        <li className="pl-9 text-xs text-muted-foreground">
          Nunca mande o arquivo ou a senha por e-mail ou WhatsApp. Aqui eles ficam guardados criptografados.{" "}
          <a
            href="https://www.gov.br/iti/pt-br/assuntos/certificado-digital"
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
          >
            O que é certificado digital (ITI) <ExternalLink className="size-3" />
          </a>
        </li>
      </ol>
    </details>
  );
}
