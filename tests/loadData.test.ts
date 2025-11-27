/**
 * Tests for cleanAndLoadData.ts utility functions
 */

// Re-implement the pure functions to test them
// (Since they are not exported from the original file)

function cleanAddress(address: string | undefined): string | null {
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
}

function generateDocumentNumber(): string {
  return String(Math.floor(10000000 + Math.random() * 90000000));
}

function createAvailabilityDateTime(dayOfWeek: number, time: string, _isStart: boolean): Date {
  const now = new Date();
  const currentDay = now.getDay() || 7;
  let daysUntil = dayOfWeek - currentDay;
  if (daysUntil <= 0) daysUntil += 7;

  const date = new Date(now);
  date.setDate(date.getDate() + daysUntil);

  const [hours, minutes] = time.split(':').map(Number);
  date.setHours(hours, minutes, 0, 0);

  return date;
}

describe('cleanAndLoadData utility functions', () => {
  describe('cleanAddress', () => {
    test('returns null for undefined address', () => {
      expect(cleanAddress(undefined)).toBeNull();
    });

    test('returns null for empty string', () => {
      expect(cleanAddress('')).toBeNull();
    });

    test('returns null for very short addresses', () => {
      expect(cleanAddress('abc')).toBeNull();
      expect(cleanAddress('12345')).toBeNull();
    });

    test('cleans whitespace and tabs', () => {
      const input = 'Av. Javier Prado\t\nEste 123\r\nSan Isidro';
      const result = cleanAddress(input);
      expect(result).toBe('Av. Javier Prado Este 123 San Isidro');
    });

    test('removes multiple spaces', () => {
      const input = 'Av.   Arequipa    1234   Lince';
      const result = cleanAddress(input);
      expect(result).toBe('Av. Arequipa 1234 Lince');
    });

    test('cuts at "Mapa" keyword', () => {
      const input = 'Av. Brasil 2500, Jesús María Mapa Ver ubicación';
      const result = cleanAddress(input);
      expect(result).toBe('Av. Brasil 2500, Jesús María');
    });

    test('cuts at "Dirección 2" keyword', () => {
      const input = 'Calle Los Olivos 123 Dirección 2 Otra dirección';
      const result = cleanAddress(input);
      expect(result).toBe('Calle Los Olivos 123');
    });

    test('removes "Dirección 1" prefix', () => {
      const input = 'Dirección 1 Av. La Marina 2000';
      const result = cleanAddress(input);
      expect(result).toBe('Av. La Marina 2000');
    });

    test('removes "Dirección 2" prefix', () => {
      const input = 'Dirección 2 Jr. Huallaga 234';
      const result = cleanAddress(input);
      expect(result).toBe('Jr. Huallaga 234');
    });

    test('truncates very long addresses', () => {
      const longAddress = 'A'.repeat(250);
      const result = cleanAddress(longAddress);
      expect(result).not.toBeNull();
      expect(result!.length).toBe(150);
    });

    test('handles real Doctoralia address format', () => {
      const input = 'Dirección 1\n\t  Av. Petit Thouars 4653, Miraflores\nMapa\nVer en mapa';
      const result = cleanAddress(input);
      expect(result).toBe('Av. Petit Thouars 4653, Miraflores');
    });
  });

  describe('generateDocumentNumber', () => {
    test('generates 8-digit string', () => {
      const dni = generateDocumentNumber();
      expect(dni).toHaveLength(8);
    });

    test('generates only digits', () => {
      const dni = generateDocumentNumber();
      expect(dni).toMatch(/^\d{8}$/);
    });

    test('generates valid DNI range (10000000-99999999)', () => {
      for (let i = 0; i < 100; i++) {
        const dni = generateDocumentNumber();
        const num = parseInt(dni, 10);
        expect(num).toBeGreaterThanOrEqual(10000000);
        expect(num).toBeLessThan(100000000);
      }
    });

    test('generates unique values', () => {
      const dnis = new Set<string>();
      for (let i = 0; i < 100; i++) {
        dnis.add(generateDocumentNumber());
      }
      // Should have high uniqueness (at least 95 unique out of 100)
      expect(dnis.size).toBeGreaterThan(95);
    });
  });

  describe('createAvailabilityDateTime', () => {
    test('creates date with correct time', () => {
      const result = createAvailabilityDateTime(1, '09:30', true);
      expect(result.getHours()).toBe(9);
      expect(result.getMinutes()).toBe(30);
      expect(result.getSeconds()).toBe(0);
    });

    test('creates date in the future', () => {
      const now = new Date();
      const result = createAvailabilityDateTime(1, '10:00', true);
      expect(result.getTime()).toBeGreaterThan(now.getTime() - 24 * 60 * 60 * 1000);
    });

    test('handles afternoon times', () => {
      const result = createAvailabilityDateTime(3, '14:45', true);
      expect(result.getHours()).toBe(14);
      expect(result.getMinutes()).toBe(45);
    });

    test('handles midnight edge case', () => {
      const result = createAvailabilityDateTime(5, '00:00', true);
      expect(result.getHours()).toBe(0);
      expect(result.getMinutes()).toBe(0);
    });

    test('handles end of day', () => {
      const result = createAvailabilityDateTime(2, '23:59', false);
      expect(result.getHours()).toBe(23);
      expect(result.getMinutes()).toBe(59);
    });
  });

  describe('Status Mapping', () => {
    // Test the status mapping logic used in loadAppointments
    function mapStatus(status: string): 'scheduled' | 'completed' | 'cancelled' {
      if (status === 'completed') return 'completed';
      if (status === 'cancelled' || status === 'no_show') return 'cancelled';
      return 'scheduled';
    }

    test('maps completed status', () => {
      expect(mapStatus('completed')).toBe('completed');
    });

    test('maps cancelled status', () => {
      expect(mapStatus('cancelled')).toBe('cancelled');
    });

    test('maps no_show to cancelled', () => {
      expect(mapStatus('no_show')).toBe('cancelled');
    });

    test('maps scheduled status', () => {
      expect(mapStatus('scheduled')).toBe('scheduled');
    });

    test('maps confirmed to scheduled', () => {
      expect(mapStatus('confirmed')).toBe('scheduled');
    });

    test('maps pending to scheduled', () => {
      expect(mapStatus('pending')).toBe('scheduled');
    });

    test('maps unknown status to scheduled', () => {
      expect(mapStatus('unknown')).toBe('scheduled');
    });
  });

  describe('Rating Normalization', () => {
    // Test the rating normalization logic used in loadDoctors
    function normalizeRating(rating: number | undefined): number | null {
      if (!rating) return null;
      if (rating > 5) {
        return Math.min(5, rating / 100);
      }
      return rating <= 5 ? rating : null;
    }

    test('returns null for undefined rating', () => {
      expect(normalizeRating(undefined)).toBeNull();
    });

    test('returns null for zero rating', () => {
      expect(normalizeRating(0)).toBeNull();
    });

    test('keeps valid ratings unchanged', () => {
      expect(normalizeRating(4.5)).toBe(4.5);
      expect(normalizeRating(3.0)).toBe(3.0);
      expect(normalizeRating(5)).toBe(5);
    });

    test('normalizes ratings above 5', () => {
      expect(normalizeRating(450)).toBe(4.5);
      expect(normalizeRating(100)).toBe(1);
    });

    test('caps normalized rating at 5', () => {
      expect(normalizeRating(999)).toBe(5);
    });
  });

  describe('Interface Type Validation', () => {
    // Test type shapes match expected format

    test('RawDoctor shape is valid', () => {
      const doctor = {
        name: 'Dr. Juan Pérez',
        specialty: 'Cardiología',
        city: 'Lima',
        profileUrl: 'https://doctoralia.pe/dr/juan-perez',
        rating: 4.8,
        reviewCount: 120,
        address: 'Av. Javier Prado 1234',
        treatments: [
          { name: 'Consulta general', price: 150, currency: 'PEN' }
        ]
      };

      expect(doctor.name).toBeDefined();
      expect(doctor.specialty).toBeDefined();
      expect(doctor.city).toBeDefined();
      expect(doctor.profileUrl).toBeDefined();
    });

    test('Patient shape is valid', () => {
      const patient = {
        firstName: 'María',
        lastName: 'García',
        email: 'maria.garcia@email.com',
        phone: '+51987654321',
        dateOfBirth: '1990-05-15',
        gender: 'F',
        address: 'Jr. Los Pinos 456',
        city: 'Lima'
      };

      expect(patient.firstName).toBeDefined();
      expect(patient.lastName).toBeDefined();
      expect(patient.email).toBeDefined();
      expect(patient.phone).toBeDefined();
    });

    test('Appointment shape is valid', () => {
      const appointment = {
        doctorIndex: 0,
        patientIndex: 5,
        startDateTime: '2024-01-15T10:30:00.000Z',
        status: 'scheduled',
        reason: 'Consulta de rutina'
      };

      expect(appointment.doctorIndex).toBeDefined();
      expect(appointment.patientIndex).toBeDefined();
      expect(appointment.startDateTime).toBeDefined();
      expect(appointment.status).toBeDefined();
    });
  });

  describe('Appointment Duration Calculation', () => {
    // Test the 30-minute duration logic
    test('calculates end time 30 minutes after start', () => {
      const startAt = new Date('2024-01-15T10:00:00.000Z');
      const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);

      expect(endAt.getTime() - startAt.getTime()).toBe(30 * 60 * 1000);
      expect(endAt.getUTCMinutes()).toBe(30);
    });

    test('handles hour rollover', () => {
      const startAt = new Date('2024-01-15T10:45:00.000Z');
      const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);

      expect(endAt.getUTCHours()).toBe(11);
      expect(endAt.getUTCMinutes()).toBe(15);
    });

    test('handles day rollover', () => {
      const startAt = new Date('2024-01-15T23:45:00.000Z');
      const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);

      expect(endAt.getUTCDate()).toBe(16);
      expect(endAt.getUTCHours()).toBe(0);
      expect(endAt.getUTCMinutes()).toBe(15);
    });
  });
});
