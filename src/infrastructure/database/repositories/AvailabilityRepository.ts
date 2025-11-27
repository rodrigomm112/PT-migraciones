import { PrismaClient, doctor_availability, visit_modality } from '@prisma/client';
import { AvailabilityCreateInput } from '../../../domain/entities';
import { IRepository } from '../../../domain/interfaces';

/**
 * Repository for DoctorAvailability entity
 */
export class AvailabilityRepository implements IRepository<doctor_availability, AvailabilityCreateInput> {
  constructor(private client: PrismaClient) {}

  /**
   * Creates a new availability slot
   */
  async create(data: AvailabilityCreateInput): Promise<doctor_availability> {
    return this.client.doctor_availability.create({
      data: {
        doctor_id: data.doctor_id,
        start_at: data.start_at,
        end_at: data.end_at,
        modality: data.modality as visit_modality,
      },
    });
  }

  /**
   * Creates multiple availability slots
   */
  async createMany(data: AvailabilityCreateInput[]): Promise<{ count: number }> {
    return this.client.doctor_availability.createMany({
      data: data.map(a => ({
        doctor_id: a.doctor_id,
        start_at: a.start_at,
        end_at: a.end_at,
        modality: a.modality as visit_modality,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Finds an availability slot by ID
   */
  async findById(id: bigint): Promise<doctor_availability | null> {
    return this.client.doctor_availability.findUnique({
      where: { id },
    });
  }

  /**
   * Finds all availability slots
   */
  async findAll(): Promise<doctor_availability[]> {
    return this.client.doctor_availability.findMany();
  }

  /**
   * Counts all availability slots
   */
  async count(): Promise<number> {
    return this.client.doctor_availability.count();
  }

  /**
   * Deletes all availability slots
   */
  async deleteAll(): Promise<{ count: number }> {
    return this.client.doctor_availability.deleteMany();
  }

  /**
   * Finds availability by doctor ID
   */
  async findByDoctorId(doctorId: bigint): Promise<doctor_availability[]> {
    return this.client.doctor_availability.findMany({
      where: { doctor_id: doctorId },
      orderBy: { start_at: 'asc' },
    });
  }

  /**
   * Finds availability within a date range
   */
  async findByDateRange(
    doctorId: bigint,
    startDate: Date,
    endDate: Date
  ): Promise<doctor_availability[]> {
    return this.client.doctor_availability.findMany({
      where: {
        doctor_id: doctorId,
        start_at: { gte: startDate },
        end_at: { lte: endDate },
      },
      orderBy: { start_at: 'asc' },
    });
  }

  /**
   * Deletes availability for a doctor
   */
  async deleteByDoctorId(doctorId: bigint): Promise<{ count: number }> {
    return this.client.doctor_availability.deleteMany({
      where: { doctor_id: doctorId },
    });
  }
}
