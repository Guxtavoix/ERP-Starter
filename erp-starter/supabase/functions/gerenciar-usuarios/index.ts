// Edge Function: cria e altera usuários respeitando a cadeia de permissões.
//   admin_erp     → qualquer usuário de qualquer empresa (inclusive outros admin_erp)
//   admin_empresa → apenas usuários da própria empresa, com papel admin_empresa ou usuario_comum
//   usuario_comum → sem acesso
// Usa a service role (disponível só no servidor), por isso a criação de logins fica aqui e não no navegador.
// O limite de acessos do plano é conferido no banco (trigger validar_limite_usuarios) ao gravar o perfil.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const PAPEIS = ["admin_erp", "admin_empresa", "usuario_comum"] as const;
type Papel = (typeof PAPEIS)[number];

type Perfil = { id: string; empresa_id: string | null; role: Papel; ativo: boolean };

class Erro extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

function resposta(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });
}

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function perfilDe(id: string): Promise<Perfil | null> {
  const { data } = await admin.from("usuarios").select("id, empresa_id, role, ativo").eq("id", id).maybeSingle();
  return data as Perfil | null;
}

function validarPapel(chamador: Perfil, role: unknown, empresaId: string | null) {
  if (!PAPEIS.includes(role as Papel)) throw new Erro("Papel inválido.");
  if (chamador.role === "admin_empresa") {
    if (role === "admin_erp") throw new Erro("Sem permissão para criar administradores master.", 403);
    if (empresaId !== chamador.empresa_id) throw new Erro("Sem permissão para outra empresa.", 403);
  }
  if (role !== "admin_erp" && !empresaId) throw new Erro("Informe a empresa do usuário.");
}

function validarSenha(senha: unknown) {
  if (typeof senha !== "string" || senha.length < 8) throw new Erro("A senha precisa ter pelo menos 8 caracteres.");
}

async function podeGerenciar(chamador: Perfil, alvoId: string) {
  const alvo = await perfilDe(alvoId);
  if (!alvo) throw new Erro("Usuário não encontrado.", 404);
  if (chamador.role === "admin_empresa" && (alvo.empresa_id !== chamador.empresa_id || alvo.role === "admin_erp")) {
    throw new Erro("Sem permissão para este usuário.", 403);
  }
  return alvo;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return resposta({ error: "Método não permitido." }, 405);

  try {
    // Autentica quem está chamando pelo token da sessão
    const token = req.headers.get("Authorization")?.replace("Bearer ", "");
    if (!token) throw new Erro("Não autenticado.", 401);
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    if (authError || !auth.user) throw new Erro("Sessão inválida.", 401);

    const chamador = await perfilDe(auth.user.id);
    if (!chamador?.ativo || !["admin_erp", "admin_empresa"].includes(chamador.role)) {
      throw new Erro("Sem permissão para gerenciar usuários.", 403);
    }

    const corpo = await req.json();

    switch (corpo.acao) {
      case "criar": {
        const email = String(corpo.email ?? "").trim().toLowerCase();
        const nome = String(corpo.nome ?? "").trim();
        const role = corpo.role as Papel;
        const empresaId = role === "admin_erp" ? null : (corpo.empresa_id ?? null);
        if (!email || !nome) throw new Erro("Informe nome e e-mail.");
        validarSenha(corpo.senha);
        validarPapel(chamador, role, empresaId);

        const { data: criado, error } = await admin.auth.admin.createUser({
          email,
          password: corpo.senha,
          email_confirm: true,
          user_metadata: { nome },
        });
        if (error) {
          throw new Erro(error.message.includes("already") ? "Já existe um login com este e-mail." : error.message);
        }

        const { error: perfilError } = await admin
          .from("usuarios")
          .insert({ id: criado.user.id, email, nome, role, empresa_id: empresaId, ativo: true });
        if (perfilError) {
          await admin.auth.admin.deleteUser(criado.user.id);
          throw new Erro(perfilError.message);
        }
        return resposta({ id: criado.user.id });
      }

      case "atualizar": {
        const alvo = await podeGerenciar(chamador, corpo.id);
        const proprio = alvo.id === chamador.id;
        const mudancas: Record<string, unknown> = {};

        if (typeof corpo.nome === "string" && corpo.nome.trim()) mudancas.nome = corpo.nome.trim();

        if (corpo.role !== undefined || corpo.empresa_id !== undefined) {
          const role = (corpo.role ?? alvo.role) as Papel;
          const empresaId = role === "admin_erp" ? null : (corpo.empresa_id ?? alvo.empresa_id);
          if (proprio && (role !== alvo.role || empresaId !== alvo.empresa_id)) {
            throw new Erro("Você não pode alterar o próprio papel ou empresa.");
          }
          validarPapel(chamador, role, empresaId);
          mudancas.role = role;
          mudancas.empresa_id = empresaId;
        }

        const mudaAtivo = typeof corpo.ativo === "boolean" && corpo.ativo !== alvo.ativo;
        if (mudaAtivo) {
          if (proprio) throw new Erro("Você não pode desativar o próprio login.");
          mudancas.ativo = corpo.ativo;
        }

        // Primeiro o perfil: é nele que o banco confere o limite de acessos do plano.
        if (Object.keys(mudancas).length) {
          const { error } = await admin.from("usuarios").update(mudancas).eq("id", alvo.id);
          if (error) throw new Erro(error.message);
        }

        // Desativado = login bloqueado no Auth (ban) + flag na tabela
        if (mudaAtivo) {
          const { error } = await admin.auth.admin.updateUserById(alvo.id, {
            ban_duration: corpo.ativo ? "none" : "876000h",
          });
          if (error) {
            await admin.from("usuarios").update({ ativo: alvo.ativo }).eq("id", alvo.id);
            throw new Erro(error.message);
          }
        }
        return resposta({ ok: true });
      }

      case "redefinir_senha": {
        const alvo = await podeGerenciar(chamador, corpo.id);
        validarSenha(corpo.senha);
        const { error } = await admin.auth.admin.updateUserById(alvo.id, { password: corpo.senha });
        if (error) throw new Erro(error.message);
        return resposta({ ok: true });
      }

      default:
        throw new Erro("Ação desconhecida.");
    }
  } catch (e) {
    const status = e instanceof Erro ? e.status : 500;
    return resposta({ error: e instanceof Error ? e.message : "Erro inesperado." }, status);
  }
});
