<div align="center">

# ERP Starter

**Multi-tenant SaaS ERP for small businesses, with direct NF-e (Brazilian e-invoice) integration with SEFAZ**

**ERP SaaS multiempresa para pequenas empresas, com emissão de NF-e integrada direto com a SEFAZ**

[![Live demo](https://img.shields.io/badge/demo-erp--starter-0070f3?style=for-the-badge&logo=vercel)](https://erp-starter-mocha.vercel.app/)

**Demo login / Acesso de demonstração**
`testegithub@teste.com.br` · `teste123`
<sub>Regular user in a fictitious company · Usuário comum numa empresa fictícia</sub>

![Next.js](https://img.shields.io/badge/Next.js_16-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS_4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![shadcn/ui](https://img.shields.io/badge/shadcn%2Fui-000000?style=flat-square&logo=shadcnui&logoColor=white)

[🇺🇸 English](#-english) · [🇧🇷 Português](#-português)

</div>

![Dashboard](docs/screenshots/dashboard.png)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/kanban.png" alt="Delivery Kanban / Kanban de entregas"></td>
    <td width="50%"><img src="docs/screenshots/orders.png" alt="Orders / Pedidos"></td>
  </tr>
  <tr>
    <td align="center"><sub>Delivery Kanban · Kanban de entregas</sub></td>
    <td align="center"><sub>Orders · Pedidos</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/nfe.png" alt="NF-e and SEFAZ connection / NF-e e conexão com a SEFAZ"></td>
    <td width="50%"><img src="docs/screenshots/product.png" alt="Product with tax data / Produto com dados fiscais"></td>
  </tr>
  <tr>
    <td align="center"><sub>SEFAZ connection, A1 certificate and issued NF-e · Conexão com a SEFAZ, certificado A1 e NF-e emitidas</sub></td>
    <td align="center"><sub>Product with NF-e tax data · Produto com dados fiscais da NF-e</sub></td>
  </tr>
</table>

<sub>Personal and company identifiers in the screenshots were blurred. · Dados pessoais e de empresas foram desfocados nas imagens.</sub>

---

## 🇺🇸 English

### About

ERP Starter is a full-stack SaaS that lets small businesses manage customers, products and orders, track deliveries on a Kanban board, and issue **NF-e (Brazil's mandatory electronic invoice)** by talking **directly to the government's SEFAZ web services**, with no third-party invoicing API in between.

It is built as a real multi-tenant product: several companies share one database, each one sees only its own data, and access is controlled by subscription plans with billing phases.

### Features

- **Customers, products and orders**: CRUD with automatic address lookup by ZIP code (ViaCEP) and company data lookup by CNPJ
- **Sales dashboard** and **delivery Kanban** for day-to-day order tracking
- **Multi-tenancy with role-based access**: `admin_erp` (platform owner), `admin_empresa` (company admin) and `usuario_comum` (regular user)
- **Subscriptions and plans**: monthly, quarterly or yearly billing, 14-day free trial, per-plan features and user limits, extra seats, and automatic phases (active → grace period → read-only → blocked)
- **NF-e e-invoicing (layout 4.00)**:
  - XML generation, **XMLDSig signing** and validation against the official XSD schemas
  - Submission to SEFAZ (homologation environment) with **mutual TLS** using the company's A1 digital certificate
  - Events: cancellation, correction letter (CC-e) and number voiding
  - **DANFE PDF** (the printed invoice) generated from the XML, including a hand-written **Code-128C barcode** implementation
- **Public landing page** with plans, SEO, sitemap and Open Graph image
- **Session security**: session-only cookies and automatic logout after 10 minutes of inactivity

### Technical highlights

- **Security enforced in the database, not just the UI.** Tenant isolation and permissions are implemented with PostgreSQL **Row Level Security**. Triggers block writes for companies with overdue subscriptions and enforce per-plan user limits, so the rules hold for every entry point (screens, RPCs and API).
- **Encrypted secrets.** A1 certificates and their passwords are encrypted with **AES-256-GCM** before going into a private storage bucket; the database stores only metadata.
- **No disabled TLS checks.** The ICP-Brasil root certificate ships with the project so SEFAZ connections are fully verified.
- **Transactional business logic in SQL.** Orders and their items are saved atomically through Postgres RPC functions, and invoice numbers are reserved safely per environment.
- **Privileged operations isolated server-side.** User management runs in a Supabase **Edge Function** using the service role, never exposed to the browser.
- **Low latency to Brazilian services.** Vercel functions are pinned to São Paulo (`gru1`), close to SEFAZ and Supabase.
- **Versioned schema.** 12 SQL migrations document how the database evolved, and every feature was developed on its own branch and merged through a pull request.

### Tech stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Actions, Route Handlers) |
| UI | React 19, Tailwind CSS 4, shadcn/ui (Base UI), lucide-react, sonner |
| Language | TypeScript |
| Backend / Database | Supabase: PostgreSQL, Auth, Storage, Edge Functions, RLS |
| Invoicing | node-forge, xml-crypto, xmllint-wasm, pdf-lib |
| Hosting | Vercel |

### Getting started

```bash
git clone https://github.com/Guxtavoix/ERP-Starter.git
cd ERP-Starter/erp-starter
npm install
cp .env.example .env.local   # fill in your Supabase URL/key and the encryption key
npm run dev                  # http://localhost:3000
```

Apply the migrations in [`erp-starter/supabase/migrations`](erp-starter/supabase/migrations) to your Supabase project. The full technical documentation (database tables, permissions, billing rules and the NF-e flow) is in [`erp-starter/README.md`](erp-starter/README.md) (in Portuguese).

### Roadmap

- [ ] NF-e in the production environment
- [ ] Automated tests (Vitest + Playwright) and CI with GitHub Actions
- [ ] NFS-e (service invoices)

---

## 🇧🇷 Português

### Sobre

O ERP Starter é um SaaS full stack para pequenas empresas gerenciarem clientes, produtos e pedidos, acompanharem entregas num Kanban e emitirem **NF-e falando direto com os webservices da SEFAZ**, sem API de terceiros no meio.

Foi construído como um produto multiempresa de verdade: várias empresas compartilham o mesmo banco, cada uma vê só os próprios dados, e o acesso é controlado por planos de assinatura com fases de cobrança.

### Funcionalidades

- **Clientes, produtos e pedidos**: cadastros com busca automática de endereço pelo CEP (ViaCEP) e de dados da empresa pelo CNPJ
- **Painel de vendas** e **Kanban de entregas** para acompanhar os pedidos no dia a dia
- **Multiempresa com permissões por papel**: `admin_erp` (admin master), `admin_empresa` (admin da empresa) e `usuario_comum`
- **Planos e assinaturas**: cobrança mensal, trimestral ou anual, 14 dias de teste, recursos e limite de usuários por plano, licenças extras e fases automáticas (em dia → tolerância → somente leitura → bloqueada)
- **NF-e (leiaute 4.00)**:
  - Geração do XML, **assinatura XMLDSig** e validação nos schemas XSD oficiais
  - Envio à SEFAZ (homologação) com **TLS mútuo** usando o certificado A1 da empresa
  - Eventos: cancelamento, carta de correção (CC-e) e inutilização de numeração
  - **DANFE em PDF** gerado a partir do XML, com **código de barras Code-128C** implementado do zero
- **Site público** com planos, SEO, sitemap e imagem Open Graph
- **Segurança de sessão**: cookies de sessão e logout automático após 10 minutos sem uso

### Destaques técnicos

- **Segurança garantida no banco, não só na tela.** O isolamento entre empresas e as permissões usam **Row Level Security** do PostgreSQL. Triggers barram gravações de empresas inadimplentes e aplicam o limite de usuários do plano, então as regras valem para qualquer entrada (telas, RPCs e API).
- **Segredos criptografados.** O certificado A1 e a senha são cifrados com **AES-256-GCM** antes de ir para um bucket privado; o banco guarda só os metadados.
- **Sem desligar a verificação de TLS.** A raiz ICP-Brasil vem no projeto, então as conexões com a SEFAZ são verificadas por completo.
- **Regras de negócio transacionais em SQL.** Pedido e itens são gravados de forma atômica via funções RPC do Postgres, e a numeração da NF-e é reservada com segurança por ambiente.
- **Operações privilegiadas isoladas no servidor.** A gestão de usuários roda numa **Edge Function** do Supabase com a service role, nunca exposta ao navegador.
- **Baixa latência com serviços brasileiros.** As funções da Vercel rodam em São Paulo (`gru1`), perto da SEFAZ e do Supabase.
- **Schema versionado.** 12 migrations SQL documentam a evolução do banco, e cada funcionalidade foi feita numa branch própria e integrada via pull request.

### Stack

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Actions, Route Handlers) |
| Interface | React 19, Tailwind CSS 4, shadcn/ui (Base UI), lucide-react, sonner |
| Linguagem | TypeScript |
| Back-end / Banco | Supabase: PostgreSQL, Auth, Storage, Edge Functions, RLS |
| Fiscal | node-forge, xml-crypto, xmllint-wasm, pdf-lib |
| Hospedagem | Vercel |

### Como rodar

```bash
git clone https://github.com/Guxtavoix/ERP-Starter.git
cd ERP-Starter/erp-starter
npm install
cp .env.example .env.local   # preencha a URL/chave do Supabase e a chave de criptografia
npm run dev                  # http://localhost:3000
```

Aplique as migrations de [`erp-starter/supabase/migrations`](erp-starter/supabase/migrations) no seu projeto Supabase. A documentação técnica completa (tabelas, permissões, regras de cobrança e fluxo da NF-e) está em [`erp-starter/README.md`](erp-starter/README.md).

### Próximos passos

- [ ] NF-e em ambiente de produção
- [ ] Testes automatizados (Vitest + Playwright) e CI com GitHub Actions
- [ ] NFS-e (nota fiscal de serviço)

---

<div align="center">

Developed by / Desenvolvido por **Gustavo Cardoso** · [GitHub](https://github.com/Guxtavoix)

</div>
