import { Bricolage_Grotesque } from "next/font/google";
import "./site.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  axes: ["opsz", "wdth"],
});

// Site público: sem login, sem o layout do sistema.
export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <div className={`site ${bricolage.variable} min-h-dvh`}>{children}</div>;
}
