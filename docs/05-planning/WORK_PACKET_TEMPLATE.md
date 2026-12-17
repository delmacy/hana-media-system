# Work packet — template

- ID: <WP / issue / subtask>
- Sprint / objetivo:
- Status: BACKLOG | REFINING | READY | IN_PROGRESS | BLOCKED | IN_REVIEW | ACCEPTED
- Base ref / SHA:
- Papel AGT e skill:
- Modelo / esforço / limite de custo-tempo-tentativas (acordar):
- Resultado único verificável:
- Requisitos / ADRs / contratos / PG / componentes:
- Referências canônicas: arquivo + seção + SHA
- Dependências: IDs, status e evidência
- Arquivos novos obrigatórios (`createPaths`)
- Paths permitidos para escrita:
- Paths somente leitura / excluídos:
- Contrato de entrada e saída:
- Critérios de aceite:
- Testes obrigatórios e regressões:
- Risco / permissões / aprovações:
- Orca run / task / dispatch IDs:
- Handoff: status, base/head SHA, arquivos, comandos/resultados, CI/PR links, limitações e próximo passo.

Não preencha lacunas por inferência; peça esclarecimento ou marque BLOCKED. Não confunda tarefa concluída pelo worker com PR integrada.

## Machine-readable packet (synthetic example, not approval)
Use the following JSON shape with `node scripts/validate-agent-packet.mjs <packet.json> <active-packets.json>`. Replace every example value with verified information. Active packets must come from current coordinated work, not an invented empty list.

```json
{
  "id": "EXAMPLE-A",
  "sprint": "EXAMPLE",
  "status": "READY",
  "objective": "Example only",
  "baseRef": "origin/main",
  "baseSha": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "skill": "hana-frontend-player",
  "reasoning": {"complexity":"complex","risk":"normal","reason":"Sincronizar eventos e estado do player"},
  "references": ["AGENTS.md"],
  "acceptance": ["One verifiable outcome"],
  "tests": ["Relevant regression"],
  "dependencies": [],
  "writePaths": ["apps/web/features/playback"],
  "createPaths": [],
  "locks": ["player"],
  "ports": [],
  "budget": {"approval": "Pending actual PO approval", "minutes": 10, "attempts": 1, "costLimit": "example only"}
}
```

Dependency records require `id`, `status: ACCEPTED`, `evidence`. Active packet records require `id`, `writePaths`, `locks`, `ports`. The validator checks shape and collisions; it cannot verify actual approvals, cost, live ports or Git ancestry. Do not dispatch until those checks are independently satisfied.


## Before dispatch and after delivery

Run the [specialist scope checks](SPECIALIST_BOUNDARIES.md) in the target checkout with the trusted coordinator copy of the validator. Add the required locks for shared resources. Validation with two arguments alone checks packet structure, role and collisions only.

## Arquivos e confirmação do commit

Antes de liberar a tarefa, o Project Manager separa os arquivos a criar dos que já existem. Para um pacote com escrita, informe `createPaths` mesmo quando o valor for `[]`. Cada entrada deve ser um arquivo novo dentro de `writePaths` e da responsabilidade do especialista. Um diretório permitido não autoriza a criação de outros arquivos. Uma renomeação exige listar o destino. O Guardião confere o plano na base aprovada. O coordenador não amplia a lista após o despacho.

Exemplo de trecho para o adaptador simulado, supondo que apenas o segundo arquivo esteja ausente na base.

```json
{
  "writePaths": ["packages/integrations/src/mock.ts", "packages/integrations/src/payment-webhook.ts"],
  "createPaths": ["packages/integrations/src/payment-webhook.ts"]
}
```

Na worktree da tarefa, a coordenação usa o validador de uma cópia confiável. O modo `--before` retorna `brief` para incluir na instrução do executor junto com o pacote congelado. Em despachos pelo ProjectSync do HANA, o próprio lançador incorpora o texto. Em despachos manuais, inclua o mesmo texto na especificação.

No corpo do resultado nativo do Orca, o executor registra exatamente uma linha `HANA_GIT <baseSha> <headSha>`. O primeiro valor vem do pacote e o segundo de `git rev-parse HEAD`. Use os 40 caracteres de cada SHA. Pareceres somente em leitura repetem a base nos dois campos. Se houver outra referência de comparação, registre-a em `sourceSha` no pacote. Um SHA completo conflitante no assunto ou no corpo impede o aceite.

Para conferir a entrega, forneça o objeto JSON original de `task.result` do Orca, com `provenance`, `outcome` e `body`. O coordenador confere primeiro se a tarefa e o despacho são os do pacote. O último argumento aceita um caminho ou `-` para a entrada padrão. Nunca monte o resultado a partir do próprio Git para preencher uma evidência ausente.

```powershell
node $validator $packet $inventory --before
node $validator $packet $inventory --after $result
```

A entrega com escrita exige commit local, worktree limpa e os arquivos declarados. Qualquer divergência interrompe o aceite para conferência. Preserve o resultado original. Não faça nova tentativa automática. A validação de Git não substitui os critérios funcionais ou o CI no commit da PR.

## Simulação de esforço

Use `node scripts/hana-routing.cjs packet.json` para inspecionar a recomendação local sem disparo. Registre a versão do escopo e a decisão do PO. A classificação é opcional e exige justificativa quando diferente do padrão. Consulte a [política de esforço](AGENT_OPERATING_MODEL.md) e valide o pacote e o inventário antes da execução.
