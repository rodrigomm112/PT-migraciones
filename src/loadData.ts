/**
 * Clean JSON data and load into PostgreSQL
 * This script is used by docker-compose - NO SCRAPING, only loads existing JSON files
 *
 * Matches Prisma schema with clinic schema
 */

import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

interface RawTreatment {
  id?: number;
  name: string;
  price?: number;
  currency?: string;
  durationMinutes?: number | null;
  modality?: 'online' | 'presencial';
  earliestAvailableDate?: string | null;
}

interface RawDoctor {
  id?: string;
  name: string;
  specialty: string;
  city: string;
  profileUrl: string;
  rating?: number;
  reviewCount?: number;
  address?: string;
  cleanAddress?: string;
  phoneNumber?: string;
  phoneCountryCode?: string;
  treatments?: RawTreatment[];
  availability?: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    modality?: 'online' | 'presencial';
  }[];
}

interface Patient {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  city: string;
}

interface Appointment {
  doctorIndex: number;
  patientIndex: number;
  startDateTime: string;  // Changed from dateTime
  status: string;
  reason: string;
  notes?: string;
}

function cleanAddress(address: string | undefined): string | null {
  if (!address) return null;

  let cleaned = address
    .replace(/[\t\n\r]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const mapIndex = cleaned.indexOf('Mapa');
  const dir2Index = cleaned.indexOf('Dirección 2');
  const cutIndex = Math.min(
    mapIndex > 0 ? mapIndex : Infinity,
    dir2Index > 0 ? dir2Index : Infinity
  );

  if (cutIndex !== Infinity) {
    cleaned = cleaned.substring(0, cutIndex).trim();
  }

  cleaned = cleaned.replace(/^Dirección \d+\s*/i, '').trim();

  if (cleaned.length > 200) {
    cleaned = cleaned.substring(0, 150);
  }

  return cleaned.length > 5 ? cleaned : null;
}

function generateDocumentNumber(): string {
  // Peruvian DNI format: 8 digits
  return String(Math.floor(10000000 + Math.random() * 90000000));
}

// Convert dayOfWeek (1-6) and time to actual DateTime
function createAvailabilityDateTime(dayOfWeek: number, time: string, isStart: boolean): Date {
  const now = new Date();
  // Get next occurrence of this day
  const currentDay = now.getDay() || 7; // Sunday = 7
  let daysUntil = dayOfWeek - currentDay;
  if (daysUntil <= 0) daysUntil += 7;

  const date = new Date(now);
  date.setDate(date.getDate() + daysUntil);

  const [hours, minutes] = time.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);

  return date;
}

async function loadDoctors(doctors: RawDoctor[]): Promise<Map<number, bigint>> {
  console.log(`\nLoading ${doctors.length} doctors into database...`);
  const indexToDbId = new Map<number, bigint>();
  const doctorTreatments = new Map<bigint, bigint[]>(); // doctorId -> treatmentIds

  for (let i = 0; i < doctors.length; i++) {
    const doc = doctors[i];

    try {
      // Parse rating - ensure it's between 0 and 5
      let rating = doc.rating;
      if (rating && rating > 5) {
        rating = Math.min(5, rating / 100); // Some ratings might be review counts
      }

      const created = await prisma.doctors.create({
        data: {
          full_name: doc.name.trim(),
          specialty: doc.specialty,
          city: doc.city,
          source_profile_url: doc.profileUrl,
          rating: rating && rating <= 5 ? rating : null,
          review_count: doc.reviewCount || null,
          address: doc.cleanAddress || cleanAddress(doc.address),
          phone_number: doc.phoneNumber || null,
        },
      });

      indexToDbId.set(i, created.id);
      doctorTreatments.set(created.id, []);

      // Load treatments (now as objects with full details)
      if (doc.treatments && doc.treatments.length > 0) {
        for (const t of doc.treatments) {
          try {
            const treatment = await prisma.treatments.create({
              data: {
                doctor_id: created.id,
                name: t.name,
                price: t.price ?? Math.floor(50 + Math.random() * 200),
                currency: t.currency ?? 'PEN',
                duration_minutes: t.durationMinutes ?? 30,
              },
            });
            doctorTreatments.get(created.id)?.push(treatment.id);
          } catch {
            // Skip duplicate treatments
          }
        }
      }

      // Load availability as actual time slots
      if (doc.availability && doc.availability.length > 0) {
        for (const slot of doc.availability) {
          const startAt = createAvailabilityDateTime(slot.dayOfWeek, slot.startTime, true);
          const endAt = createAvailabilityDateTime(slot.dayOfWeek, slot.endTime, false);

          // Ensure end is after start
          if (endAt <= startAt) {
            endAt.setDate(endAt.getDate() + 1);
          }

          await prisma.doctor_availability.create({
            data: {
              doctor_id: created.id,
              start_at: startAt,
              end_at: endAt,
              modality: Math.random() > 0.3 ? 'in_person' : 'online',
            },
          });
        }
      }

      if ((i + 1) % 50 === 0) {
        console.log(`  Loaded ${i + 1}/${doctors.length} doctors`);
      }
    } catch (error: any) {
      console.error(`  Error loading doctor ${doc.name}: ${error.message}`);
    }
  }

  console.log(`  ✓ Loaded ${indexToDbId.size} doctors successfully`);
  return indexToDbId;
}

async function loadPatients(patients: Patient[]): Promise<Map<number, bigint>> {
  console.log(`\nLoading ${patients.length} patients into database...`);
  const indexToDbId = new Map<number, bigint>();

  for (let i = 0; i < patients.length; i++) {
    const patient = patients[i];

    try {
      const created = await prisma.patients.create({
        data: {
          full_name: `${patient.firstName} ${patient.lastName}`,
          document_number: generateDocumentNumber(),
          phone_number: patient.phone,
          email: patient.email,
        },
      });

      indexToDbId.set(i, created.id);
    } catch (error: any) {
      console.error(`  Error loading patient ${patient.firstName}: ${error.message}`);
    }
  }

  console.log(`  ✓ Loaded ${indexToDbId.size} patients successfully`);
  return indexToDbId;
}

async function loadAppointments(
  appointments: Appointment[],
  doctorMap: Map<number, bigint>,
  patientMap: Map<number, bigint>
): Promise<void> {
  console.log(`\nLoading ${appointments.length} appointments into database...`);
  let loaded = 0;

  // Get all treatments grouped by doctor
  const treatments = await prisma.treatments.findMany();
  const treatmentsByDoctor = new Map<string, bigint[]>();
  for (const t of treatments) {
    const doctorIdStr = t.doctor_id.toString();
    if (!treatmentsByDoctor.has(doctorIdStr)) {
      treatmentsByDoctor.set(doctorIdStr, []);
    }
    treatmentsByDoctor.get(doctorIdStr)?.push(t.id);
  }

  for (const apt of appointments) {
    const doctorId = doctorMap.get(apt.doctorIndex);
    const patientId = patientMap.get(apt.patientIndex);

    if (!doctorId || !patientId) continue;

    // Get a treatment for this doctor
    const doctorTreatments = treatmentsByDoctor.get(doctorId.toString());
    if (!doctorTreatments || doctorTreatments.length === 0) continue;

    const treatmentId = doctorTreatments[Math.floor(Math.random() * doctorTreatments.length)];

    const startAt = new Date(apt.startDateTime);
    const endAt = new Date(startAt.getTime() + 30 * 60 * 1000); // 30 minutes later

    // Map status
    let status: 'scheduled' | 'completed' | 'cancelled' = 'scheduled';
    if (apt.status === 'completed') status = 'completed';
    else if (apt.status === 'cancelled' || apt.status === 'no_show') status = 'cancelled';

    try {
      await prisma.appointments.create({
        data: {
          doctor_id: doctorId,
          patient_id: patientId,
          treatment_id: treatmentId,
          start_at: startAt,
          end_at: endAt,
          status: status,
        },
      });
      loaded++;
    } catch (error: any) {
      // Skip errors
    }
  }

  console.log(`  ✓ Loaded ${loaded} appointments successfully`);
}

async function main() {
  console.log('\n' + '='.repeat(60));
  console.log('DOCTORALIA DATA LOADER');
  console.log('Loading pre-scraped JSON data into PostgreSQL');
  console.log('='.repeat(60));

  const dataDir = path.join(process.cwd(), 'data');

  // Prefer doctors_final.json (with phones and clean addresses) over doctors.json
  let doctorsFile = path.join(dataDir, 'doctors_final.json');
  if (!fs.existsSync(doctorsFile)) {
    doctorsFile = path.join(dataDir, 'doctors.json');
  }
  const patientsFile = path.join(dataDir, 'patients.json');
  const appointmentsFile = path.join(dataDir, 'appointments.json');

  if (!fs.existsSync(doctorsFile)) {
    console.error('\n❌ Error: doctors.json not found!');
    console.error('Expected location:', doctorsFile);
    process.exit(1);
  }

  if (!fs.existsSync(patientsFile)) {
    console.error('\n❌ Error: patients.json not found!');
    process.exit(1);
  }

  if (!fs.existsSync(appointmentsFile)) {
    console.error('\n❌ Error: appointments.json not found!');
    process.exit(1);
  }

  console.log('\nReading JSON files...');
  const doctors: RawDoctor[] = JSON.parse(fs.readFileSync(doctorsFile, 'utf-8'));
  const patients: Patient[] = JSON.parse(fs.readFileSync(patientsFile, 'utf-8'));
  const appointments: Appointment[] = JSON.parse(fs.readFileSync(appointmentsFile, 'utf-8'));

  console.log(`  - doctors.json: ${doctors.length} records`);
  console.log(`  - patients.json: ${patients.length} records`);
  console.log(`  - appointments.json: ${appointments.length} records`);

  console.log('\nClearing existing data...');
  await prisma.appointments.deleteMany();
  await prisma.doctor_availability.deleteMany();
  await prisma.treatments.deleteMany();
  await prisma.patients.deleteMany();
  await prisma.doctors.deleteMany();
  console.log('  ✓ Database cleared');

  const doctorMap = await loadDoctors(doctors);
  const patientMap = await loadPatients(patients);
  await loadAppointments(appointments, doctorMap, patientMap);

  const stats = {
    doctors: await prisma.doctors.count(),
    treatments: await prisma.treatments.count(),
    availability: await prisma.doctor_availability.count(),
    patients: await prisma.patients.count(),
    appointments: await prisma.appointments.count(),
  };

  console.log('\n' + '='.repeat(60));
  console.log('DATA LOADING COMPLETE');
  console.log('='.repeat(60));
  console.log('\nDatabase Statistics:');
  console.log(`  - Doctors: ${stats.doctors}`);
  console.log(`  - Treatments: ${stats.treatments}`);
  console.log(`  - Availability slots: ${stats.availability}`);
  console.log(`  - Patients: ${stats.patients}`);
  console.log(`  - Appointments: ${stats.appointments}`);
  console.log('\n✓ All data loaded successfully!');

  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error('Fatal error:', error);
  await prisma.$disconnect();
  process.exit(1);
});
