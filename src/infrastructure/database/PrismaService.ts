import { PrismaClient } from '@prisma/client';
import { Logger } from '../../presentation/Logger';

/**
 * Prisma service singleton
 * Manages database connection and provides access to repositories
 */
export class PrismaService {
  private static instance: PrismaService;
  private client: PrismaClient;
  private logger: Logger;
  private isConnected = false;

  private constructor(logger: Logger) {
    this.logger = logger;
    this.client = new PrismaClient({
      log: [
        { level: 'query', emit: 'event' },
        { level: 'error', emit: 'stdout' },
        { level: 'warn', emit: 'stdout' },
      ],
    });

    // Log queries in debug mode (disabled for multiSchema compatibility)
    // this.client.$on('query', (e) => {
    //   this.logger.debug(`Query: ${e.query} - Duration: ${e.duration}ms`);
    // });
  }

  /**
   * Gets the singleton instance
   */
  static getInstance(logger: Logger): PrismaService {
    if (!PrismaService.instance) {
      PrismaService.instance = new PrismaService(logger);
    }
    return PrismaService.instance;
  }

  /**
   * Connects to the database
   */
  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    try {
      this.logger.info('Connecting to database...');
      await this.client.$connect();
      this.isConnected = true;
      this.logger.info('Database connected successfully');
    } catch (error) {
      this.logger.error(`Failed to connect to database: ${error}`);
      throw error;
    }
  }

  /**
   * Disconnects from the database
   */
  async disconnect(): Promise<void> {
    if (!this.isConnected) {
      return;
    }

    try {
      await this.client.$disconnect();
      this.isConnected = false;
      this.logger.info('Database disconnected');
    } catch (error) {
      this.logger.error(`Error disconnecting from database: ${error}`);
      throw error;
    }
  }

  /**
   * Gets the Prisma client
   */
  getClient(): PrismaClient {
    return this.client;
  }

  /**
   * Executes operations within a transaction
   */
  async executeTransaction<T>(operations: (client: PrismaClient) => Promise<T>): Promise<T> {
    return this.client.$transaction(async (tx) => {
      return operations(tx as unknown as PrismaClient);
    });
  }

  /**
   * Creates the schema if it doesn't exist
   */
  async ensureSchema(): Promise<void> {
    try {
      await this.client.$executeRawUnsafe('CREATE SCHEMA IF NOT EXISTS clinic');
      this.logger.info('Schema "clinic" ensured');
    } catch (error) {
      this.logger.warn(`Schema creation warning: ${error}`);
    }
  }

  /**
   * Checks database health
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Gets database statistics
   */
  async getStats(): Promise<{
    doctors: number;
    treatments: number;
    availability: number;
    patients: number;
    appointments: number;
  }> {
    const [doctors, treatments, availability, patients, appointments] = await Promise.all([
      this.client.doctors.count(),
      this.client.treatments.count(),
      this.client.doctor_availability.count(),
      this.client.patients.count(),
      this.client.appointments.count(),
    ]);

    return {
      doctors,
      treatments,
      availability,
      patients,
      appointments,
    };
  }

  /**
   * Clears all data from the database (for testing/reset)
   */
  async clearAllData(): Promise<void> {
    this.logger.warn('Clearing all data from database...');

    // Delete in order respecting foreign keys
    await this.client.appointments.deleteMany();
    await this.client.patients.deleteMany();
    await this.client.doctor_availability.deleteMany();
    await this.client.treatments.deleteMany();
    await this.client.doctors.deleteMany();

    this.logger.info('All data cleared');
  }
}
