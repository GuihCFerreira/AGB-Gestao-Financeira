-- AlterEnum
-- Sozinho nesta migration, porque o PostgreSQL não deixa usar o valor novo na
-- mesma transação em que ele é criado.
ALTER TYPE "CategoryRole" ADD VALUE 'PIGGY_BANK';
