import { PrismaClient, appointments, appointment_status } from '@prisma/client';
import { AppointmentCreateInput } from '../../../domain/entities';
import { IRepository } from '../../../domain/interfaces';

/**
 * Repository for Appointment entity
 */
export class AppointmentRepository implements IRepository<appointments, AppointmentCreateInput> {
  constructor(private client: PrismaClient) {}

  /**
   * Creates a new appointment
   */
  async create(data: AppointmentCreateInput): Promise<appointments> {
    return this.client.appointments.create({
      data: {
        doctor_id: data.doctor_id,
        patient_id: data.patient_id,
        treatment_id: data.treatment_id,
        start_at: data.start_at,
        end_at: data.end_at,
        status: data.status as appointment_status,
      },
    });
  }

  /**
   * Creates multiple appointments
   */
  async createMany(data: AppointmentCreateInput[]): Promise<{ count: number }> {
    return this.client.appointments.createMany({
      data: data.map(a => ({
        doctor_id: a.doctor_id,
        patient_id: a.patient_id,
        treatment_id: a.treatment_id,
        start_at: a.start_at,
        end_at: a.end_at,
        status: a.status as appointment_status,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Finds an appointment by ID
   */
  async findById(id: bigint): Promise<appointments | null> {
    return this.client.appointments.findUnique({
      where: { id },
    });
  }

  /**
   * Finds all appointments
   */
  async findAll(): Promise<appointments[]> {
    return this.client.appointments.findMany();
  }

  /**
   * Counts all appointments
   */
  async count(): Promise<number> {
    return this.client.appointments.count();
  }

  /**
   * Deletes all appointments
   */
  async deleteAll(): Promise<{ count: number }> {
    return this.client.appointments.deleteMany();
  }

  /**
   * Finds appointments by doctor ID
   */
  async findByDoctorId(doctorId: bigint): Promise<appointments[]> {
    return this.client.appointments.findMany({
      where: { doctor_id: doctorId },
      orderBy: { start_at: 'asc' },
    });
  }

  /**
   * Finds appointments by patient ID
   */
  async findByPatientId(patientId: bigint): Promise<appointments[]> {
    return this.client.appointments.findMany({
      where: { patient_id: patientId },
      orderBy: { start_at: 'asc' },
    });
  }

  /**
   * Finds appointments within a date range for a doctor
   */
  async findByDateRange(
    doctorId: bigint,
    startDate: Date,
    endDate: Date
  ): Promise<appointments[]> {
    return this.client.appointments.findMany({
      where: {
        doctor_id: doctorId,
        start_at: { gte: startDate },
        end_at: { lte: endDate },
      },
      orderBy: { start_at: 'asc' },
    });
  }

  /**
   * Counts appointments by status
   */
  async countByStatus(): Promise<{ status: string; count: number }[]> {
    const result = await this.client.appointments.groupBy({
      by: ['status'],
      _count: { status: true },
    });

    return result.map(r => ({
      status: r.status,
      count: r._count.status,
    }));
  }

  /**
   * Checks if there's an overlapping appointment for a doctor
   */
  async hasOverlap(
    doctorId: bigint,
    startAt: Date,
    endAt: Date,
    excludeId?: bigint
  ): Promise<boolean> {
    const where: {
      doctor_id: bigint;
      id?: { not: bigint };
      OR: Array<{
        AND: Array<{ start_at?: { lte?: Date; gte?: Date }; end_at?: { gte?: Date; lte?: Date } }>;
      }>;
    } = {
      doctor_id: doctorId,
      OR: [
        {
          AND: [{ start_at: { lte: startAt } }, { end_at: { gte: startAt } }],
        },
        {
          AND: [{ start_at: { lte: endAt } }, { end_at: { gte: endAt } }],
        },
        {
          AND: [{ start_at: { gte: startAt } }, { end_at: { lte: endAt } }],
        },
      ],
    };

    if (excludeId) {
      where.id = { not: excludeId };
    }

    const count = await this.client.appointments.count({ where });
    return count > 0;
  }
}
