-- Los códigos guardados eran para celulares y vencen en 10 minutos: no sirven para emails.
DELETE FROM "OtpCode";
DROP INDEX "OtpCode_phone_purpose_idx";
ALTER TABLE "OtpCode" RENAME COLUMN "phone" TO "email";
CREATE INDEX "OtpCode_email_purpose_idx" ON "OtpCode"("email", "purpose");

-- Email del personal: opcional, solo para recuperar la clave.
ALTER TABLE "StaffUser" ADD COLUMN "email" TEXT;
CREATE UNIQUE INDEX "StaffUser_email_key" ON "StaffUser"("email");

-- Email de los clientes: obligatorio. Las cuentas que ya existían (solo las de demo) quedan con uno de relleno que no
-- recibe nada, sin borrar ninguna.
ALTER TABLE "Client" ADD COLUMN "email" TEXT, ADD COLUMN "emailVerifiedAt" TIMESTAMP(3);
UPDATE "Client" SET "email" = "id" || '@sin-email.invalid', "emailVerifiedAt" = "phoneVerifiedAt";
ALTER TABLE "Client" ALTER COLUMN "email" SET NOT NULL, ALTER COLUMN "emailVerifiedAt" SET NOT NULL;
CREATE UNIQUE INDEX "Client_email_key" ON "Client"("email");
