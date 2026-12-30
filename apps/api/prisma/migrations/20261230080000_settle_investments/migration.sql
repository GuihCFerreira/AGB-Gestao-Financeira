-- Investimentos entram no saldo real na própria data, sem precisar ser marcados.
UPDATE "Transaction"
SET "settledOn" = to_char("date" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD')
WHERE "type" = 'INVESTMENT';
