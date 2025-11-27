import { PrismaClient, doctors } from '@prisma/client';
import { DoctorCreateInput } from '../../../domain/entities';
import { IRepository } from '../../../domain/interfaces';

/**
 * Repository for Doctor entity
 */
export class DoctorRepository implements IRepository<doctors, DoctorCreateInput> {
  constructor(private client: PrismaClient) {}

  /**
   * Creates a new doctor
   */
  async create(data: DoctorCreateInput): Promise<doctors> {
    return this.client.doctors.create({
      data: {
        full_name: data.full_name,
        specialty: data.specialty,
        city: data.city,
        address: data.address,
        phone_country_code: data.phone_country_code,
        phone_number: data.phone_number,
        rating: data.rating,
        review_count: data.review_count,
        source_profile_url: data.source_profile_url,
      },
    });
  }

  /**
   * Creates multiple doctors
   */
  async createMany(data: DoctorCreateInput[]): Promise<{ count: number }> {
    return this.client.doctors.createMany({
      data: data.map(d => ({
        full_name: d.full_name,
        specialty: d.specialty,
        city: d.city,
        address: d.address,
        phone_country_code: d.phone_country_code,
        phone_number: d.phone_number,
        rating: d.rating,
        review_count: d.review_count,
        source_profile_url: d.source_profile_url,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * Finds a doctor by ID
   */
  async findById(id: bigint): Promise<doctors | null> {
    return this.client.doctors.findUnique({
      where: { id },
    });
  }

  /**
   * Finds all doctors
   */
  async findAll(): Promise<doctors[]> {
    return this.client.doctors.findMany();
  }

  /**
   * Counts all doctors
   */
  async count(): Promise<number> {
    return this.client.doctors.count();
  }

  /**
   * Deletes all doctors
   */
  async deleteAll(): Promise<{ count: number }> {
    return this.client.doctors.deleteMany();
  }

  /**
   * Finds a doctor by profile URL
   */
  async findByProfileUrl(url: string): Promise<doctors | null> {
    return this.client.doctors.findFirst({
      where: { source_profile_url: url },
    });
  }

  /**
   * Finds doctors by city
   */
  async findByCity(city: string): Promise<doctors[]> {
    return this.client.doctors.findMany({
      where: { city },
    });
  }

  /**
   * Creates or updates a doctor based on profile URL
   */
  async upsert(data: DoctorCreateInput): Promise<doctors> {
    const existing = await this.findByProfileUrl(data.source_profile_url);

    if (existing) {
      return this.client.doctors.update({
        where: { id: existing.id },
        data: {
          full_name: data.full_name,
          specialty: data.specialty,
          city: data.city,
          address: data.address,
          phone_country_code: data.phone_country_code,
          phone_number: data.phone_number,
          rating: data.rating,
          review_count: data.review_count,
        },
      });
    }

    return this.create(data);
  }
}
