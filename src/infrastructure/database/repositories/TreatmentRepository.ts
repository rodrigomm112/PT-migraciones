import { PrismaClient, treatments } from '@prisma/client';
import { TreatmentCreateInput } from '../../../domain/entities';
import { IRepository } from '../../../domain/interfaces';

/**
 * Repository for Treatment entity
 */
export class TreatmentRepository implements IRepository<treatments, TreatmentCreateInput> {
  constructor(private client: PrismaClient) {}

  /**
   * Creates a new treatment
   */
  async create(data: TreatmentCreateInput): Promise<treatments> {
    return this.client.treatments.create({
      data: {
        doctor_id: data.doctor_id,
        name: data.name,
        price: data.price,
        currency: data.currency,
        duration_minutes: data.duration_minutes,
      },
    });
  }

  /**
   * Creates multiple treatments
   */
  async createMany(data: TreatmentCreateInput[]): Promise<{ count: number }> {
    return this.client.treatments.createMany({
      data: data.map(t => ({
        doctor_id: t.doctor_id,
        name: t.name,
        price: t.price,
        currency: t.currency,
        duration_minutes: t.duration_minutes,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Finds a treatment by ID
   */
  async findById(id: bigint): Promise<treatments | null> {
    return this.client.treatments.findUnique({
      where: { id },
    });
  }

  /**
   * Finds all treatments
   */
  async findAll(): Promise<treatments[]> {
    return this.client.treatments.findMany();
  }

  /**
   * Counts all treatments
   */
  async count(): Promise<number> {
    return this.client.treatments.count();
  }

  /**
   * Deletes all treatments
   */
  async deleteAll(): Promise<{ count: number }> {
    return this.client.treatments.deleteMany();
  }

  /**
   * Finds treatments by doctor ID
   */
  async findByDoctorId(doctorId: bigint): Promise<treatments[]> {
    return this.client.treatments.findMany({
      where: { doctor_id: doctorId },
    });
  }

  /**
   * Creates or updates a treatment
   */
  async upsert(data: TreatmentCreateInput): Promise<treatments> {
    return this.client.treatments.upsert({
      where: {
        ux_treatments_doctor_name: {
          doctor_id: data.doctor_id,
          name: data.name,
        },
      },
      update: {
        price: data.price,
        currency: data.currency,
        duration_minutes: data.duration_minutes,
      },
      create: {
        doctor_id: data.doctor_id,
        name: data.name,
        price: data.price,
        currency: data.currency,
        duration_minutes: data.duration_minutes,
      },
    });
  }
}
