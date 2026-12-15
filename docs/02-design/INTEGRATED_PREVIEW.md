# Preview integrado do HANA

Tarefa de design VIS-087-08 sobre f538192. Referências DS-001, CMP-001, SCR-001, UX-001 e QA-001.

Abra [Preview integrado](../../prototypes/hana/preview.html) pelo índice. Escolha a rota e a largura. O botão Decisões recolhe o painel. Compare as telas do espectador com as mesmas fotos, navegação e controles dos protótipos compartilhados. Os oito laboratórios continuam acessíveis em Notas e laboratórios. Alterações feitas em outras abas não são sincronizadas.

1. Combine tipografia, marca, brilho e cantos do botão primário, destaque dos cards, animação do país e indicador de Pular abertura no player. Registre exceções nas notas.
2. Use Fixar versão para substituir a única referência salva neste navegador e origem. Exporte o JSON antes de substituir uma versão que queira manter. Ver versão fixada permite comparar sem perder o rascunho. Recuperar versão substitui o rascunho.
3. Exportar JSON grava a versão fixada. Importar JSON reabre as escolhas como rascunho usando os presets da revisão atual. O arquivo não contém imagens, sessão ou dados de reprodução.
4. Para aprovação, anexe o JSON, SHA do laboratório, capturas mobile e desktop e desvios à issue de design. A fixação local não concede aprovação. Após aceite, versionar a decisão e atualizar os registros canônicos aplicáveis via PR. Implementar por componente em Next.js com testes e comparação visual.

O gerador combina o espectador com o painel de revisão e os presets comuns. Execute `node prototypes/hana/build-prototypes.mjs`, `node prototypes/hana/build-prototypes.mjs --check` e `node prototypes/hana/preview.smoke.mjs`. O workflow verifica PRs para a branch de design e publica somente a partir dela.
