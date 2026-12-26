-- Turnos que carga el local para personas sin cuenta (spec 004). Los que ya existen quedan como reservados en la web.
ALTER TABLE "Appointment" ADD COLUMN     "origin" TEXT NOT NULL DEFAULT 'WEB',
ALTER COLUMN "clientId" DROP NOT NULL,
ALTER COLUMN "clientPhone" DROP NOT NULL,
ALTER COLUMN "clientIp" DROP NOT NULL;

-- Solo un turno del local puede no tener cuenta, celular o IP: uno de la web los sigue exigiendo.
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_origin_check" CHECK (
  "origin" = 'LOCAL'
  OR ("origin" = 'WEB' AND "clientId" IS NOT NULL AND "clientPhone" IS NOT NULL AND "clientIp" IS NOT NULL)
);
