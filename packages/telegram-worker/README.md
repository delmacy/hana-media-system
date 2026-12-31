# Telegram worker

A ponte Windows 1.1.0 foi recuperada do código instalado e sanitizada. O painel e o buffer de 512 KiB permanecem em `legacy/`. Ela está deliberadamente restrita a homologação em canais privados próprios, com configuração local explícita. Não contém as sessões, credenciais, dados de fila ou endereços reais. A integração com o orquestrador central substitui a fila SQLite como autoridade; não executar a ponte legada para produção.

Em Windows, criar venv em `legacy`, instalar `requirements.txt`, executar `python teste.py` para ensaio offline. Configurar privadamente `HANA_LEGACY_TEST_ONLY=1`, `HANA_DEST_CHAT_ID` e `HANA_CATALOG_ENDPOINT` somente se houver homologação autorizada. `python ponte.py --login` usa DPAPI; `python ponte.py` vincula apenas loopback. Não copiar sessão para Git. `hana_gateway_telemetry.py` registra progresso por JSON/JSONL sem credenciais.


## G2

`orchestrator.py`: ciclo de vida assíncrono, protocolo de staging/publicação autorizado, cliente PostgreSQL server-only (psycopg 3), sem adapter real ativado. Executar `python -m unittest discover -s packages/telegram-worker -p 'test_*.py' -v` da raiz. Consulte [G2](../../docs/telegram-gateway/ORCHESTRATOR.md).
