import { PrismaClient, patients } from '@prisma/client';
import { PatientCreateInput } from '../../../domain/entities';
import { IRepository } from '../../../domain/interfaces';

/**
 * Repository for Patient entity
 */
export class PatientRepository implements IRepository<patients, PatientCreateInput> {
  constructor(private client: PrismaClient) {}

  /**
   * Creates a new patient
   */
  async create(data: PatientCreateInput): Promise<patients> {
    return this.client.patients.create({
      data: {
        full_name: data.full_name,
        document_number: data.document_number,
        phone_number: data.phone_number,
        email: data.email,
      },
    });
  }

  /**
   * Creates multiple patients
   */
  async createMany(data: PatientCreateInput[]): Promise<{ count: number }> {
    return this.client.patients.createMany({
      data: data.map(p => ({
        full_name: p.full_name,
        document_number: p.document_number,
        phone_number: p.phone_number,
        email: p.email,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Finds a patient by ID
   */
  async findById(id: bigint): Promise<patients | null> {
    return this.client.patients.findUnique({
      where: { id },
    });
  }

  /**
   * Finds all patients
   */
  async findAll(): Promise<patients[]> {
    return this.client.patients.findMany();
  }

  /**
   * Counts all patients
   */
  async count(): Promise<number> {
    return this.client.patients.count();
  }

  /**
   * Deletes all patients
   */
  async deleteAll(): Promise<{ count: number }> {
    return this.client.patients.deleteMany();
  }

  /**
   * Finds a patient by document number
   */
  async findByDocumentNumber(documentNumber: string): Promise<patients | null> {
    return this.client.patients.findFirst({
      where: { document_number: documentNumber },
    });
  }

  /**
   * Finds a patient by email
   */
  async findByEmail(email: string): Promise<patients | null> {
    return this.client.patients.findFirst({
      where: { email },
    });
  }
}
