import { AppointmentGenerator } from './AppointmentGenerator';
import { Logger } from '../../presentation/Logger';
import { Appointment, DoctorAvailability, Treatment } from '../../domain/entities';
import { AppointmentGenerationContext, DataGeneratorConfig } from '../../domain/interfaces';

describe('AppointmentGenerator', () => {
  let generator: AppointmentGenerator;
  let logger: Logger;
  let context: AppointmentGenerationContext;
  let config: DataGeneratorConfig;

  beforeEach(() => {
    logger = new Logger({ level: 'error' });
    generator = new AppointmentGenerator(logger);

    // Create test context
    const now = new Date();
    const startAt = new Date(now);
    startAt.setHours(9, 0, 0, 0);
    const endAt = new Date(now);
    endAt.setHours(18, 0, 0, 0);

    context = {
      doctors: [
        { id: BigInt(1), profileUrl: 'http://test.com/doc1' },
        { id: BigInt(2), profileUrl: 'http://test.com/doc2' },
      ],
      treatmentsByDoctor: new Map([
        [BigInt(1), [
          { id: BigInt(1), doctorId: BigInt(1), name: 'Consulta', durationMinutes: 30 },
          { id: BigInt(2), doctorId: BigInt(1), name: 'Revisión', durationMinutes: 15 },
        ] as Treatment[]],
        [BigInt(2), [
          { id: BigInt(3), doctorId: BigInt(2), name: 'Consulta', durationMinutes: 30 },
        ] as Treatment[]],
      ]),
      availabilityByDoctor: new Map([
        [BigInt(1), [
          { id: BigInt(1), doctorId: BigInt(1), startAt, endAt, modality: 'in_person' as const },
        ] as DoctorAvailability[]],
        [BigInt(2), [
          { id: BigInt(2), doctorId: BigInt(2), startAt, endAt, modality: 'online' as const },
        ] as DoctorAvailability[]],
      ]),
      patients: [
        { id: BigInt(1) },
        { id: BigInt(2) },
        { id: BigInt(3) },
      ],
    };

    config = {
      numPatients: 3,
      numAppointments: 10,
      statusDistribution: {
        completed: 0.7,
        scheduled: 0.2,
        cancelled: 0.1,
      },
    };
  });

  describe('generate', () => {
    it('should generate appointments', async () => {
      const result = await generator.generate(10, context, config);

      expect(result.count).toBeGreaterThan(0);
      expect(result.data.length).toBe(result.count);
    });

    it('should respect status distribution', async () => {
      const result = await generator.generate(100, context, config);

      const statusCounts = {
        completed: 0,
        scheduled: 0,
        cancelled: 0,
      };

      for (const apt of result.data) {
        statusCounts[apt.status]++;
      }

      // Allow some tolerance due to randomness and generation constraints
      const total = result.data.length;
      if (total > 0) {
        expect(statusCounts.completed / total).toBeGreaterThan(0.5);
      }
    });
  });

  describe('validateNoOverlap', () => {
    it('should detect overlapping appointments', () => {
      const existing: Appointment = {
        doctorId: BigInt(1),
        patientId: BigInt(1),
        treatmentId: BigInt(1),
        startAt: new Date('2024-03-15T10:00:00Z'),
        endAt: new Date('2024-03-15T10:30:00Z'),
        status: 'scheduled',
      };

      const overlapping: Appointment = {
        doctorId: BigInt(1),
        patientId: BigInt(2),
        treatmentId: BigInt(1),
        startAt: new Date('2024-03-15T10:15:00Z'),
        endAt: new Date('2024-03-15T10:45:00Z'),
        status: 'scheduled',
      };

      const result = generator.validateNoOverlap(overlapping, [existing]);
      expect(result).toBe(false);
    });

    it('should allow non-overlapping appointments', () => {
      const existing: Appointment = {
        doctorId: BigInt(1),
        patientId: BigInt(1),
        treatmentId: BigInt(1),
        startAt: new Date('2024-03-15T10:00:00Z'),
        endAt: new Date('2024-03-15T10:30:00Z'),
        status: 'scheduled',
      };

      const nonOverlapping: Appointment = {
        doctorId: BigInt(1),
        patientId: BigInt(2),
        treatmentId: BigInt(1),
        startAt: new Date('2024-03-15T11:00:00Z'),
        endAt: new Date('2024-03-15T11:30:00Z'),
        status: 'scheduled',
      };

      const result = generator.validateNoOverlap(nonOverlapping, [existing]);
      expect(result).toBe(true);
    });
  });

  describe('validateWithinAvailability', () => {
    it('should validate appointment within availability', () => {
      const availability: DoctorAvailability[] = [
        {
          doctorId: BigInt(1),
          startAt: new Date('2024-03-15T09:00:00Z'),
          endAt: new Date('2024-03-15T18:00:00Z'),
          modality: 'in_person',
        },
      ];

      const appointment: Appointment = {
        doctorId: BigInt(1),
        patientId: BigInt(1),
        treatmentId: BigInt(1),
        startAt: new Date('2024-03-15T10:00:00Z'),
        endAt: new Date('2024-03-15T10:30:00Z'),
        status: 'scheduled',
      };

      const result = generator.validateWithinAvailability(appointment, availability);
      expect(result).toBe(true);
    });

    it('should reject appointment outside availability', () => {
      const availability: DoctorAvailability[] = [
        {
          doctorId: BigInt(1),
          startAt: new Date('2024-03-15T09:00:00Z'),
          endAt: new Date('2024-03-15T12:00:00Z'),
          modality: 'in_person',
        },
      ];

      const appointment: Appointment = {
        doctorId: BigInt(1),
        patientId: BigInt(1),
        treatmentId: BigInt(1),
        startAt: new Date('2024-03-15T14:00:00Z'),
        endAt: new Date('2024-03-15T14:30:00Z'),
        status: 'scheduled',
      };

      const result = generator.validateWithinAvailability(appointment, availability);
      expect(result).toBe(false);
    });
  });
});
