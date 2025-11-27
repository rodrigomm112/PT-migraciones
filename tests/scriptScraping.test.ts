/**
 * Tests for scrapeUnified.ts
 *
 * These tests verify the data generation functions without actually scraping.
 * Run with: npm test
 */

import { faker } from '@faker-js/faker';

// Mock interfaces matching scrapeUnified.ts
interface Treatment {
  id: number;
  name: string;
  price: number;
  currency: string;
  durationMinutes: number | null;
  modality: 'online' | 'presencial';
  earliestAvailableDate: string | null;
}

interface AvailabilitySlot {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  modality: 'online' | 'presencial';
}

interface Doctor {
  id: string;
  name: string;
  specialty: string;
  city: string;
  profileUrl: string;
  phoneNumber: string | null;
  phoneCountryCode: string;
  address: string | null;
  rating: number | null;
  reviewCount: number | null;
  treatments: Treatment[];
  availability: AvailabilitySlot[];
}

interface Patient {
  id: string;
  firstName: string;
  lastName: string;
  documentNumber: string;
  email: string;
  phone: string;
  phoneCountryCode: string;
  dateOfBirth: string;
  gender: string;
  address: string;
  city: string;
}

interface Appointment {
  id: string;
  doctorIndex: number;
  patientIndex: number;
  treatmentIndex: number;
  startDateTime: string;
  endDateTime: string;
  status: 'scheduled' | 'completed' | 'cancelled' | 'no_show';
  reason: string;
}

// Helper functions (copied from scrapeUnified.ts for testing)
function generatePatients(count: number): Patient[] {
  const patients: Patient[] = [];
  const cities = ['Lima', 'Arequipa', 'Cusco', 'Trujillo', 'Chiclayo'];

  for (let i = 0; i < count; i++) {
    patients.push({
      id: faker.string.uuid().substring(0, 20),
      firstName: faker.person.firstName(),
      lastName: faker.person.lastName(),
      documentNumber: faker.string.numeric(8),
      email: faker.internet.email(),
      phone: `9${faker.string.numeric(8)}`,
      phoneCountryCode: '+51',
      dateOfBirth: faker.date.between({ from: '1950-01-01', to: '2005-12-31' }).toISOString().split('T')[0],
      gender: faker.helpers.arrayElement(['male', 'female']),
      address: faker.location.streetAddress(),
      city: faker.helpers.arrayElement(cities),
    });
  }

  return patients;
}

function generateAppointments(doctors: Doctor[], patientCount: number, count: number): Appointment[] {
  const appointments: Appointment[] = [];
  const statuses: Array<'scheduled' | 'completed' | 'cancelled' | 'no_show'> = ['scheduled', 'completed', 'cancelled', 'no_show'];
  const reasons = ['Consulta general', 'Control', 'Primera visita', 'Seguimiento', 'Emergencia'];

  for (let i = 0; i < count; i++) {
    const doctorIndex = faker.number.int({ min: 0, max: doctors.length - 1 });
    const doctor = doctors[doctorIndex];
    const treatmentIndex = doctor.treatments.length > 0
      ? faker.number.int({ min: 0, max: doctor.treatments.length - 1 })
      : 0;
    const treatment = doctor.treatments[treatmentIndex];

    const slot = doctor.availability.length > 0
      ? faker.helpers.arrayElement(doctor.availability)
      : { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', modality: 'presencial' as const };

    const baseDate = faker.date.between({ from: '2024-01-01', to: '2025-12-31' });
    const currentDay = baseDate.getDay() || 7;
    const daysToAdd = (slot.dayOfWeek - currentDay + 7) % 7;
    baseDate.setDate(baseDate.getDate() + daysToAdd);

    const startHour = parseInt(slot.startTime.split(':')[0]);
    const endHour = parseInt(slot.endTime.split(':')[0]);
    const appointmentHour = faker.number.int({ min: startHour, max: Math.max(startHour, endHour - 1) });
    baseDate.setHours(appointmentHour, faker.helpers.arrayElement([0, 30]), 0, 0);

    const durationMinutes = treatment?.durationMinutes || 30;
    const endDate = new Date(baseDate.getTime() + durationMinutes * 60 * 1000);

    appointments.push({
      id: faker.string.uuid().substring(0, 20),
      doctorIndex,
      patientIndex: faker.number.int({ min: 0, max: patientCount - 1 }),
      treatmentIndex,
      startDateTime: baseDate.toISOString(),
      endDateTime: endDate.toISOString(),
      status: faker.helpers.arrayElement(statuses),
      reason: treatment?.name || faker.helpers.arrayElement(reasons),
    });
  }

  return appointments;
}

// Mock doctors for testing
function createMockDoctors(count: number): Doctor[] {
  const doctors: Doctor[] = [];
  const specialties = ['Cardiólogo', 'Dermatólogo', 'Pediatra'];
  const cities = ['Lima', 'Arequipa', 'Cusco'];

  for (let i = 0; i < count; i++) {
    doctors.push({
      id: faker.string.uuid().substring(0, 20),
      name: `Dr. ${faker.person.fullName()}`,
      specialty: faker.helpers.arrayElement(specialties),
      city: faker.helpers.arrayElement(cities),
      profileUrl: `https://www.doctoralia.pe/doctor-${i}`,
      phoneNumber: `9${faker.string.numeric(8)}`,
      phoneCountryCode: '+51',
      address: faker.location.streetAddress(),
      rating: faker.number.float({ min: 3, max: 5, fractionDigits: 1 }),
      reviewCount: faker.number.int({ min: 10, max: 500 }),
      treatments: [
        {
          id: 1,
          name: 'Consulta general',
          price: faker.number.int({ min: 80, max: 300 }),
          currency: 'PEN',
          durationMinutes: 30,
          modality: 'presencial',
          earliestAvailableDate: null,
        },
        {
          id: 2,
          name: 'Consulta online',
          price: faker.number.int({ min: 60, max: 200 }),
          currency: 'PEN',
          durationMinutes: 30,
          modality: 'online',
          earliestAvailableDate: null,
        },
      ],
      availability: [
        { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', modality: 'presencial' },
        { dayOfWeek: 3, startTime: '10:00', endTime: '18:00', modality: 'presencial' },
        { dayOfWeek: 5, startTime: '08:00', endTime: '14:00', modality: 'online' },
      ],
    });
  }

  return doctors;
}

// ============================================
// TESTS
// ============================================

describe('Patient Generation', () => {
  test('should generate the correct number of patients', () => {
    const patients = generatePatients(100);
    expect(patients).toHaveLength(100);
  });

  test('patients should have all required fields', () => {
    const patients = generatePatients(5);

    patients.forEach(patient => {
      expect(patient.id).toBeDefined();
      expect(patient.firstName).toBeDefined();
      expect(patient.lastName).toBeDefined();
      expect(patient.documentNumber).toMatch(/^\d{8}$/); // 8-digit DNI
      expect(patient.email).toContain('@');
      expect(patient.phone).toMatch(/^9\d{8}$/); // Peruvian mobile
      expect(patient.phoneCountryCode).toBe('+51');
      expect(patient.dateOfBirth).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(['male', 'female']).toContain(patient.gender);
      expect(patient.address).toBeDefined();
      expect(patient.city).toBeDefined();
    });
  });

  test('patient cities should be valid Peruvian cities', () => {
    const validCities = ['Lima', 'Arequipa', 'Cusco', 'Trujillo', 'Chiclayo'];
    const patients = generatePatients(20);

    patients.forEach(patient => {
      expect(validCities).toContain(patient.city);
    });
  });
});

describe('Appointment Generation', () => {
  const mockDoctors = createMockDoctors(10);

  test('should generate the correct number of appointments', () => {
    const appointments = generateAppointments(mockDoctors, 100, 100);
    expect(appointments).toHaveLength(100);
  });

  test('appointments should have all required fields', () => {
    const appointments = generateAppointments(mockDoctors, 100, 10);

    appointments.forEach(apt => {
      expect(apt.id).toBeDefined();
      expect(apt.doctorIndex).toBeGreaterThanOrEqual(0);
      expect(apt.doctorIndex).toBeLessThan(mockDoctors.length);
      expect(apt.patientIndex).toBeGreaterThanOrEqual(0);
      expect(apt.patientIndex).toBeLessThan(100);
      expect(apt.treatmentIndex).toBeGreaterThanOrEqual(0);
      expect(apt.startDateTime).toBeDefined();
      expect(apt.endDateTime).toBeDefined();
      expect(['scheduled', 'completed', 'cancelled', 'no_show']).toContain(apt.status);
      expect(apt.reason).toBeDefined();
    });
  });

  test('appointment endDateTime should be after startDateTime', () => {
    const appointments = generateAppointments(mockDoctors, 100, 20);

    appointments.forEach(apt => {
      const start = new Date(apt.startDateTime);
      const end = new Date(apt.endDateTime);
      expect(end.getTime()).toBeGreaterThan(start.getTime());
    });
  });

  test('appointment times should be within business hours', () => {
    const appointments = generateAppointments(mockDoctors, 100, 50);

    appointments.forEach(apt => {
      const start = new Date(apt.startDateTime);
      const hour = start.getHours();
      expect(hour).toBeGreaterThanOrEqual(8);
      expect(hour).toBeLessThanOrEqual(20);
    });
  });
});

describe('Mock Doctor Data', () => {
  test('mock doctors should have valid structure', () => {
    const doctors = createMockDoctors(5);

    doctors.forEach(doctor => {
      expect(doctor.id).toBeDefined();
      expect(doctor.name).toContain('Dr.');
      expect(doctor.specialty).toBeDefined();
      expect(doctor.city).toBeDefined();
      expect(doctor.profileUrl).toContain('doctoralia.pe');
      expect(doctor.phoneCountryCode).toBe('+51');
      expect(doctor.treatments.length).toBeGreaterThan(0);
      expect(doctor.availability.length).toBeGreaterThan(0);
    });
  });

  test('treatments should have valid prices in PEN', () => {
    const doctors = createMockDoctors(3);

    doctors.forEach(doctor => {
      doctor.treatments.forEach(treatment => {
        expect(treatment.currency).toBe('PEN');
        expect(treatment.price).toBeGreaterThan(0);
        expect(['online', 'presencial']).toContain(treatment.modality);
      });
    });
  });

  test('availability should have valid day of week', () => {
    const doctors = createMockDoctors(3);

    doctors.forEach(doctor => {
      doctor.availability.forEach(slot => {
        expect(slot.dayOfWeek).toBeGreaterThanOrEqual(1);
        expect(slot.dayOfWeek).toBeLessThanOrEqual(7);
        expect(slot.startTime).toMatch(/^\d{2}:\d{2}$/);
        expect(slot.endTime).toMatch(/^\d{2}:\d{2}$/);
      });
    });
  });
});

// ============================================
// UTILITY FUNCTION TESTS
// ============================================

describe('Utility Functions', () => {
  // Test formatSpecialty
  const formatSpecialty = (specialty: string): string => {
    const specialtyMap: Record<string, string> = {
      'cardiologo': 'Cardiólogo',
      'dermatologo': 'Dermatólogo',
      'gastroenterologo': 'Gastroenterólogo',
      'ginecologo': 'Ginecólogo',
      'neurologo': 'Neurólogo',
      'nutricionista': 'Nutricionista',
      'oftalmologo': 'Oftalmólogo',
      'pediatra': 'Pediatra',
      'psicologo': 'Psicólogo',
      'traumatologo': 'Traumatólogo',
    };
    const key = specialty.toLowerCase().replace(/[áéíóú]/g, match => {
      const map: Record<string, string> = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u' };
      return map[match] || match;
    });
    return specialtyMap[key] || specialty.charAt(0).toUpperCase() + specialty.slice(1);
  };

  // Test cleanName
  const cleanName = (name: string): string => {
    return name
      .replace(/\s*,\s*[^,]+-\s*Agenda cita.*$/i, '')
      .replace(/\s*-\s*Agenda cita.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  // Test cleanAddress
  const cleanAddress = (address: string | undefined): string | null => {
    if (!address) return null;
    let cleaned = address
      .replace(/[\t\n\r]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const mapIndex = cleaned.indexOf('Mapa');
    const dir2Index = cleaned.indexOf('Dirección 2');
    const cutIndex = Math.min(
      mapIndex > 0 ? mapIndex : Infinity,
      dir2Index > 0 ? dir2Index : Infinity
    );
    if (cutIndex !== Infinity) {
      cleaned = cleaned.substring(0, cutIndex).trim();
    }
    cleaned = cleaned.replace(/^Dirección \d+\s*/i, '').trim();
    if (cleaned.length > 200) {
      cleaned = cleaned.substring(0, 150);
    }
    return cleaned.length > 5 ? cleaned : null;
  };

  describe('formatSpecialty', () => {
    test('should format lowercase specialty with accents', () => {
      expect(formatSpecialty('cardiologo')).toBe('Cardiólogo');
      expect(formatSpecialty('dermatologo')).toBe('Dermatólogo');
      expect(formatSpecialty('pediatra')).toBe('Pediatra');
    });

    test('should handle already accented input', () => {
      expect(formatSpecialty('Cardiólogo')).toBe('Cardiólogo');
    });

    test('should capitalize unknown specialties', () => {
      expect(formatSpecialty('unknown')).toBe('Unknown');
    });
  });

  describe('cleanName', () => {
    test('should remove "Agenda cita" suffix', () => {
      expect(cleanName('Dr. Juan Pérez - Agenda cita')).toBe('Dr. Juan Pérez');
      expect(cleanName('Dr. María García, Lima - Agenda cita online')).toBe('Dr. María García');
    });

    test('should normalize whitespace', () => {
      expect(cleanName('Dr.  Juan   Pérez')).toBe('Dr. Juan Pérez');
    });

    test('should handle clean names', () => {
      expect(cleanName('Dr. Juan Pérez')).toBe('Dr. Juan Pérez');
    });
  });

  describe('cleanAddress', () => {
    test('should return null for empty address', () => {
      expect(cleanAddress('')).toBeNull();
      expect(cleanAddress(undefined)).toBeNull();
    });

    test('should remove "Mapa" suffix', () => {
      expect(cleanAddress('Av. Javier Prado 123 Mapa')).toBe('Av. Javier Prado 123');
    });

    test('should normalize whitespace', () => {
      expect(cleanAddress('Av.  Javier\n\tPrado  123')).toBe('Av. Javier Prado 123');
    });

    test('should return null for very short addresses', () => {
      expect(cleanAddress('ABC')).toBeNull();
    });
  });
});

// ============================================
// DATA LOADER TESTS
// ============================================

describe('Data Loading Functions', () => {
  // Test generateDocumentNumber
  const generateDocumentNumber = (): string => {
    return String(Math.floor(10000000 + Math.random() * 90000000));
  };

  describe('generateDocumentNumber', () => {
    test('should generate 8-digit DNI', () => {
      const dni = generateDocumentNumber();
      expect(dni).toMatch(/^\d{8}$/);
    });

    test('should generate unique DNIs', () => {
      const dnis = new Set<string>();
      for (let i = 0; i < 100; i++) {
        dnis.add(generateDocumentNumber());
      }
      // Should have at least 95 unique values (allowing some collisions)
      expect(dnis.size).toBeGreaterThan(95);
    });
  });

  // Test status mapping
  describe('Appointment Status Mapping', () => {
    const mapStatus = (status: string): 'scheduled' | 'completed' | 'cancelled' => {
      if (status === 'completed') return 'completed';
      if (status === 'cancelled' || status === 'no_show') return 'cancelled';
      return 'scheduled';
    };

    test('should map completed status', () => {
      expect(mapStatus('completed')).toBe('completed');
    });

    test('should map cancelled and no_show to cancelled', () => {
      expect(mapStatus('cancelled')).toBe('cancelled');
      expect(mapStatus('no_show')).toBe('cancelled');
    });

    test('should default to scheduled', () => {
      expect(mapStatus('scheduled')).toBe('scheduled');
      expect(mapStatus('unknown')).toBe('scheduled');
    });
  });
});
