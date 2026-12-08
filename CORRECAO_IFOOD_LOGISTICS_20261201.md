# Hotfix iFood Logistics — 01/12/2026

Base: ZIP enviado (commit informado no ZIP: daae0cc82a3b3615c9a1d804ae56ef9d2e366d20). Não modifica credenciais, endpoints Logistics, assinatura webhook ou excludeHeartbeat=true.

## Alterações
- Inbox persistente por eventId, com processamento pendente separado do ACK. Polling persiste todos os eventos antes de ACK; webhook persiste antes do 202. Reprocessamento periódico, inclusive com polling desligado.
- Cancelamento externo atualiza somente campos necessários, usa condição de status, mantém registro inativo no histórico e emite atualização. Eventos de cancelamento persistidos impedem importação tardia pela readiness. Se existir entrega sem vínculo, busca pelo identificador iFood e merchant quando disponível. Cancelamentos ocorridos antes de qualquer importação permanecem no histórico de eventos, não criam entrega fictícia.
- CON/CONCLUDED não finaliza automaticamente sem motoboy, datas das etapas locais, chegada ao destino e snapshot financeiro válido. Divergência aparece no card. Superadmin pode conferir e finalizar localmente, com motoboy e tarifa válidos. Não atribui motoboy a partir de CON.
- Motoboy deve aceitar explicitamente pedido iFood e seguir etapas locais; atribuições e liberações registram ator em logs. Atualizações locais e liberação têm checagens concorrentes adicionais.
- Taxa fixa iFood: snapshot do repasse líquido cadastrado na cidade (não descontar taxa administrativa novamente). Se inválido, mantém tarifa pendente; sem crédito automático para finalização externa. Taxas por bairro mantidas. Fallback de tarifa atual bloqueado em pedidos iFood com status de preço registrado e repasse ausente. Registros legados sem status de preço preservam política anterior.
- Administrador pode regularizar tarifa fixa pendente após corrigir valores da cidade por PUT /regions/:cityId/deliveries/:deliveryId/resolve-fee (body {"neighborhoodId":""}). Confira valor histórico antes da ação; esta rota usa tarifa atual. Não há novo botão de regularização fixa na interface.

## Verificação local
- scripts/qa-ifood-logistics-hotfix.cjs: 8/8 testes offline com mocks (sem banco/API).
- scripts/qa-financial-dashboard-v12.cjs: 11/11.
- frontend scripts-qa-delivery-performance.cjs: 17/17.
- Análise de sintaxe TypeScript/TSX: 201 arquivos, 0 erros de parsing. Não equivale a typecheck/build.
- Suíte antiga qa-offline.cjs: 13/26 no ZIP original e 13/26 no modificado, mesmos casos reprovados na comparação. Não corrigidos neste hotfix.
- npm ci offline sem cache; tentativa online não concluiu no ambiente. Build/Jest/E2E e integração real não executados. Specs atualizados para novos contratos, não validados pelo Jest.

## Publicação recomendada
1. Backup MongoDB e preservar ZIP/commit de produção. Verificar se o ZIP de 20/11 corresponde ao código implantado.
2. Em ambiente de homologação, executar `npm ci`, `npm run build` e `npm test -- --runInBand` no backend; instalar dependências, rodar build e testes no frontend. Com dependências instaladas, rodar `node scripts/qa-ifood-logistics-hotfix.cjs` e os demais scripts acima.
3. Verificar índice único de eventId e ausência de duplicatas, além de IDX_IFOOD_PENDING_PROCESSING. Usar um único processo consumidor iFood enquanto não houver lock distribuído validado. A fila serializa dentro do processo, não é uma garantia de exactly-once entre dynos.
4. Testar importação, aceite explícito, coleta, chegada, código, CON antecipado, CAN, CRF, repetição de eventos, corrida com liberação, taxas fixas e por bairro, e reprocessamento após reinício. Checar tempo de ACK e comportamento de homologação Logistics.
5. Monitorar logs DIVERGENCIA_IFOOD_CONCLUSAO, ATRIBUICAO_ENTREGA, ATRIBUICAO_LIBERACAO e ESTORNO_IFOOD_PENDENTE. Falhas de estorno exigem conciliação manual; o serviço de créditos preexistente não oferece transação atômica de saldo e histórico. Não repetir estorno cegamente.
6. Não reclassificar nem recalcular automaticamente pedidos históricos. Auditar os dois pedidos de 30/11 no banco e logs Heroku antes de corrigir valores. Eventos antigos previamente marcados como processados não são reexecutados automaticamente por esta alteração.

Documentação: https://developer.ifood.com.br/en-US/docs/food/guides/modules/logistics/introduction ; https://developer.ifood.com.br/en-US/docs/food/guides/modules/events/homologation ; https://developer.ifood.com.br/en-US/docs/food/guides/modules/events/webhook-overview
