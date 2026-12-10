# Rappidex 2.4.1 — Troca de motoboy desbloqueado

Base: Rappidex-iFood-Logistics-2.4-fluxo-simples.zip.

## Causa comprovada no código
A operação de desbloqueio administrativo (`unblockUser`) coloca `blocked=false`, preservando `blockedBySystem` (origem histórica do bloqueio). A autenticação utiliza `blocked`. A troca administrativa iFood utilizava ambos os campos como impedimentos, recusando motoboys já desbloqueados. O seletor, por outro lado, listava todos os motoboys da cidade. Isso reproduz uma das causas do alerta genérico do pedido 1773. Não houve consulta ao cadastro de produção.

## Alterações
- A troca iFood considera o bloqueio atual (`blocked`) e não o histórico (`blockedBySystem`). Preserva o histórico e o desbloqueio já autorizado.
- Mensagens distintas para tipo de usuário incorreto, cidade diferente, cadastro inativo/sem confirmação de atividade e bloqueio atual. Comparação da cidade normalizada como no seletor.
- `/user/motoboys` mantém a lista existente e acrescenta `cityId` e `assignmentIssue`, sem alterar contagens ou nomes. Apenas o seletor de troca de uma entrega iFood atribuída marca opções indisponíveis e não as deixa selecionar. As validações continuam obrigatórias no servidor.
- Não modifica repasses, datas/status, workflow iFood, verificação de código, integrações, permissões, bloqueio por autoclick ou demais modalidades de atribuição.

## Implantação
Atualize o backend (Heroku), depois frontend (Vercel). Nenhuma variável ou migração manual. Caso precise reverter, utilize o ZIP 2.4 original em ambos.

## Homologação
1. Confirme no cadastro que o motoboy pretendido é ativo, da mesma cidade e está desbloqueado.
2. Teste a troca antes da coleta e, se necessário, após transferência física confirmada.
3. Confira status, valores, histórico e acesso do novo entregador. Não é uma nova atribuição externa garantida no iFood.
4. Teste também um motoboy efetivamente bloqueado: a opção deve informar a condição e o backend deve negar a troca.

Testes offline: 165 backend (5 novos), 20 frontend; 205 fontes TS/TSX transpilaram sem erro sintático. Build backend bloqueado por falta do NestJS, frontend por dependências React/Vite ausentes. Não houve validação em produção ou API real do iFood. Se o cadastro do entregador estiver inativo ou pertencer a outra cidade, a troca continua impedida.
