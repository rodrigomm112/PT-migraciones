import * as fs from 'fs';
import * as path from 'path';
// Note: This use case is currently not in use.
// The main scraping script is src/scripts/scrapeUnified.ts
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DoctoraliaScraper = any;
import {
  RawDoctorData,
  RawTreatmentData,
  RawAvailabilityData,
  parsePhone,
  parsePrice,
  parseDuration,
} from '../../domain/entities';
import { Logger, SimpleProgress } from '../../presentation';

/**
 * Processed doctor data ready for storage
 */
export interface ProcessedDoctorData {
  fullName: string;
  specialty: string;
  city: string;
  address?: string;
  phoneCountryCode?: string;
  phoneNumber?: string;
  rating?: number;
  reviewCount?: number;
  sourceProfileUrl: string;
  treatments: Array<{
    name: string;
    price?: number;
    currency?: string;
    durationMinutes?: number;
  }>;
  availability: Array<{
    date: string;
    startTime: string;
    endTime: string;
    modality: 'in_person' | 'online';
  }>;
}

/**
 * Result of the scraping use case
 */
export interface ScrapeDoctorsResult {
  doctors: ProcessedDoctorData[];
  rawDoctors: RawDoctorData[];
  rawTreatments: RawTreatmentData[];
  rawAvailability: RawAvailabilityData[];
  totalScraped: number;
  durationMs: number;
  errors: string[];
}

/**
 * Use case for scraping doctor data from Doctoralia
 */
export class ScrapeDoctorsUseCase {
  private scraper: DoctoraliaScraper;
  private logger: Logger;
  private dataDir: string;

  constructor(scraper: DoctoraliaScraper, logger: Logger, dataDir = './data') {
    this.scraper = scraper;
    this.logger = logger;
    this.dataDir = dataDir;
    this.ensureDirectories();
  }

  /**
   * Ensures data directories exist
   */
  private ensureDirectories(): void {
    const dirs = [
      path.join(this.dataDir, 'raw'),
      path.join(this.dataDir, 'processed'),
      path.join(this.dataDir, 'generated'),
      path.join(this.dataDir, 'cache'),
    ];

    for (const dir of dirs) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }

  /**
   * Executes the scraping use case
   */
  async execute(cities: string[]): Promise<ScrapeDoctorsResult> {
    const startTime = Date.now();
    const errors: string[] = [];
    const progress = new SimpleProgress(this.logger);

    this.logger.section('SCRAPING DOCTORS FROM DOCTORALIA');

    try {
      // Initialize scraper
      await this.scraper.initialize();

      // Scrape doctors
      this.logger.subsection('Scraping Doctor Listings');
      const doctorsResult = await this.scraper.scrapeDoctors(
        cities,
        progress.createCallback('Scraping doctors', cities.length * 3)
      );

      if (!doctorsResult.success || !doctorsResult.data) {
        throw new Error(`Failed to scrape doctors: ${doctorsResult.error}`);
      }

      const rawDoctors = doctorsResult.data;
      this.logger.info(`Found ${rawDoctors.length} doctors`);

      // Save raw doctors
      this.saveJSON('raw/doctors.json', rawDoctors);

      // Scrape treatments and availability for each doctor
      const rawTreatments: RawTreatmentData[] = [];
      const rawAvailability: RawAvailabilityData[] = [];
      const processedDoctors: ProcessedDoctorData[] = [];

      this.logger.subsection('Scraping Doctor Details');
      const detailProgress = new SimpleProgress(this.logger);
      detailProgress.start('Doctor details', rawDoctors.length);

      for (let i = 0; i < rawDoctors.length; i++) {
        const rawDoctor = rawDoctors[i];
        detailProgress.update(i + 1, rawDoctor.fullName);

        try {
          // Scrape treatments
          const treatmentsResult = await this.scraper.scrapeTreatments(rawDoctor.profileUrl);
          const doctorTreatments = treatmentsResult.success && treatmentsResult.data
            ? treatmentsResult.data
            : [];
          rawTreatments.push(...doctorTreatments);

          // Scrape availability
          const availResult = await this.scraper.scrapeAvailability(rawDoctor.profileUrl);
          const doctorAvailability = availResult.success && availResult.data
            ? availResult.data
            : { doctorProfileUrl: rawDoctor.profileUrl, date: '', timeSlots: [] };
          rawAvailability.push(doctorAvailability);

          // Process doctor data
          const processed = this.processDoctor(rawDoctor, doctorTreatments, doctorAvailability);
          processedDoctors.push(processed);

        } catch (error) {
          const errMsg = `Error scraping details for ${rawDoctor.fullName}: ${error}`;
          errors.push(errMsg);
          this.logger.warn(errMsg);

          // Add doctor with empty treatments/availability
          processedDoctors.push(this.processDoctor(rawDoctor, [], {
            doctorProfileUrl: rawDoctor.profileUrl,
            date: new Date().toISOString().split('T')[0],
            timeSlots: [],
          }));
        }

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      detailProgress.complete();

      // Save all raw data
      this.saveJSON('raw/treatments.json', rawTreatments);
      this.saveJSON('raw/availability.json', rawAvailability);

      // Save processed data
      this.saveJSON('processed/doctors.json', processedDoctors);

      const durationMs = Date.now() - startTime;
      this.logger.success(`Scraping completed in ${Math.round(durationMs / 1000)}s`);
      this.logger.stats('Scraping Results', {
        'Total Doctors': processedDoctors.length,
        'Total Treatments': rawTreatments.length,
        'Availability Records': rawAvailability.length,
        'Errors': errors.length,
      });

      return {
        doctors: processedDoctors,
        rawDoctors,
        rawTreatments,
        rawAvailability,
        totalScraped: processedDoctors.length,
        durationMs,
        errors,
      };

    } finally {
      await this.scraper.close();
    }
  }

  /**
   * Processes raw doctor data into structured format
   */
  private processDoctor(
    raw: RawDoctorData,
    treatments: RawTreatmentData[],
    availability: RawAvailabilityData
  ): ProcessedDoctorData {
    const phone = parsePhone(raw.phone);

    return {
      fullName: raw.fullName,
      specialty: raw.specialty,
      city: raw.city,
      address: raw.address,
      phoneCountryCode: phone.countryCode,
      phoneNumber: phone.number,
      rating: raw.rating ? parseFloat(raw.rating) : undefined,
      reviewCount: raw.reviewCount ? parseInt(raw.reviewCount, 10) : undefined,
      sourceProfileUrl: raw.profileUrl,
      treatments: treatments
        .filter(t => t.doctorProfileUrl === raw.profileUrl)
        .map(t => {
          const priceData = parsePrice(t.price);
          return {
            name: t.name,
            price: priceData.price,
            currency: priceData.currency,
            durationMinutes: parseDuration(t.duration),
          };
        }),
      availability: availability.timeSlots.map(slot => ({
        date: availability.date,
        startTime: slot.time,
        endTime: this.calculateEndTime(slot.time, 60), // Default 1 hour slots
        modality: slot.modality === 'online' ? 'online' : 'in_person',
      })),
    };
  }

  /**
   * Calculates end time given start time and duration
   */
  private calculateEndTime(startTime: string, durationMinutes: number): string {
    const [hours, minutes] = startTime.split(':').map(Number);
    const totalMinutes = hours * 60 + minutes + durationMinutes;
    const endHours = Math.floor(totalMinutes / 60) % 24;
    const endMinutes = totalMinutes % 60;
    return `${endHours.toString().padStart(2, '0')}:${endMinutes.toString().padStart(2, '0')}`;
  }

  /**
   * Saves data to JSON file
   */
  private saveJSON(filename: string, data: unknown): void {
    const filepath = path.join(this.dataDir, filename);
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
    this.logger.info(`Saved ${filepath}`);
  }

  /**
   * Loads data from JSON file
   */
  static loadJSON<T>(filepath: string): T | null {
    try {
      if (fs.existsSync(filepath)) {
        const content = fs.readFileSync(filepath, 'utf-8');
        return JSON.parse(content) as T;
      }
    } catch (error) {
      console.error(`Error loading ${filepath}:`, error);
    }
    return null;
  }
}
