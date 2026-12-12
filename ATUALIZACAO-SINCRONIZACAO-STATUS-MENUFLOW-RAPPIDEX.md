# Sincronização de status Menu Flow ↔ Rappidex

Bases: Menu-Flow-RC6.1-integracao-Rappidex-localizacao.zip e Rappidex-integracao-Menu-Flow.zip.

## Mudanças

- Após persistir alteração de status, atribuição ou troca de entregador, liberação ou cancelamento, o Rappidex agenda envio imediato ao Menu Flow. A fila persistida continua com retentativa a cada 60 segundos. Não é uma fila de todos os eventos históricos: envia o estado corrente; em falhas ou mudanças muito rápidas estados intermediários podem não aparecer.
- Confirmação de envio condicionada ao snapshot (status, data de atualização e entregador) para não limpar a pendência de uma atualização mais recente. Origem Menu Flow obrigatória. URL de callback remove um sufixo /api indevido (backend Menu Flow não usa esse prefixo). Redirecionamentos são rejeitados.
- Resposta de criação/liberação não pode sobrescrever o status mais recente recebido por callback. Uma entrega não localizada permanece pendente. Cancelamento recebido limpa flags de liberação/cancelamento.
- No acompanhamento público, consulta sem cache a cada 5s enquanto a página está visível e ao voltar à aba; clientes autenticados também usam o canal de eventos existente. Respostas antigas não substituem dados mais recentes. Painel da loja recebe os eventos existentes e mantém consulta de segurança. Exibe aguardando motoboy quando o pedido está pronto e a entrega livre.
- Campo Bebida de pedidos Menu Flow exibe “Confirmar bebida com o estabelecimento” no card, edição e relatórios. iFood e entregas manuais preservados.
- Pedidos integrados não podem retroceder status nem reabrir após conclusão/cancelamento, alinhando o Rappidex à validação já existente do Menu Flow. Cancelamento Menu Flow não tenta estornar crédito iFood (não houve consumo).

## Implantação

Atualizar backend e frontend dos dois sistemas (Heroku e Vercel). Não há dependências, variáveis novas ou migrações adicionais. Manter a configuração de integração existente, segredos iguais e URLs de backends. No Rappidex MENUFLOW_API_URL aponta ao backend Menu Flow; no Menu Flow RAPPIDEX_API_URL aponta ao backend Rappidex. Não publicar segredos.

Homologar em estabelecimento de teste: aceitar, marcar pronto, atribuir, chegar ao estabelecimento, coletar, chegar ao destino e finalizar. Conferir loja e link público a cada etapa. Em outro pedido, cancelar pelo Rappidex e conferir o Menu Flow. Confirmar o aviso de bebida e testar iFood e pedido manual. Para falhas, conferir logs e campos menuFlowSyncPending/menuFlowSyncError. Divergências históricas existentes que não estão marcadas como pendentes não foram migradas automaticamente.

## Testes realmente executados

7 testes novos de callback/concorrência no Menu Flow, 10 novos de sincronização no Rappidex, 9 testes anteriores de integração e 8 anteriores do iFood: 34 aprovados, zero falhas nesses testes selecionados. Testes offline com serviços e dependências simulados. 494 fontes TS/TSX passaram na verificação sintática via transpileModule. Isso não é typecheck, build completo ou homologação real. Não foi realizada conexão com os bancos ou servidores de produção. Não foi executada a suíte completa.

Comandos (com TypeScript instalado):
- Menu Flow: `cd Menu-Flow-backend && node --test test/rappidex-status-sync.offline.cjs`
- Rappidex: `cd rappidexexpress-back && node --test scripts/qa-menuflow-status-sync.cjs && node scripts/qa-menuflow-integration.cjs && node scripts/qa-ifood-logistics-hotfix.cjs`

Rollback: restaurar os dois ZIPs de base e reimplantar. Fazer backup antes da implantação. Não renumerar nem apagar pedidos.

## Arquivos modificados

- `rappidex-express-main-main/rappidexexpress-back/scripts/qa-ifood-logistics-hotfix.cjs`
- `rappidex-express-main-main/rappidexexpress-back/src/menuflow-integration/menuflow-status-sync.service.ts`
- `rappidex-express-main-main/rappidexexpress-back/src/menuflow-integration/menuflow-integration.service.ts`
- `rappidex-express-main-main/rappidexexpress-back/src/menuflow-integration/menuflow-integration.module.ts`
- `rappidex-express-main-main/rappidexexpress-back/src/delivery/delivery.module.ts`
- `rappidex-express-main-main/rappidexexpress-back/src/delivery/delivery.service.ts`
- `rappidex-express-main-main/rappidexexpress-front/src/pages/EditDelivery/index.tsx`
- `rappidex-express-main-main/rappidexexpress-front/src/pages/Dashboard/index.tsx`
- `rappidex-express-main-main/rappidexexpress-front/src/pages/Reports/index.tsx`
- `rappidex-express-main-main/rappidexexpress-back/scripts/qa-menuflow-status-sync.cjs`

## Pedidos do iFood aceitos pelo PDV do Menu Flow

A loja pode continuar usando o Gestor do iFood. A preferência de tempo de preparo da Rappidex permanece para os pedidos aceitos no Gestor. O nome cadastrado para a loja não determina quem aceitou.

1. Habilite iFood e Menu Flow na mesma empresa e confira o UUID do merchant e o ID do restaurante. Mantenha `MENUFLOW_API_URL` e `MENUFLOW_INTEGRATION_SECRET` na Rappidex e `RAPPIDEX_API_URL` e `RAPPIDEX_INTEGRATION_SECRET` no Menu Flow. Os segredos precisam coincidir.
2. Para uma entrega própria aceita pelo PDV, o Logistics importa uma corrida em **Aguardando liberação**. Se a preferência **Sem tempo de preparo** estiver ligada, a Rappidex consulta `POST /integrations/rappidex/ifood/origin` no Menu Flow. Se a origem estiver indisponível ou o aceite não estiver confirmado, prevalece o padrão da loja e a corrida pode ir direto para **Livres**. Para sempre aguardar nessa loja, inclusive no Gestor, desligue a preferência.
3. O Menu Flow chama `POST /api/integrations/menuflow/ifood/sync` com autenticação entre servidores. A ação `STATUS` consulta somente a corrida vinculada. O PDV envia `READY` após aceite e aviso de pronto pelo Menu Flow e confirmação de pronto pelo iFood. Apenas uma corrida ativa, em espera e sem atribuição pode passar a **Livres**. O processo preserva a origem, o vínculo e o crédito da importação.
4. A loja e o administrador acompanham o status da entrega no cartão iFood em consultas periódicas. Retiradas e entregas do próprio iFood ficam fora da liberação. Cardápio e IA do WhatsApp mantêm o envio de status já existente.

Para validar em ambiente de teste, compare dois pedidos do mesmo merchant, um aceito pelo Gestor e outro aceito pelo Menu Flow. Marque o segundo como pronto no PDV e confira apenas uma liberação e um crédito por importação. Atribua, colete e finalize na Rappidex e confira o cartão do Menu Flow a cada etapa. Faça também um cancelamento separado. Execute `npm test -- --runInBand src/menuflow-integration/menuflow-ifood.spec.ts src/ifood/ifood-orders.service.spec.ts` em `rappidexexpress-back` para verificar os cenários simulados.
