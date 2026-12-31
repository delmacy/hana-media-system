# HANA Gateway / Supabase

Migrações privadas do Gateway de Telegram, isoladas do HANA principal. O registro v1 corresponde à migração já aplicada em 31/12/2026 no projeto HANA Lite, e não deve ser reaplicado ao banco ativo. Os testes usam fixtures revertidas e roles anon, authenticated e service_role. Homologação e integração somente em PostgreSQL descartável ou ambiente dedicado; nenhum deploy automático. O histórico anterior do catálogo Lite foi arquivado junto da aplicação Lite.
