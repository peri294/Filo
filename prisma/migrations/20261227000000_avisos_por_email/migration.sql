-- Avisos y recordatorios por email de turnos (spec 007).
CREATE TABLE "AppointmentNotification" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "sendAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppointmentNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AppointmentNotification_appointmentId_kind_key" ON "AppointmentNotification"("appointmentId", "kind");
CREATE INDEX "AppointmentNotification_status_sendAfter_idx" ON "AppointmentNotification"("status", "sendAfter");

ALTER TABLE "AppointmentNotification" ADD CONSTRAINT "AppointmentNotification_appointmentId_fkey"
    FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill (CA-22): los turnos ya existentes no disparan avisos por cambios anteriores,
-- pero los turnos web ya confirmados reciben su recordatorio si todavía no pasó el momento.
WITH candidates AS (
    SELECT
        "id",
        "startsAt" - INTERVAL '28 hours' AS raw_utc,
        (("startsAt" - INTERVAL '28 hours') AT TIME ZONE 'UTC') AT TIME ZONE 'America/Argentina/Buenos_Aires' AS local_ar
    FROM "Appointment"
    WHERE "origin" = 'WEB'
      AND "status" = 'CONFIRMADO'
      AND "startsAt" > (NOW() AT TIME ZONE 'UTC')
),
scheduled AS (
    SELECT
        "id",
        CASE
            WHEN (EXTRACT(HOUR FROM local_ar) * 60 + EXTRACT(MINUTE FROM local_ar)) < 540
                THEN ((date_trunc('day', local_ar) - INTERVAL '3 hours') AT TIME ZONE 'America/Argentina/Buenos_Aires') AT TIME ZONE 'UTC'
            WHEN (EXTRACT(HOUR FROM local_ar) * 60 + EXTRACT(MINUTE FROM local_ar)) > 1260
                THEN ((date_trunc('day', local_ar) + INTERVAL '21 hours') AT TIME ZONE 'America/Argentina/Buenos_Aires') AT TIME ZONE 'UTC'
            ELSE raw_utc
        END AS send_after
    FROM candidates
)
INSERT INTO "AppointmentNotification" ("id", "appointmentId", "kind", "status", "sendAfter")
SELECT 'rem_' || "id", "id", 'RECORDATORIO', 'PENDIENTE', send_after
FROM scheduled
WHERE send_after > (NOW() AT TIME ZONE 'UTC')
ON CONFLICT ("appointmentId", "kind") DO NOTHING;
