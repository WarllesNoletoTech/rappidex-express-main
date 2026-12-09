# Rappidex 2.2.2 — troca administrativa de entregador iFood

Base: Rappidex-iFood-Logistics-2.2.1-hotfix-sync.zip.

- O bloqueio geral de troca pós-atribuição da V2 foi substituído por transferência local atômica antes da coleta. ADMIN da cidade ou SUPERADMIN, motoboy ativo, desbloqueado, da mesma cidade. Preserva status, timestamps físicos, flags de sincronização, pedido externo, tarifa e créditos. Não altera limite administrativo de entregas simultâneas preexistente.
- A troca é enviada separadamente das demais alterações. Após a coleta ou em cancelamento/finalização pendente, continua bloqueada; requer conferência da Central e entrega física segura. Entregas em curso com lease de sincronização aguardam o término da operação. Legados sem confirmação de atribuição e registros inconsistentes exigem conferência.
- Se assignDriver ainda não foi solicitado, a fila pode atribuir o novo motoboy no iFood. Se já foi solicitado, preserva a operação pendente; não reinicia os flags nem reenvia assignDriver só porque ocorreu troca local. A documentação oficial indica conflito 409 em atribuição duplicada; não foi localizado endpoint oficial de reatribuição neste módulo. A troca local NÃO garante troca de identidade no iFood. Uma operação já recusada de modo recuperável mantém a política de retentativa existente.
- Registra histórico local (identificadores de origem, destino, administrador, instante e necessidade de conferência externa) no mesmo update MongoDB. Alertas de identidade externa aparecem na conciliação e no card administrativo, inclusive no histórico. Não há confirmação/baixa automática de identidade externa. O painel não apresenta os identificadores privados do histórico.
- Revalida status, motoboy anterior, versão temporal e estado da fila no update. Protege a persistência normal de status iFood contra a troca concorrente. Atualiza os painéis pelo mecanismo WebSocket existente.
- Preserva a sincronização de status 2.2.1, regras financeiras e Menu Flow. Não implementa a separação operacional/financeira proposta para 2.3.

## Implantação e teste
1. Backup do MongoDB; executar npm ci e npm run build de ambos os projetos em ambiente com dependências disponíveis.
2. Atualizar backend rappidex-api (Heroku) e frontend (Vercel); nenhuma nova variável ou migração manual.
3. Em loja de teste, atribuir entregador A, trocar por B como admin antes da coleta, conferir os dois painéis, seguir o fluxo completo com B e conferir repasse/consumo de crédito. Se já atribuído no iFood, conferir identidade externa com a Central; não presumir que foi alterada. Validar código normalmente. Testar também com atribuição ainda pendente, cancelamento, tentativa de lojista e troca concorrente.
4. Não reverter versão durante operações pendentes sem conferir registros; campos novos são opcionais. Não reenviar atribuições manualmente em massa.

Referência: https://developer.ifood.com.br/en-US/docs/food/guides/modules/logistics/introduction

## Validação
126 testes TAP selecionados do backend (inclui suíte de compatibilidade vigente e teste semântico isolado TS2339), 20 testes frontend de utilitários, 205 fontes TS/TSX em src transpiladas sem erros sintáticos. Novos casos: 10. Suíte histórica obsoleta não executada. Builds completos indisponíveis: nest não instalado; frontend sem dependências React. Sem acesso a MongoDB/API iFood real. Homologação necessária antes da implantação.
