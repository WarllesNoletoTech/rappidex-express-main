# Rappidex — iFood Logistics 2.1: conciliação e auditoria

Base: `Rappidex-iFood-Logistics-2.0.zip`. Sem mudança nas regras de tarifas, repasses, créditos ou fluxos do Menu Flow. A evolução é incremental, com painel de leitura e bloqueio de merchant ambíguo.

## Painel exclusivo Super Admin
Novo menu desktop/mobile **Conciliação iFood** (`/conciliacao-ifood`). API autenticada com JWT e autorização explícita `UserType.SUPERADMIN` em cada endpoint. Não há escrita, reenvio, alteração financeira ou finalização através do painel. Dados pessoais, tokens e credenciais não são incluídos nas respostas. As consultas são paginadas (100 registros) e as relações são limitadas; se o limite for excedido, a auditoria daquela página é marcada incompleta. Não há consulta em tempo real ao iFood: a origem é o estado persistido do Rappidex. Os registros podem mudar entre consultas, inclusive durante uma auditoria.

- Entregas por empresa, com filtro de pendências registradas: status local e externo, ações pendentes/incertas, cancelamento, conclusão, estornos, ausência ou divergência de vínculos, registros de créditos inconsistentes, snapshots inválidos e finalização sem motoboy.
- Créditos: saldo atual e verificação aritmética liberados = usados + disponíveis; histórico paginado de adições, remoções, consumos e estornos. Marcadores sem histórico ou consumo sem entrega localizada são exibidos para conferência. Marcadores são paginados independentemente das entregas; não há auditoria global exaustiva de créditos legados órfãos. Histórico recuperado pode registrar saldo no instante de recuperação, como já ocorria na 2.0.
- Valores de taxa integral e repasse: somente entregas finalizadas com snapshot válido na página. Pedidos sem snapshot válido aparecem como excluídos; não recalcular com tarifa atual. Os totais não são o fechamento financeiro nem equivalem a pagamento realizado.
- Eventos globais: processamento pendente, ACK pendente e eventos de importação ainda não resolvidos. Um alerta não comprova falha definitiva: pode ser uma operação em andamento ou evento legado.
- A proteção de merchant ambíguo impede selecionar automaticamente a empresa atualizada mais recentemente quando existem duas empresas ativas com o mesmo vínculo no banco. Mapeamento explícito de ambiente permanece com a precedência já existente; conferir esses mapeamentos manualmente.

## Testes e regras comerciais
As 13 falhas da antiga suíte offline eram reproduzíveis na 2.0. Oito correspondiam ao modelo de taxa municipal/retenção anterior à V9; cinco correspondiam à importação automática de bairros deliberadamente removida na V8. A documentação `ATUALIZACAO_V8_BAIRROS_MANUAIS_CSV_TARIFAS.md` e `ATUALIZACAO_V9_TARIFAS_POR_ESTABELECIMENTO.md` define o comportamento vigente. Não alteramos o código financeiro ou de bairros para satisfazer testes obsoletos. A suíte original foi copiada integralmente para `scripts/qa-offline-legacy-v7.cjs` (histórica; 13 reprovações esperadas na versão atual). A suíte vigente `scripts/qa-offline.cjs` conserva os 13 cenários anteriormente aprovados e atualiza os 13 incompatíveis: tarifas independentes, snapshots, CSV manual, aliases, permissões e validações.

Resultados reais offline, com serviços/repositórios simulados:
- `node --test scripts/qa-ifood-v2.cjs scripts/qa-ifood-logistics-hotfix.cjs scripts/qa-menuflow-integration.cjs scripts/qa-menuflow-status-sync.cjs scripts/qa-financial-dashboard-v12.cjs scripts/qa-offline.cjs scripts/qa-ifood-audit.cjs`: 83/83, incluindo 16 novos testes e 26/26 da suíte vigente.
- Frontend `node --test scripts-qa-delivery-performance.cjs`: 17/17.
- Total suíte vigente selecionada: 100/100. Não inclui a suíte histórica.
- Transpilação sintática de 205 fontes TS/TSX: zero erros sintáticos. Não equivale a verificação completa de tipos, build ou homologação real.
- Instalação offline falhou por pacotes não presentes no cache; tentativa de instalação em rede excedeu limite de execução. Builds completos e testes Jest dependentes do Nest/React não executados.

## Implantação e homologação
1. Backup MongoDB, versão 2.0 e variáveis de ambiente. Não execute versões diferentes dos workers em paralelo.
2. Em ambiente isolado, `npm ci && npm run build` no backend e frontend. No backend, `npm run test:qa-offline`, `npm run test:ifood-audit`, `npm run test:ifood-homologation`; no frontend, `npm run test:delivery-performance`. Corrigir qualquer erro real antes da promoção.
3. Atualizar backend Heroku e frontend Vercel do Rappidex. Nenhuma variável nova ou migração obrigatória. Não precisa alterar Menu Flow.
4. Entrar como Super Admin; conferir nova aba, créditos, pedidos e eventos. Verificar que admin de cidade e lojista não conseguem acessar os endpoints.
5. Em conta/merchant de teste iFood: receber pedido, verificar importação e consumo único, liberar, atribuir, chegar, coletar, chegar ao destino, validar código e concluir. Comparar com painel oficial. Testar cancelamento aceito e recusado, evento duplicado, erro de rede e recuperação. Confirmar que pedido Menu Flow e pedido manual não aparecem na conciliação iFood e mantêm seus fluxos.
6. Em caso de inconsistência, conciliar com iFood e logs antes de qualquer operação manual. A aba é somente leitura e não autoriza estornos ou ajustes automáticos. Os registros históricos não foram modificados.

Rollback: como não há alteração de schema obrigatória nem novas gravações do painel, voltar os dois componentes à versão 2.0 após suspender entrada de pedidos, conferir ações pendentes e preservar o estado atual do MongoDB. Não restaurar saldo antigo sobre transações posteriores. Consultar também as limitações e instruções de rollback da 2.0.
