import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

// No Next.js 16 o antigo "middleware" passou a se chamar "proxy".

// Abertas sem login: site público e arquivos para buscadores.
const ROTAS_PUBLICAS = ["/site", "/robots.txt", "/sitemap.xml"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));

          response = NextResponse.next({ request });

          // Cookies de sessão (sem maxAge/expires): fechar o navegador encerra o login.
          cookiesToSet.forEach(({ name, value, options }) => {
            const sessionOptions = { ...options };
            delete sessionOptions.maxAge;
            delete sessionOptions.expires;

            response.cookies.set(name, value, sessionOptions);
          });
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const url = request.nextUrl.clone();
  const isLoginPage = url.pathname === "/login";

  // Site público: visitante na raiz vê a página de apresentação (o logado vê o sistema).
  if (!user && url.pathname === "/") {
    url.pathname = "/site";
    return NextResponse.rewrite(url);
  }
  if (ROTAS_PUBLICAS.some((r) => url.pathname === r || url.pathname.startsWith(`${r}/`))) {
    return response;
  }

  if (!user && !isLoginPage) {
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  if (user && isLoginPage) {
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Executa em todas as rotas, exceto arquivos estáticos e imagens
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
