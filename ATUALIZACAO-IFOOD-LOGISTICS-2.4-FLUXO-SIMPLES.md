# Rappidex iFood Logistics 2.4 — fluxo simples

Base: Rappidex-iFood-Logistics-2.3-liberacao-operacional.zip.

## Operação
- Mantém atribuição, chegada na loja, coleta, chegada ao destino e código. Para novos pedidos no fluxo V2 e os V2 existentes, o worker persistente continua enviando as ações na ordem, sem esperar um evento individual após cada HTTP 202 aceito. Os flags de movimentação passam a representar envio aceito/confirmado no fluxo simples, não a comprovação de cada estado externo. O status externo continua vindo do iFood. Uma resposta 202 de movimentação não prova conclusão. O worker processa até cinco etapas locais elegíveis em um ciclo, sem inventar timestamps físicos.
- Pedidos V2 com ação ACCEPTED antiga ou UNCERTAIN com HTTP 202 e resultado ASYNC_ACCEPTED documentado podem avançar sem repetir o POST. Resultados desconhecidos não são tratados como sucesso. Rejeições 409/412 de movimentações que não sejam assignDriver passam a ter retentativa controlada, com conciliação antes de repetir.
- Se o entregador informar o código após chegar ao destino, a API verifica diretamente, sem depender da flag de chegada ou do evento DDCR local. A API ainda pode recusar a pré-condição (HTTP 412), caso em que o sistema libera a tentativa e aciona a fila. Monitoramento de DDCR mantido. Não é possível obrigar o iFood a aceitar uma operação antes de estar elegível.
- HTTP 200 com confirmação positiva de código VERIFIED (ou indicador positivo reconhecido pelo contrato existente) permite FINALIZADO local imediato, CAS com pedido, merchant, entregador, reserva de verificação e etapas físicas. Repasse histórico permanece intacto e a entrega concluída passa a entrar nos cálculos normais do sistema. Não é criada uma confirmação CONCLUDED fictícia. O evento final real é conciliado em segundo plano e não altera data ou valor da conclusão local.
- Pendências 2.3 com prova VERIFIED persistida podem concluir localmente pelo worker. Código incorreto ou resposta ambígua não finalizam. Timeout na verificação pode exigir conciliação e ainda manter o pedido aguardando. Cancelamentos continuam dependentes da confirmação externa. Nenhuma divergência histórica é automaticamente estornada.
- Avisos técnicos de movimentação ficam no painel administrativo. A troca administrativa permanece com suas proteções.

## Deploy
1. Backup do banco.
2. Validar build do backend e frontend com dependências instaladas. Atualizar Heroku primeiro e Vercel depois.
3. Manter credenciais existentes e `IFOOD_CONFIRMED_WORKFLOW=true` (fluxo persistente para novos pedidos). Se usar polling, manter `IFOOD_POLLING_ENABLED=true` e `IFOOD_POLLING_INTERVAL_MS=30000`. `IFOOD_SIMPLE_WORKFLOW=true` é o padrão, sem variável nova obrigatória. `IFOOD_SIMPLE_WORKFLOW=false` restaura a política estrita para futuras decisões; não desfaz ações já enviadas ou entregas já concluídas. Não desligar o worker.
4. Homologar entrega completa com loja de teste, testar código inválido e correto, verificar eventos no iFood, conclusão/repasse no Rappidex, ausência de duplicidade e troca administrativa.

## Validação e limites
160 testes selecionados do backend (inclui um teste semântico isolado do contrato TS2339); 20 testes do frontend; 205 arquivos TS/TSX transpilados sem erro sintático. Os testes anteriores de espera estrita foram mantidos, executando explicitamente o modo estrito, e nove novos testes exercitam o fluxo simples padrão. Testes com mocks não equivalem a homologação de produção. Build backend bloqueado por nest ausente; frontend por React e outras dependências ausentes. Sem acesso ao banco de produção ou API autenticada. Respostas 202 de movimentação são aceites assíncronos e uma eventual rejeição posterior pode exigir investigação, especialmente quando a resposta da validação é ambígua.

Documentação oficial: https://developer.ifood.com.br/en-US/docs/food/guides/modules/logistics/introduction
