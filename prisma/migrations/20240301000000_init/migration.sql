-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "clinic";

-- CreateEnum
CREATE TYPE "clinic"."appointment_status" AS ENUM ('scheduled', 'completed', 'cancelled');

-- CreateEnum
CREATE TYPE "clinic"."visit_modality" AS ENUM ('in_person', 'online');

-- CreateTable
CREATE TABLE "clinic"."doctors" (
    "id" BIGSERIAL NOT NULL,
    "full_name" TEXT NOT NULL,
    "specialty" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "address" TEXT,
    "phone_country_code" VARCHAR(8),
    "phone_number" VARCHAR(32),
    "rating" DECIMAL(2,1),
    "review_count" INTEGER,
    "source_profile_url" TEXT NOT NULL,

    CONSTRAINT "doctors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic"."treatments" (
    "id" BIGSERIAL NOT NULL,
    "doctor_id" BIGINT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(10,2),
    "currency" CHAR(3),
    "duration_minutes" SMALLINT,

    CONSTRAINT "treatments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic"."doctor_availability" (
    "id" BIGSERIAL NOT NULL,
    "doctor_id" BIGINT NOT NULL,
    "start_at" TIMESTAMPTZ NOT NULL,
    "end_at" TIMESTAMPTZ NOT NULL,
    "modality" "clinic"."visit_modality" NOT NULL,

    CONSTRAINT "doctor_availability_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic"."patients" (
    "id" BIGSERIAL NOT NULL,
    "full_name" TEXT NOT NULL,
    "document_number" VARCHAR(32),
    "phone_number" VARCHAR(32),
    "email" TEXT,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic"."appointments" (
    "id" BIGSERIAL NOT NULL,
    "doctor_id" BIGINT NOT NULL,
    "patient_id" BIGINT NOT NULL,
    "treatment_id" BIGINT NOT NULL,
    "start_at" TIMESTAMPTZ NOT NULL,
    "end_at" TIMESTAMPTZ NOT NULL,
    "status" "clinic"."appointment_status" NOT NULL DEFAULT 'scheduled',

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ux_treatments_doctor_name" ON "clinic"."treatments"("doctor_id", "name");

-- CreateIndex
CREATE INDEX "idx_doctor_availability_doctor_id" ON "clinic"."doctor_availability"("doctor_id");

-- CreateIndex
CREATE INDEX "idx_doctor_availability_start_at" ON "clinic"."doctor_availability"("start_at");

-- CreateIndex
CREATE INDEX "idx_appointments_doctor_id" ON "clinic"."appointments"("doctor_id");

-- CreateIndex
CREATE INDEX "idx_appointments_patient_id" ON "clinic"."appointments"("patient_id");

-- CreateIndex
CREATE INDEX "idx_appointments_treatment_id" ON "clinic"."appointments"("treatment_id");

-- CreateIndex
CREATE INDEX "idx_appointments_start_at" ON "clinic"."appointments"("start_at");

-- AddForeignKey
ALTER TABLE "clinic"."treatments" ADD CONSTRAINT "treatments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "clinic"."doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic"."doctor_availability" ADD CONSTRAINT "doctor_availability_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "clinic"."doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "appointments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "clinic"."doctors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "appointments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "clinic"."patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic"."appointments" ADD CONSTRAINT "appointments_treatment_id_fkey" FOREIGN KEY ("treatment_id") REFERENCES "clinic"."treatments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
