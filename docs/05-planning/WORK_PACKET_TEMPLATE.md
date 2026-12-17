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
  "locks": ["player"],
  "ports": [],
  "budget": {"approval": "Pending actual PO approval", "minutes": 10, "attempts": 1, "costLimit": "example only"}
}
```

Dependency records require `id`, `status: ACCEPTED`, `evidence`. Active packet records require `id`, `writePaths`, `locks`, `ports`. The validator checks shape and collisions; it cannot verify actual approvals, cost, live ports or Git ancestry. Do not dispatch until those checks are independently satisfied.


## Before dispatch and after delivery

Run the [specialist scope checks](SPECIALIST_BOUNDARIES.md) in the target checkout with the trusted coordinator copy of the validator. Add the required locks for shared resources. Validation with two arguments alone checks packet structure, role and collisions only.

## Simulação de esforço

Use `node scripts/hana-routing.cjs packet.json` para inspecionar a recomendação local sem disparo. Registre a versão do escopo e a decisão do PO. A classificação é opcional e exige justificativa quando diferente do padrão. Consulte a [política de esforço](AGENT_OPERATING_MODEL.md) e valide o pacote e o inventário antes da execução.
