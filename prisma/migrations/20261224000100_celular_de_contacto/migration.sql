-- El celular del cliente pasa a ser un dato de contacto: no se verifica y puede repetirse entre cuentas.
DROP INDEX "Client_phone_key";
ALTER TABLE "Client" DROP COLUMN "phoneVerifiedAt";
