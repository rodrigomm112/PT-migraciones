import { Patient, Appointment, DoctorAvailability, Treatment } from '../entities';

/**
 * Configuration for data generation
 */
export interface DataGeneratorConfig {
  /** Number of patients to generate */
  numPatients: number;
  /** Number of appointments to generate */
  numAppointments: number;
  /** Distribution of appointment statuses */
  statusDistribution: {
    completed: number;
    scheduled: number;
    cancelled: number;
  };
  /** Seed for random generation (for reproducibility) */
  seed?: number;
}

/**
 * Context for appointment generation
 */
export interface AppointmentGenerationContext {
  /** Available doctors with their IDs */
  doctors: Array<{ id: bigint; profileUrl: string }>;
  /** Available treatments mapped by doctor ID */
  treatmentsByDoctor: Map<bigint, Treatment[]>;
  /** Availability slots mapped by doctor ID */
  availabilityByDoctor: Map<bigint, DoctorAvailability[]>;
  /** Generated patients */
  patients: Array<{ id: bigint }>;
}

/**
 * Result of data generation
 */
export interface GenerationResult<T> {
  /** Generated data */
  data: T[];
  /** Number of items generated */
  count: number;
  /** Time taken in milliseconds */
  durationMs: number;
  /** Any warnings during generation */
  warnings: string[];
}

/**
 * Progress callback for generation operations
 */
export type GenerationProgressCallback = (current: number, total: number, message: string) => void;

/**
 * Interface for patient data generator
 */
export interface IPatientGenerator {
  /**
   * Generates fictitious patient data
   * @param count - Number of patients to generate
   * @param onProgress - Progress callback
   */
  generate(
    count: number,
    onProgress?: GenerationProgressCallback
  ): Promise<GenerationResult<Patient>>;
}

/**
 * Interface for appointment data generator
 */
export interface IAppointmentGenerator {
  /**
   * Generates fictitious appointments based on real doctor data
   * @param count - Number of appointments to generate
   * @param context - Context with doctors, treatments, and availability
   * @param config - Generation configuration
   * @param onProgress - Progress callback
   */
  generate(
    count: number,
    context: AppointmentGenerationContext,
    config: DataGeneratorConfig,
    onProgress?: GenerationProgressCallback
  ): Promise<GenerationResult<Appointment>>;

  /**
   * Validates that an appointment doesn't overlap with existing ones
   * @param appointment - Appointment to validate
   * @param existingAppointments - List of existing appointments
   */
  validateNoOverlap(
    appointment: Appointment,
    existingAppointments: Appointment[]
  ): boolean;

  /**
   * Validates that an appointment falls within doctor availability
   * @param appointment - Appointment to validate
   * @param availability - Doctor's availability slots
   */
  validateWithinAvailability(
    appointment: Appointment,
    availability: DoctorAvailability[]
  ): boolean;
}
