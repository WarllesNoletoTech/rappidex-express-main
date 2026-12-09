# Rappidex iFood Logistics 2.2.1 — hotfix TS2339 e sincronização

Base: Rappidex-iFood-Logistics-2.2-recuperacao.zip.

## Correções
- delivery.service.ts: usa o contrato real de movimentação (`success`, `orderId`, `httpStatus`), sem consultar `accepted`, inexistente nesse retorno. 200/204 com success=true confirmam a movimentação; 202 com success=true permanece aguardando evento; respostas não reconhecidas ficam UNCERTAIN. Não alterado o contrato de cancelamento ou verificação de código.
- Recuperação consulta ambas as APIs quando necessário: um estado genérico da Logistics não oculta DISPATCHED da API de pedidos; evidência explícita de etapa mais avançada tem prioridade. DISPATCHED só comprova a etapa dispatch, não chegada ao cliente.
- Worker terminal independente da fila de movimentações, por lotes de até quatro, com até 25 candidatos/ciclo. Entrega V2 com chegada externa confirmada é elegível para leitura de conclusão mesmo sem código pendente. Consulta não cria etapas físicas nem autoriza concluir sem evidência terminal e as validações locais.
- Recuperação de status acionada a cada 15s e no início do serviço. Importações lentas não mantêm o lock do worker de status; polling não espera importação/replay depois de persistir e ACK.
- Evita rebaixar marcos logísticos explícitos, reforça o compare-and-set nas transições terminais e limpa ações pendentes no mesmo update da conclusão local confirmada. DDCR no fluxo V2 exige fonte autenticada; comportamento anterior preservado para registros legados.
- Frontend, tarifas, regras de repasse, créditos e Menu Flow sem alterações nesta versão.

## Implantação
1. Backup do MongoDB.
2. Instalar dependências (npm ci) e executar npm run build no backend; validar homologação com iFood.
3. Subir backend no Heroku rappidex-api. Caso já tenha publicado o frontend 2.2, não há alterações nele. Caso ainda esteja no frontend 2.1, publicar também o frontend 2.2 contido neste pacote.
4. Conferir IFOOD_POLLING_ENABLED=true e IFOOD_POLLING_INTERVAL_MS=30000 se utiliza polling; preservar credenciais, merchants e exclusão de heartbeat. Nenhuma nova variável nem migração manual.
5. Testar atribuição, chegada, coleta, destino e código com loja de teste. Validar cancelamento, rejeição de código, evento duplicado e financeiro. Conferir pedido 5194 na conciliação.

## Limitações
Validação offline com mocks: 116 backend e 17 frontend; inclui teste de tipos isolado reproduzindo o contrato que gerava TS2339, não build completo. npm ci --offline falhou ENOTCACHED; nest build indisponível. Não houve acesso à API real, MongoDB de produção ou logs além do fornecido. A liberação operacional do motoboy antes de CONCLUDED (proposta 2.3) não foi implementada; a entrega pode permanecer atribuída durante a confirmação externa. Não há garantia de prazo final do iFood. Não reenviamos mutações de resultado incerto automaticamente. Pedidos legados permanecem no fluxo anterior conforme a 2.2.
