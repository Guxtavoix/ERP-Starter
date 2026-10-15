# ERP Starter

ERP simples para pequenas empresas: **clientes**, **produtos** e **pedidos**, com painel inicial de vendas.

Stack: Next.js 16 (App Router) · React 19 · Tailwind CSS 4 · shadcn/ui (Base UI) · Supabase (Auth + Postgres).

## Como rodar

1. Instale as dependências:

   ```bash
   npm install
   ```

2. Crie `.env.local` a partir do exemplo e preencha com os dados do seu projeto Supabase
   (Project Settings → API):

   ```bash
   cp .env.example .env.local
   ```

3. Rode em desenvolvimento e acesse http://localhost:3000:

   ```bash
   npm run dev
   ```

## Banco de dados (Supabase)

Tabelas principais (schema `public`):

| Tabela         | Conteúdo                                                        |
| -------------- | --------------------------------------------------------------- |
| `empresas`     | Empresas que usam o sistema                                     |
| `usuarios`     | Perfil de cada login (`auth.users`) com a empresa (`empresa_id`) |
| `clientes`     | Clientes da empresa (PF/PJ, contato e endereço)                 |
| `itens`        | Produtos (preço, unidade, NCM, ativo)                           |
| `pedidos`      | Pedidos (cliente, status, totais, observações)                  |
| `itens_pedido` | Produtos de cada pedido                                         |

As migrations ficam em [`supabase/migrations`](supabase/migrations):

- `20261015_01_base_app.sql`: RPC `criar_pedido` (grava pedido + itens numa transação) e coluna `pedidos.observacoes`.
- `20261015_02_papeis_e_rls.sql`: cadeia de permissões e RLS por papel/empresa.
- `20261015_03_entrega_finalizacao.sql`: data de entrega, RPC `finalizar_pedido` e cadastros restritos aos admins.

## Permissões

| Papel (`usuarios.role`) | Pode                                                                            |
| ----------------------- | ------------------------------------------------------------------------------- |
| `admin_erp`             | Admin master: todas as empresas (troca a "empresa ativa" na sidebar) e todos os usuários |
| `admin_empresa`         | Dados e usuários da própria empresa: cadastra clientes/produtos, altera e cancela pedidos |
| `usuario_comum`         | Tela inicial em kanban; consulta clientes/produtos; cria e finaliza pedidos     |

- O isolamento é garantido no banco (RLS), não só nas telas.
- Logins são criados/alterados pela Edge Function [`gerenciar-usuarios`](supabase/functions/gerenciar-usuarios/index.ts),
  que usa a service role no servidor. Desativar um usuário bloqueia o login no Supabase Auth.
- Para publicar uma nova versão da função: `supabase functions deploy gerenciar-usuarios --no-verify-jwt`
  (ela valida o token de quem chama por conta própria).

## Estrutura

```
app/
  (app)/          páginas autenticadas (layout com sidebar)
  (app)/(empresa)/ páginas que exigem empresa ativa: início, clientes, produtos, pedidos
  (app)/empresas/ e (app)/usuarios/  administração
  login/          tela de login
proxy.ts          protege as rotas (antigo middleware.ts no Next 16)
components/       componentes do app + components/ui (shadcn)
lib/              Supabase, sessão/papéis, formatação/máscaras, tipos, consultas de CEP/CNPJ
supabase/         migrations e Edge Functions
```

## Sessão

- Os cookies de login são de sessão: fechar o navegador encerra o acesso.
- Após 10 minutos sem interação o usuário é deslogado (`components/InactivityHandler.tsx`).
