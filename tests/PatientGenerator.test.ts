import { PatientGenerator } from './PatientGenerator';
import { Logger } from '../../presentation/Logger';

describe('PatientGenerator', () => {
  let generator: PatientGenerator;
  let logger: Logger;

  beforeEach(() => {
    logger = new Logger({ level: 'error' });
    generator = new PatientGenerator(logger);
  });

  describe('generate', () => {
    it('should generate the specified number of patients', async () => {
      const result = await generator.generate(10);

      expect(result.count).toBe(10);
      expect(result.data.length).toBe(10);
      expect(result.warnings.length).toBe(0);
    });

    it('should generate patients with valid data', async () => {
      const result = await generator.generate(5);

      for (const patient of result.data) {
        expect(patient.fullName).toBeTruthy();
        expect(patient.fullName.length).toBeGreaterThan(3);
        expect(patient.documentNumber).toMatch(/^\d{8}$/);
        expect(patient.phoneNumber).toMatch(/^9\d{8}$/);
        expect(patient.email).toContain('@');
      }
    });

    it('should call progress callback', async () => {
      const progressCalls: number[] = [];
      const progressCallback = (current: number) => {
        progressCalls.push(current);
      };

      await generator.generate(25, progressCallback);

      expect(progressCalls.length).toBeGreaterThan(0);
    });

    it('should handle zero patients', async () => {
      const result = await generator.generate(0);

      expect(result.count).toBe(0);
      expect(result.data.length).toBe(0);
    });
  });

  describe('toJSON', () => {
    it('should convert patients to JSON format', async () => {
      const result = await generator.generate(3);
      const json = generator.toJSON(result.data);

      expect(json.length).toBe(3);
      for (const patient of json) {
        expect(patient.generatedAt).toBeTruthy();
        expect(typeof patient.fullName).toBe('string');
        expect(typeof patient.documentNumber).toBe('string');
        expect(typeof patient.phoneNumber).toBe('string');
        expect(typeof patient.email).toBe('string');
      }
    });
  });
});
