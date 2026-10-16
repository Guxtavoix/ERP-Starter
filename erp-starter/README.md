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
- `20261015_04_fiscal_base.sql`: ambiente da NF-e, certificados, histórico de consultas à SEFAZ e bucket `certificados`.
- `20261015_05_notas_fiscais.sql`: dados fiscais do produto (origem, CSOSN, CEST, GTIN), tabela `notas_fiscais` e `reservar_numero_nfe`.
- `20261015_06_envio_sefaz.sql`: numeração de homologação, recibo/retorno da SEFAZ na nota e `reservar_numero_nfe` por ambiente.
- `20261015_07_eventos_nfe.sql`: tabelas `nfe_eventos` (cancelamento, CC-e) e `nfe_inutilizacoes`.
- `20261016_08_planos_assinaturas.sql`: `planos`, `assinaturas`, `pagamentos_assinatura` e bloqueio por inadimplência.
- `20261016_09_planos_publicos.sql`: planos ativos para o site público (`planos_publicos`).
- `20261016_10_recursos_planos.sql`: recursos por plano (NF-e pela SEFAZ, NFS-e, emissão pelo portal) e trava da NF-e real.
- `20261016_11_precos_planos.sql`: preços do Básico e do Completo.
- `20261016_12_limite_usuarios.sql`: acessos incluídos por plano, licenças extras e trava de limite de usuários.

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

## Planos e assinaturas

Cada empresa tem uma assinatura (plano + periodicidade mensal, trimestral ou anual). A cobrança é manual:
o admin master registra o pagamento na tela **Assinaturas**, e o vencimento é estendido na hora.

| Fase              | Quando                                     | Efeito                                                     |
| ----------------- | ------------------------------------------ | ---------------------------------------------------------- |
| Em dia            | até o vencimento                           | acesso total (admin da empresa é avisado 5 dias antes)     |
| Tolerância        | até `dias_tolerancia` (5) após o vencimento | acesso total, com faixa de aviso                           |
| Somente leitura   | depois, por `dias_somente_leitura` (30)    | consulta e download de XML/DANFE; nada é gravado           |
| Bloqueada         | depois disso, ou suspensa manualmente       | tela "Acesso suspenso"; os dados continuam guardados       |

- Regras no banco (`fase_assinatura`): o RLS esconde os dados da empresa bloqueada e um trigger barra
  gravações fora das fases "em dia"/"tolerância" (vale para telas, RPCs e API). O admin master nunca é bloqueado.
- Pagamento dentro da tolerância mantém o ciclo; depois dela, o novo período começa na data do pagamento.
- Empresa nova começa com 14 dias de teste no primeiro plano ativo.
- **Recursos por plano** (`planos.recursos`): sem `nfe_sefaz` a NF-e real é barrada no banco; a simulação continua liberada.
- **Acessos**: o plano inclui `limite_admins` (1) e `limite_usuarios` (3); acessos a mais são licenças extras na assinatura
  (`admins_extras`, `usuarios_extras`), somadas ao valor por `preco_usuario_extra`. Só logins ativos contam, e o trigger
  `validar_limite_usuarios` vale também para a Edge Function.
- O nome do produto fica em `lib/marca.ts`.

## Fiscal (NF-e) — integração própria com a SEFAZ

Emissão sem intermediários: o sistema fala direto com os webservices da SEFAZ (NF-e 4.00). Começa pelo Paraná.

- **Certificado A1** (`.pfx`/`.p12`) por empresa, enviado na tela Fiscal. Arquivo e senha são cifrados
  (AES-256-GCM, `lib/fiscal/cripto.ts`) e guardados no bucket privado `certificados`; o banco só tem os metadados.
- **TLS mútuo**: a SEFAZ exige o certificado da empresa e se identifica com certificado da ICP-Brasil.
  A raiz ICP-Brasil v10 vem no projeto (`lib/fiscal/icp-brasil.ts`), sem desligar a verificação de TLS.
- **Ambiente**: `empresas.ambiente_nfe` (2 = homologação, 1 = produção). Começa em homologação.
- **Etapa 1 (pronta)**: consulta de status do serviço (`NFeStatusServico4`), com histórico em `sefaz_consultas`.
- **Etapa 2 (em simulação)**: "Faturar NF-e" no pedido finalizado — confere cadastros, monta o XML (leiaute 4.00,
  Simples Nacional/MEI), assina (XMLDSig RSA-SHA1/C14N, `lib/fiscal/nfe/assinatura.ts`), valida nos schemas oficiais
  PL_010 v1.30 (`lib/fiscal/schemas`) e gera protocolo **simulado** (`notas_fiscais.simulacao = true`, sem consumir numeração).
  Sem A1, assina com um certificado de teste. Falta: envio real (`NFeAutorizacao4`), que depende do certificado A1.
- **Etapa 3 (pronta)**: DANFE em PDF (A4 retrato, leiaute do Manual) gerado a partir do XML guardado
  (`lib/fiscal/danfe`): canhoto, código de barras Code-128C da chave (implementação própria, conferida com leitor ZXing),
  quadros fiscais, produtos com várias folhas e marca d'água "SEM VALOR FISCAL" em homologação/simulação.
- **Envio real (homologação)**: "Emitir na SEFAZ" no faturamento (`lib/fiscal/sefaz/autorizacao.ts`): `NFeAutorizacao4`
  síncrono, recibo (`NFeRetAutorizacao4`) quando assíncrono, consulta por chave (`NFeConsultaProtocolo4`) para notas
  pendentes e duplicidade (204). A nota é gravada como "pendente" antes do envio; rejeições reaproveitam o número.
  Homologação tem numeração própria (`empresas.proxima_nfe_homologacao`).
- **Responsável técnico** (`infRespTec`, variáveis `RESP_TEC_*`): o PR exige e confere o CNPJ contra o cadastro do
  emitente na SEFAZ (rejeição 974) — o desenvolvedor precisa estar credenciado (UPD na Receita/PR) e vinculado a cada
  empresa emissora. Com `RESP_TEC_ID_CSRT` + `RESP_TEC_CSRT` (sigiloso) o XML leva `idCSRT` e
  `hashCSRT = Base64(SHA1(CSRT + chave))`, conferido com o exemplo da NT 2018.005.
- **Eventos** (`lib/fiscal/nfe/eventos.ts`): cancelamento (110111) e carta de correção (110110) via
  `NFeRecepcaoEvento4`, e inutilização de numeração via `NFeInutilizacao4`. Validados nos schemas oficiais
  (`envEventoCancNFe`, `envCCe`, `inutNFe`); guardam `procEventoNFe` / `ProcInutNFe`. Nota simulada gera evento simulado;
  nota real, evento real. DANFE de nota cancelada sai com a marca "NF-e CANCELADA".
- Próxima: liberação da produção.

Variável obrigatória: `FISCAL_CHAVE_CRIPTOGRAFIA` (veja `.env.example`) — a mesma no local e na Vercel.
As funções da Vercel rodam em São Paulo (`vercel.json`), perto da SEFAZ e do Supabase.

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
