-- Rubro de cada local (spec 002). Los que ya existen quedan como barbería.
-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "rubro" TEXT NOT NULL DEFAULT 'BARBERIA';
