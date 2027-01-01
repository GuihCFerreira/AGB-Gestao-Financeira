# AGB Finance

Plataforma de gestão financeira pessoal. Você registra receitas, despesas e investimentos, acompanha o mês num dashboard e gera relatórios com dicas personalizadas por IA. Todas as funcionalidades são liberadas para qualquer conta.

## Estrutura

| Pasta             | O que é                                                                 |
| ----------------- | ----------------------------------------------------------------------- |
| `apps/web`        | Frontend em Next.js 15 (App Router), React 19, Tailwind CSS e shadcn/ui |
| `apps/api`        | API REST em Fastify 5, com Prisma e PostgreSQL                          |
| `packages/shared` | Tipos, validações (Zod) e regras de data usados pelos dois lados        |

O monorepo usa pnpm workspaces e Turborepo.

## Como rodar localmente

Pré-requisitos: Node.js 22.9 ou superior, pnpm 11, Docker e uma aplicação no [Clerk](https://dashboard.clerk.com).

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Preencha as chaves do Clerk nos dois arquivos `.env` e continue:

```bash
pnpm db:up
pnpm db:migrate
pnpm dev
```

O frontend abre em [http://localhost:3001](http://localhost:3001) e a API em [http://localhost:3333](http://localhost:3333). O PostgreSQL usa a porta 5433.

## Autenticação

O login usa o Clerk. O botão da tela inicial (`/login`) leva para `/sign-in`, com entrada pelo Google ou por e-mail.

1. O Clerk cria a sessão no navegador.
2. O servidor do Next lê a sessão e chama a API com `Authorization: Bearer <token>`. O navegador não fala direto com a API.
3. A API confere a assinatura, a validade e a origem do token (`WEB_ORIGINS`) e usa o ID do usuário para filtrar todos os dados.

Para habilitar o Google, abra **SSO connections** no painel do Clerk e adicione a conexão do Google. Em desenvolvimento, o Clerk fornece credenciais compartilhadas. Em produção, é preciso cadastrar um OAuth Client próprio do [Google Cloud](https://console.cloud.google.com/apis/credentials).

## Variáveis de ambiente

As duas aplicações conferem as variáveis ao iniciar e não sobem se faltar alguma obrigatória.

### `apps/api/.env`

| Variável                       | Obrigatória | Descrição                                                                                      |
| ------------------------------ | ----------- | ---------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                 | Sim         | URL de conexão do PostgreSQL                                                                   |
| `CLERK_SECRET_KEY`             | Sim         | Chave secreta do Clerk                                                                         |
| `CLERK_JWT_KEY`                | Não         | Chave pública (PEM) do Clerk. Com ela, a API valida tokens sem acessar a rede                  |
| `CLERK_WEBHOOK_SIGNING_SECRET` | Não         | Segredo do webhook, necessário para apagar os dados de quem exclui a conta                     |
| `WEB_ORIGINS`                  | Não         | Origens do frontend aceitas nos tokens, separadas por vírgula. Padrão: `http://localhost:3001` |
| `OPENROUTER_API_KEY`           | Não         | Chave do OpenRouter, usada só na API. Sem ela, o relatório de IA é um exemplo fictício         |
| `HOST`                         | Não         | Padrão: `localhost`. Use `0.0.0.0` em contêineres                                              |
| `PORT`                         | Não         | Padrão: `3333`                                                                                 |

### `apps/web/.env`

| Variável                            | Obrigatória | Descrição                                               |
| ----------------------------------- | ----------- | ------------------------------------------------------- |
| `API_URL`                           | Sim         | Endereço da API                                         |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Sim         | Chave pública do Clerk                                  |
| `CLERK_SECRET_KEY`                  | Sim         | Chave secreta do Clerk, da mesma aplicação usada na API |

## Rotas da API

Todas exigem login, menos `/health` e o webhook, que é validado por assinatura.

| Método | Rota                                                    | O que faz                                               |
| ------ | ------------------------------------------------------- | ------------------------------------------------------- |
| GET    | `/health`                                               | Informa se a API está no ar                             |
| GET    | `/transactions`                                         | Lista as transações                                     |
| POST   | `/transactions`                                         | Cria uma transação                                      |
| PUT    | `/transactions/:id`                                     | Atualiza uma transação                                  |
| POST   | `/transactions/:id/settle`                              | Marca como paga                                         |
| DELETE | `/transactions/:id`                                     | Exclui uma transação                                    |
| GET    | `/categories`                                           | Lista as categorias, com o uso de cada uma              |
| POST   | `/categories`                                           | Cria uma categoria                                      |
| PUT    | `/categories/:id`                                       | Muda o nome de uma categoria                            |
| DELETE | `/categories/:id`                                       | Exclui uma categoria sem uso                            |
| GET    | `/dashboard?year=AAAA&month=MM`                         | Resumo do mês                                           |
| GET    | `/subscriptions`                                        | Lista as assinaturas                                    |
| POST   | `/subscriptions`                                        | Cria uma assinatura e o lançamento do mês               |
| PUT    | `/subscriptions/:id`                                    | Atualiza uma assinatura, nos meses do `scope`           |
| POST   | `/subscriptions/:id/cancel`                             | Cancela uma assinatura, a partir do `scope`             |
| GET    | `/credit-cards`                                         | Lista os cartões, do último acessado ao mais antigo     |
| POST   | `/credit-cards`                                         | Cria um cartão                                          |
| PUT    | `/credit-cards/:id`                                     | Atualiza um cartão                                      |
| DELETE | `/credit-cards/:id`                                     | Exclui um cartão sem lançamentos                        |
| GET    | `/credit-cards/:id/invoices/:month`                     | Fatura que vence no mês (`AAAA-MM`)                     |
| POST   | `/credit-cards/:id/invoices/:month/payments`            | Registra um pagamento total ou parcial da fatura        |
| DELETE | `/credit-cards/:id/invoices/:month/payments/:paymentId` | Desfaz um pagamento                                     |
| POST   | `/purchases`                                            | Cria uma compra no cartão, à vista ou parcelada         |
| PUT    | `/purchases/:id`                                        | Atualiza uma compra, nas parcelas do `scope`            |
| DELETE | `/purchases/:id?scope=`                                 | Exclui as parcelas do `scope`                           |
| GET    | `/receivables`                                          | Lista as contas a receber                               |
| GET    | `/receivables/expenses`                                 | Lista as despesas que ainda podem ser vinculadas        |
| GET    | `/receivables/:id`                                      | Detalha uma conta a receber                             |
| POST   | `/receivables`                                          | Cria uma conta a receber                                |
| PUT    | `/receivables/:id`                                      | Atualiza uma conta e as pessoas pendentes               |
| DELETE | `/receivables/:id`                                      | Exclui uma conta sem valores lançados                   |
| DELETE | `/receivables/:id/people/:personId`                     | Remove uma pessoa pendente                              |
| POST   | `/receivables/:id/people/:personId/payment`             | Marca uma pessoa como paga e, se pedido, já lança       |
| DELETE | `/receivables/:id/people/:personId/payment`             | Desmarca um pagamento ainda não lançado                 |
| POST   | `/receivables/:id/deposits`                             | Lança os valores pagos, em um depósito ou um por pessoa |
| DELETE | `/receivables/:id/deposits/:depositId`                  | Desfaz um depósito                                      |
| GET    | `/piggy-banks`                                          | Lista os cofrinhos, inclusive arquivados                |
| GET    | `/piggy-banks/summary`                                  | Totais guardados e investimentos sem cofrinho           |
| GET    | `/piggy-banks/:id`                                      | Detalha um cofrinho, com o histórico                    |
| POST   | `/piggy-banks`                                          | Cria um cofrinho                                        |
| PUT    | `/piggy-banks/:id`                                      | Atualiza nome, meta e data final                        |
| DELETE | `/piggy-banks/:id`                                      | Exclui um cofrinho sem saques                           |
| POST   | `/piggy-banks/:id/archive`                              | Arquiva (ou `/unarchive`, para desarquivar)             |
| POST   | `/piggy-banks/:id/deposits`                             | Deposita, criando um investimento                       |
| POST   | `/piggy-banks/:id/withdrawals`                          | Saca, criando um depósito                               |
| PUT    | `/transactions/:id/piggy-bank`                          | Move um investimento para um cofrinho                   |
| POST   | `/piggy-banks/:id/plans`                                | Gera os planos mensais, com ou sem IA                   |
| POST   | `/piggy-banks/:id/plans/:planId/choice`                 | Escolhe um dos últimos planos gerados                   |
| DELETE | `/piggy-banks/:id/plan`                                 | Exclui o plano ativo                                    |
| POST   | `/piggy-banks/:id/plan/months`                          | Confirma o próximo mês do plano, lançando o depósito    |
| DELETE | `/piggy-banks/:id/plan/months/:entryId`                 | Desfaz um mês confirmado com R$ 0,00                    |
| GET    | `/ai-reports/quota`                                     | Quantos relatórios de IA restam e quando a cota volta   |
| POST   | `/ai-reports`                                           | Gera o relatório de IA do mês                           |
| POST   | `/webhooks/clerk`                                       | Recebe o evento `user.deleted` do Clerk                 |

## Categorias

Cada pessoa tem a própria lista. As onze iniciais são criadas na primeira requisição autenticada, e depois todas podem mudar de nome. Só dá para excluir uma categoria sem lançamentos nem assinaturas.

O campo `role` marca as que o sistema usa por conta própria. `DEFAULT` (Outros) já vem escolhida nos formulários e, se for excluída, eles abrem sem nenhuma. `REIMBURSEMENT` (Reembolso) só vale para depósitos e não pode ser excluída, porque as contas a receber a usam nos lançamentos. `PIGGY_BANK` (Cofrinho) entra nos depósitos e saques dos cofrinhos, não vale para despesas e também não pode ser excluída.

## Cofrinhos

Um cofrinho agrupa investimentos, com ou sem meta, e as regras ficam em `packages/shared/src/piggy-bank.ts`. Não há cópias: o campo `piggyBankId` da transação faz a ligação. Em um investimento, ele é um depósito no cofrinho, e em um depósito, um saque. Todos os totais saem dos lançamentos, então uma mudança feita em `/transactions` aparece no cofrinho, e vice-versa.

O disponível é o total depositado menos os saques, e nenhuma mudança pode deixá-lo negativo. A meta conta só o que foi depositado, então um saque não reduz a porcentagem. O saque soma no saldo real e na receita do mês, sem reduzir o investido.

Excluir um cofrinho deixa os investimentos dele sem nenhum. Depois do primeiro saque, ele só pode ser arquivado. Arquivado, não recebe depósitos nem saques, mas continua no total guardado. Investimentos não podem ter data futura.

### Plano mensal

Um cofrinho com meta pode ter um plano, que divide entre os meses o que falta depositar. Cada geração traz até três modelos (igual, crescente gradual e crescente com patamar), e um só fica ativo, em `activePlanId`. Os outros ficam para consulta. Um plano não é editado: com um ativo, a meta e a data final ficam travadas até ele ser excluído.

As regras de cada modelo ficam em `packages/shared/src/piggy-bank-plan.ts`, com os valores em centavos inteiros. Tudo o que a IA responde passa por `getPlanProblem`. Os planos certos ficam, e só os que faltam são pedidos ao modelo reserva. O que ainda faltar é calculado por `calculatePlan`, sem os textos. O cálculo entra direto, sem chamar a IA, se não houver `OPENROUTER_API_KEY` ou se a cota acabar. São três gerações com IA por semana para cada pessoa, contadas em `AiPlanGeneration`, e uma que não aproveitou nada da IA não conta. Para a IA vão só o valor, os meses, o teto e os modelos.

Com o plano ativo, cada depósito gera um `PiggyBankPlanEntry`: a confirmação de um mês ou, se foi feito fora do plano, um extra. Extras, faltas e os novos valores dos meses não ficam salvos. `getPlanProgress`, em `packages/shared/src/piggy-bank-progress.ts`, refaz tudo a partir desses movimentos, na ordem em que foram registrados, e por isso editar ou excluir um depósito basta para recalcular o plano. Enquanto a meta não é alcançada, esta conta sempre fecha:

```text
guardado + meses pendentes + valor em aberto − extras disponíveis = meta
```

## Inteligência artificial

As chamadas passam pelo [OpenRouter](https://openrouter.ai), com o pacote `openai`, em `apps/api/src/lib/assistant.ts`. Cada uso tem um modelo principal e um reserva, os dois com esforço de raciocínio `low`:

| Uso                | Principal                    | Reserva                      | Se os dois falharem                  |
| ------------------ | ---------------------------- | ---------------------------- | ------------------------------------ |
| Relatório de IA    | `openai/gpt-6-luna`          | `anthropic/claude-haiku-5.5` | Aviso com a hora para tentar de novo |
| Planos do cofrinho | `anthropic/claude-haiku-5.5` | `openai/gpt-6-luna`          | Cálculo por código                   |

`askWithFallback` faz a troca, com no máximo uma chamada de até 45 segundos para cada modelo. Contam como falha um erro, o tempo esgotado e uma resposta vazia, e nos planos também um JSON inválido ou um plano reprovado. Com a chave recusada (erro 401), o reserva não é chamado e o relatório pede para conferir a configuração.

O log recebe só o modelo, o status, o motivo e o reserva acionado (`fallback`), porque o erro original pode repetir as transações enviadas.

## Relatório de IA

Cada pessoa pode gerar um relatório por dia e, se não gostar, pedir até mais dois. O primeiro abre um ciclo de 24h, gravado em `cycleStartedAt`, e a cota volta inteira quando ele acaba, sem depender da hora dos outros. Se a geração falhar, o uso é devolvido. Com a cota esgotada, a tela mostra o último relatório gerado, que fica salvo com o mês analisado. O limite fica em `packages/shared/src/ai-report.ts`.

Quando os dois modelos falham, a pessoa precisa esperar para tentar de novo: 1 hora depois da primeira falha, 6 horas na segunda e 24 horas na terceira, sempre contadas da primeira. Um prazo que já passou é pulado, e depois da tabela a espera é de 24 horas a partir da última falha. Ela fica em `AiReportFailure`, uma linha por pessoa, que é apagada quando um relatório é gerado.

## Saldos

Depósitos e investimentos entram no saldo real na própria data, sem precisar ser marcados. Uma despesa fica em aberto até ser marcada como paga, e não dá para desfazer. No formulário, ela já vem marcada, a não ser que a data seja futura. O campo `settledOn` guarda o dia em que a transação entrou no saldo real. Itens do cartão não usam esse campo: neles, vale o pagamento da fatura.

- **Saldo real:** depósitos menos investimentos e despesas pagas, incluindo os pagamentos de faturas.
- **Saldo previsto:** saldo real menos as despesas em aberto, até o fim do mês exibido. Inclui as previsões das assinaturas e as contas a receber ainda não lançadas, que não têm data e por isso valem para qualquer mês.

Os dois somam desde o início, então a sobra ou a falta de um mês passa para o seguinte. Já os totais e o gasto por categoria são só do mês, e o cartão conta no mês em que a fatura vence.

## Assinaturas

Uma assinatura é a regra de uma conta mensal. Cada assinatura ativa gera um lançamento por mês, criado na primeira requisição autenticada do mês, sem agendador. Se o app ficar meses sem ser aberto, os lançamentos que faltam são criados na volta, menos nas assinaturas no cartão: faturas que já fecharam não recebem lançamentos novos. Os meses futuros aparecem no dashboard só como previsão, sem gravar nada.

O campo `endDate` é opcional e guarda o último dia em que pode haver cobrança. Depois dele, a assinatura aparece como encerrada e não gera mais lançamentos.

Ao editar ou cancelar, o `scope` define os meses atingidos: `CURRENT`, `CURRENT_AND_NEXT` ou `NEXT`. O cancelamento não aceita `CURRENT`. Lançamentos travados (já pagos, ou em fatura fechada ou totalmente paga) só aceitam `NEXT`. Nas assinaturas no cartão, o mês atual é o da fatura aberta.

## Cartões de crédito

A fatura não fica gravada: ela é identificada pelo cartão e pelo mês do vencimento, e as regras ficam em `packages/shared/src/credit-card.ts`. Uma compra no dia do fechamento ou depois vai para a fatura seguinte. Se o dia do vencimento não for maior que o do fechamento, a fatura vence no mês seguinte ao que fecha.

Cada parcela é uma transação, em faturas consecutivas. Ao editar ou excluir uma compra, o `scope` é `ALL` (todas) ou `NEXT` (só depois da fatura aberta). Parcelas de faturas travadas nunca mudam. Os itens do cartão aparecem em `/transactions`, mas só são alterados pelas rotas de compras e assinaturas.

Uma fatura aceita vários pagamentos parciais, até o saldo em aberto, e só depois que abre. Ela fica travada quando fecha ou quando é totalmente paga. Se uma fatura paga ainda não fechou, uma despesa nova entra nela e a diferença volta a ficar em aberto. Com pagamento parcial, as edições continuam valendo, desde que o total não fique menor que o valor já pago.

## Contas a receber

Uma conta a receber divide um valor que você pagou com outras pessoas. As regras ficam em `packages/shared/src/receivable.ts`. Na divisão igual, o valor por pessoa é arredondado para cima em múltiplos de R$ 0,05, e a soma pode passar do total em até R$ 0,25. A sua parte é sempre o que sobra do total. Ela é opcional: com `includesMe` falso, os outros devolvem o valor inteiro, e a soma pode passar um pouco do total para todos pagarem o mesmo.

Marcar alguém como pago não muda o saldo real: isso só acontece no lançamento, que cria um depósito de reembolso. Cada pessoa aponta para um único depósito, então o mesmo valor nunca é lançado duas vezes. Esses depósitos aparecem em `/transactions`, mas só mudam pelas rotas da conta.

A conta pode ter uma despesa vinculada, e aí o total vem dela. No gasto por categoria, essa despesa conta só pela sua parte, repartida entre as parcelas se houver. A despesa e a fatura continuam com o valor cheio. Uma despesa vinculada não pode ser excluída. Se o total dela mudar, as rotas de transações, compras e assinaturas respondem 409 com `receivableImpact`, que mostra o efeito de cada opção. Para salvar, repita a requisição com `?receivableUpdate=RECALCULATE` (divide o novo total entre os pendentes) ou `KEEP` (a diferença fica na sua parte).

No dashboard, cada fatura é um item por pagamento e um único com o que falta pagar. O gasto por categoria sai das despesas da fatura, nunca dos pagamentos.

## Scripts

| Comando                        | O que faz                                                           |
| ------------------------------ | ------------------------------------------------------------------- |
| `pnpm dev`                     | Inicia o frontend e a API em modo de desenvolvimento                |
| `pnpm build`                   | Gera o build das duas aplicações                                    |
| `pnpm start`                   | Inicia os builds de produção                                        |
| `pnpm test`                    | Roda os testes. Os da API usam um banco separado, `finance_ai_test` |
| `pnpm lint` / `pnpm typecheck` | Conferem o código e os tipos                                        |
| `pnpm format`                  | Formata o código com o Prettier                                     |
| `pnpm db:up` / `pnpm db:down`  | Liga e desliga o PostgreSQL local                                   |
| `pnpm db:migrate`              | Aplica as migrations                                                |
| `pnpm db:studio`               | Abre o Prisma Studio                                                |

Para criar uma migration depois de mudar o schema, rode `pnpm --filter @agb-finance/api db:migrate:dev`.
