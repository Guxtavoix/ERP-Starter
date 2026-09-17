import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

export async function middleware(request: NextRequest) {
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
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          
          response = NextResponse.next({ request });
          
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

  // 1. Obtém o usuário logado
  const { data: { user } } = await supabase.auth.getUser();

  const url = request.nextUrl.clone();
  const isLoginPage = url.pathname === "/login";

  // 2. SE NÃO ESTIVER LOGADO e tentar acessar qualquer página que NÃO seja /login:
  // Redireciona imediatamente para /login
  if (!user && !isLoginPage) {
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  // 3. SE JÁ ESTIVER LOGADO e tentar acessar a página de /login:
  // Redireciona para a página principal (ou dashboard)
  if (user && isLoginPage) {
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  // Executa o middleware em todas as rotas, exceto arquivos estáticos e imagens
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};