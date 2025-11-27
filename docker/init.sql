-- PostgreSQL initialization script
-- Creates the clinic schema and custom types

-- Create schema
CREATE SCHEMA IF NOT EXISTS clinic;

-- Set search path
SET search_path TO clinic, public;

-- Create custom types (Prisma will handle these, but we define them here for clarity)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'appointment_status') THEN
        CREATE TYPE appointment_status AS ENUM ('scheduled', 'completed', 'cancelled');
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'visit_modality') THEN
        CREATE TYPE visit_modality AS ENUM ('in_person', 'online');
    END IF;
END $$;

-- Grant permissions
GRANT ALL ON SCHEMA clinic TO postgres;
GRANT ALL ON ALL TABLES IN SCHEMA clinic TO postgres;
GRANT ALL ON ALL SEQUENCES IN SCHEMA clinic TO postgres;
