/**
 * Patient Data Generator
 * Generates fictitious patient data for testing
 */

import { faker } from '@faker-js/faker';
import { ScraperPatient as Patient } from '../../domain/entities';

export interface PatientGeneratorConfig {
  cities: string[];
}

const DEFAULT_CONFIG: PatientGeneratorConfig = {
  cities: ['Lima', 'Arequipa', 'Cusco', 'Trujillo', 'Chiclayo'],
};

export class PatientDataGenerator {
  private config: PatientGeneratorConfig;

  constructor(config: Partial<PatientGeneratorConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Generates fictitious patients
   */
  generate(count: number): Patient[] {
    const patients: Patient[] = [];

    for (let i = 0; i < count; i++) {
      patients.push(this.generatePatient());
    }

    return patients;
  }

  /**
   * Generates a single patient
   */
  private generatePatient(): Patient {
    return {
      id: faker.string.uuid().substring(0, 20),
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      documentNumber: faker.string.numeric(8), // DNI peruano de 8 dígitos
      email: faker.internet.email(),
      phone: `9${faker.string.numeric(8)}`,
      phoneCountryCode: '+51',
      dateOfBirth: faker.date.between({ from: '1950-01-01', to: '2005-12-31' }).toISOString().split('T')[0],
      gender: faker.helpers.arrayElement(['male', 'female']),
      address: faker.location.streetAddress(),
      city: faker.helpers.arrayElement(this.config.cities),
    };
  }
}
