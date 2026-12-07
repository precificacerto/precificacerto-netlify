# Prefixos de migração repetidos

Três prefixos têm duas migrações cada, todas de março e abril de 2026 e já aplicadas em produção:

| Prefixo | Arquivos |
|---|---|
| 20260310000003 | `soft_delete_is_active`, `split_labor_expense_group` |
| 20260327000001 | `add_commission_tables`, `extend_expense_group_constraint` |
| 20260419000002 | `epic22_customer_attachments`, `epic22_products_items_soft_delete` |

**Não se renomeia:** migração aplicada é imutável (`.claude/rules/migracao.md`), e o nome é o que o pipeline usa para saber o que já rodou. Migração nova nunca repete prefixo: use o timestamp seguinte ao último arquivo da pasta.
