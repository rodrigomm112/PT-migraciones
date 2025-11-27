import { faker } from '@faker-js/faker';
import { Patient, GeneratedPatient } from '../../domain/entities';
import {
  IPatientGenerator,
  GenerationResult,
  GenerationProgressCallback,
} from '../../domain/interfaces';
import { Logger } from '../../presentation/Logger';

/**
 * Generator for fictitious patient data
 * Uses Faker.js to create realistic patient information
 */
export class PatientGenerator implements IPatientGenerator {
  private logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
    // Faker v8+ uses setLocale method or fakerES import
    // Keeping default locale as faker.locale is deprecated
  }

  /**
   * Generates fictitious patient data
   */
  async generate(
    count: number,
    onProgress?: GenerationProgressCallback
  ): Promise<GenerationResult<Patient>> {
    const startTime = Date.now();
    const patients: Patient[] = [];
    const warnings: string[] = [];

    this.logger.info(`Generating ${count} patients...`);

    for (let i = 0; i < count; i++) {
      try {
        const patient = this.generatePatient();
        patients.push(patient);

        if (onProgress && i % 10 === 0) {
          onProgress(i + 1, count, `Generated patient ${i + 1}/${count}`);
        }
      } catch (error) {
        const message = `Error generating patient ${i + 1}: ${error}`;
        warnings.push(message);
        this.logger.warn(message);
      }
    }

    const durationMs = Date.now() - startTime;
    this.logger.info(`Generated ${patients.length} patients in ${durationMs}ms`);

    return {
      data: patients,
      count: patients.length,
      durationMs,
      warnings,
    };
  }

  /**
   * Generates a single patient
   */
  private generatePatient(): Patient {
    const firstName = faker.person.firstName();
    const lastName = faker.person.lastName();
    const secondLastName = faker.person.lastName();

    return {
      fullName: `${firstName} ${lastName} ${secondLastName}`,
      documentNumber: this.generateDNI(),
      phoneNumber: this.generatePeruvianPhone(),
      email: faker.internet.email({
        firstName: firstName.toLowerCase(),
        lastName: lastName.toLowerCase(),
        provider: faker.helpers.arrayElement(['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com']),
      }),
    };
  }

  /**
   * Generates a Peruvian DNI (8 digits)
   */
  private generateDNI(): string {
    return faker.string.numeric({ length: 8 });
  }

  /**
   * Generates a Peruvian phone number
   */
  private generatePeruvianPhone(): string {
    const prefixes = ['9', '99', '98', '97', '96', '95', '94', '93', '92', '91'];
    const prefix = faker.helpers.arrayElement(prefixes);
    const rest = faker.string.numeric({ length: 9 - prefix.length });
    return prefix + rest;
  }

  /**
   * Converts patients to JSON format for storage
   */
  toJSON(patients: Patient[]): GeneratedPatient[] {
    const timestamp = new Date().toISOString();
    return patients.map(p => ({
      fullName: p.fullName,
      documentNumber: p.documentNumber ?? '',
      phoneNumber: p.phoneNumber ?? '',
      email: p.email ?? '',
      generatedAt: timestamp,
    }));
  }
}
