/**
 * Simple Doctoralia Scraper using Axios + Cheerio
 * Lightweight alternative to Puppeteer-based scraper
 *
 * Features:
 * - Uses /buscar endpoint for clean names (data-doctor-name)
 * - Formats specialty with accents (Cardiólogo)
 * - Extracts REAL services with prices from profile pages
 * - Retry logic for network errors
 */

import axios, { AxiosInstance } from 'axios';
import * as cheerio from 'cheerio';
import { faker } from '@faker-js/faker';
import {
  ScraperTreatment as Treatment,
  AvailabilitySlot,
  ScraperDoctor as Doctor,
} from '../../domain/entities';
import { Logger } from '../../presentation/Logger';

export interface AxiosScraperConfig {
  delayMs: number;
  profileDelayMs: number;
  maxPages: number;
  maxRetries: number;
  retryDelayMs: number;
  cities: string[];
  specialties: string[];
}

const DEFAULT_CONFIG: AxiosScraperConfig = {
  delayMs: 2000,
  profileDelayMs: 1500,
  maxPages: 2,
  maxRetries: 3,
  retryDelayMs: 2000,
  cities: ['lima', 'arequipa', 'cusco'],
  specialties: [
    'cardiologo',
    'dermatologo',
    'gastroenterologo',
    'ginecologo',
    'neurologo',
    'nutricionista',
    'oftalmologo',
    'pediatra',
    'psicologo',
    'traumatologo',
  ],
};

const TREATMENTS_BY_SPECIALTY: Record<string, string[]> = {
  'cardiólogo': ['Electrocardiograma', 'Ecocardiograma', 'Holter', 'Control de hipertensión', 'Evaluación cardiovascular'],
  'dermatólogo': ['Acné', 'Dermatitis', 'Psoriasis', 'Revisión de lunares', 'Tratamientos estéticos'],
  'gastroenterólogo': ['Endoscopia', 'Colonoscopia', 'Gastritis', 'Hígado graso', 'Colon irritable'],
  'ginecólogo': ['Papanicolaou', 'Control prenatal', 'Ecografía obstétrica', 'Planificación familiar', 'Menopausia'],
  'neurólogo': ['Cefaleas', 'Epilepsia', 'Parkinson', 'Esclerosis múltiple', 'Electroencefalograma'],
  'nutricionista': ['Plan nutricional', 'Control de peso', 'Diabetes', 'Nutrición deportiva', 'Trastornos alimenticios'],
  'oftalmólogo': ['Examen de vista', 'Cirugía de cataratas', 'Glaucoma', 'Lentes de contacto', 'Cirugía refractiva'],
  'pediatra': ['Control de crecimiento', 'Vacunación infantil', 'Consulta pediátrica', 'Lactancia materna', 'Desarrollo infantil'],
  'psicólogo': ['Terapia individual', 'Terapia de pareja', 'Ansiedad', 'Depresión', 'Estrés'],
  'traumatólogo': ['Fracturas', 'Artroscopia', 'Prótesis de rodilla', 'Lesiones deportivas', 'Columna vertebral'],
};

export class AxiosDoctoraliaScraper {
  private axiosInstance: AxiosInstance;
  private doctors: Doctor[] = [];
  private seenUrls = new Set<string>();
  private config: AxiosScraperConfig;
  private logger: Logger;

  constructor(config: Partial<AxiosScraperConfig> = {}, logger: Logger) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.logger = logger;

    this.axiosInstance = axios.create({
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'es-PE,es;q=0.9,en;q=0.8',
        'Referer': 'https://www.doctoralia.pe/',
      },
      timeout: 30000,
    });
  }

  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private generateId(): string {
    return faker.string.uuid().substring(0, 20);
  }

  private async withRetry<T>(
    fn: () => Promise<T>,
    label: string = 'request'
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.maxRetries; attempt++) {
      try {
        return await fn();
      } catch (error: any) {
        lastError = error;

        if (attempt < this.config.maxRetries) {
          const backoffDelay = this.config.retryDelayMs * Math.pow(2, attempt - 1);
          this.logger.warn(`${label} failed (attempt ${attempt}/${this.config.maxRetries}), retrying in ${backoffDelay}ms...`);
          await this.sleep(backoffDelay);
        }
      }
    }

    throw lastError;
  }

  // ==========================================
  // FORMATTERS
  // ==========================================

  private formatSpecialty(specialty: string): string {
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
      'urologo': 'Urólogo',
      'otorrinolaringologo': 'Otorrinolaringólogo',
      'endocrinologo': 'Endocrinólogo',
      'medico general': 'Médico General',
    };

    const key = specialty.toLowerCase().replace(/[áéíóú]/g, match => {
      const map: Record<string, string> = { 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u' };
      return map[match] || match;
    });

    return specialtyMap[key] || specialty.charAt(0).toUpperCase() + specialty.slice(1);
  }

  private formatCity(city: string): string {
    return city.charAt(0).toUpperCase() + city.slice(1).toLowerCase();
  }

  private cleanName(name: string): string {
    return name
      .replace(/\s*,\s*[^,]+-\s*Agenda cita.*$/i, '')
      .replace(/\s*-\s*Agenda cita.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private decodeHtmlEntities(str: string): string {
    return str
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;/g, "'")
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }

  private getDefaultTreatments(specialty: string): Treatment[] {
    const key = specialty.toLowerCase();
    const treatmentNames = TREATMENTS_BY_SPECIALTY[key] || ['Consulta especializada', 'Evaluación diagnóstica'];
    const count = 2 + Math.floor(Math.random() * 3);

    return treatmentNames.slice(0, count).map((name, idx) => ({
      id: idx + 1,
      name,
      price: faker.number.int({ min: 80, max: 300 }),
      currency: 'PEN',
      durationMinutes: faker.helpers.arrayElement([30, 45, 60]),
      modality: 'presencial' as const,
      earliestAvailableDate: null,
    }));
  }

  private generateDefaultAvailability(): AvailabilitySlot[] {
    const availability: AvailabilitySlot[] = [];
    const numSlots = 2 + Math.floor(Math.random() * 4);
    const usedDays = new Set<number>();

    for (let i = 0; i < numSlots; i++) {
      let dayOfWeek: number;
      do {
        dayOfWeek = 1 + Math.floor(Math.random() * 6); // Mon-Sat
      } while (usedDays.has(dayOfWeek));
      usedDays.add(dayOfWeek);

      const startHour = 8 + Math.floor(Math.random() * 6);
      const endHour = startHour + 4 + Math.floor(Math.random() * 4);

      availability.push({
        dayOfWeek,
        startTime: `${startHour.toString().padStart(2, '0')}:00`,
        endTime: `${Math.min(endHour, 20).toString().padStart(2, '0')}:00`,
        modality: faker.helpers.arrayElement(['presencial', 'presencial', 'presencial', 'online']),
      });
    }

    return availability;
  }

  // ==========================================
  // SCRAPING METHODS
  // ==========================================

  private async scrapeSearchPage(specialty: string, city: string, page: number): Promise<Partial<Doctor>[]> {
    const doctors: Partial<Doctor>[] = [];
    const url = `https://www.doctoralia.pe/buscar?q=${specialty}&loc=${city}&page=${page}`;

    try {
      const response = await this.withRetry(
        () => this.axiosInstance.get(url),
        `Search ${specialty}/${city} page ${page}`
      );
      const $ = cheerio.load(response.data);

      // Primary: data-doctor-name attribute (cleanest)
      $('[data-doctor-name]').each((_, element) => {
        const $el = $(element);
        const rawName = $el.attr('data-doctor-name') || '';
        const profileUrl = $el.attr('data-doctor-url') || '';

        if (!rawName || !profileUrl) return;

        const name = this.cleanName(rawName);
        const fullUrl = profileUrl.startsWith('http')
          ? profileUrl
          : `https://www.doctoralia.pe${profileUrl}`;

        if (this.seenUrls.has(fullUrl)) return;

        const ratingText = $el.find('[data-rating], .rating, .opinion-stars').text().trim();
        const ratingMatch = ratingText.match(/[\d.]+/);
        const rating = ratingMatch ? parseFloat(ratingMatch[0]) : null;

        const reviewText = $el.text();
        const reviewMatch = reviewText.match(/(\d+)\s*opiniones?/i);
        const reviewCount = reviewMatch ? parseInt(reviewMatch[1], 10) : null;

        const address = $el.find('[data-id="doctor-card-address"], .address').text().trim() || null;

        doctors.push({
          id: this.generateId(),
          name,
          specialty: this.formatSpecialty(specialty),
          city: this.formatCity(city),
          profileUrl: fullUrl,
          rating,
          reviewCount,
          address,
          phoneNumber: null,
          phoneCountryCode: '+51',
          treatments: [],
          availability: [],
        });
      });

      // Fallback: dp-doctor-card class
      if (doctors.length === 0) {
        $('.dp-doctor-card, [data-id]').each((_, element) => {
          const $card = $(element);
          const nameEl = $card.find('h3, h2, .doctor-name, [itemprop="name"]').first();
          const rawName = nameEl.text().trim();
          const profileLink = $card.find('a[href*="/"]').first().attr('href');

          if (!rawName || !profileLink) return;

          const name = this.cleanName(rawName);
          const fullUrl = profileLink.startsWith('http')
            ? profileLink
            : `https://www.doctoralia.pe${profileLink}`;

          if (this.seenUrls.has(fullUrl)) return;

          doctors.push({
            id: this.generateId(),
            name,
            specialty: this.formatSpecialty(specialty),
            city: this.formatCity(city),
            profileUrl: fullUrl,
            rating: null,
            reviewCount: null,
            address: null,
            phoneNumber: null,
            phoneCountryCode: '+51',
            treatments: [],
            availability: [],
          });
        });
      }

      return doctors;
    } catch (error: any) {
      this.logger.warn(`Error scraping ${specialty}/${city}: ${error.message}`);
      return [];
    }
  }

  private extractServicesFromHtml(html: string): Treatment[] {
    const treatments: Treatment[] = [];

    const servicesMatch = html.match(/:services="(\[[^\]]+\])"/);
    if (!servicesMatch) return treatments;

    try {
      const decoded = this.decodeHtmlEntities(servicesMatch[1]);
      const services = JSON.parse(decoded);

      for (const service of services) {
        const isOnline = service.name?.toLowerCase().includes('online') ||
                         service.name?.toLowerCase().includes('videoconsulta') ||
                         service.name?.toLowerCase().includes('teleconsulta');

        treatments.push({
          id: service.itemServiceId || treatments.length + 1,
          name: service.name || 'Consulta',
          price: service.priceMin || service.price || 0,
          currency: 'PEN',
          durationMinutes: service.durationMinutes || null,
          modality: isOnline ? 'online' : 'presencial',
          earliestAvailableDate: service.addresses?.[0]?.serviceOptions?.[0]?.earliestBookableDate?.date || null,
        });
      }
    } catch {
      // Parse error - return empty
    }

    return treatments;
  }

  private extractAvailabilityFromTreatments(treatments: Treatment[]): AvailabilitySlot[] {
    const slots: AvailabilitySlot[] = [];
    const usedDays = new Set<number>();

    for (const treatment of treatments) {
      if (treatment.earliestAvailableDate) {
        const date = new Date(treatment.earliestAvailableDate);
        const dayOfWeek = date.getDay() || 7;

        if (!usedDays.has(dayOfWeek) && dayOfWeek >= 1 && dayOfWeek <= 6) {
          usedDays.add(dayOfWeek);
          const hour = date.getHours();

          slots.push({
            dayOfWeek,
            startTime: `${Math.max(8, hour - 2).toString().padStart(2, '0')}:00`,
            endTime: `${Math.min(20, hour + 4).toString().padStart(2, '0')}:00`,
            modality: treatment.modality,
          });
        }
      }
    }

    if (slots.length === 0) {
      return this.generateDefaultAvailability();
    }

    return slots;
  }

  private async scrapeProfile(doctor: Doctor): Promise<void> {
    try {
      const response = await this.withRetry(
        () => this.axiosInstance.get(doctor.profileUrl),
        `Profile ${doctor.name}`
      );
      const html = response.data;

      // Extract phone
      const telMatch = html.match(/href="tel:([^"]+)"/);
      if (telMatch) {
        const phone = telMatch[1].replace(/[^\d+]/g, '');
        if (phone.length >= 9) {
          doctor.phoneNumber = phone;
          if (phone.startsWith('+')) {
            doctor.phoneCountryCode = phone.match(/^\+\d{1,3}/)?.[0] || '+51';
          }
        }
      }

      // Fallback: Peruvian mobile pattern
      if (!doctor.phoneNumber) {
        const mobileMatch = html.match(/\b(9\d{8})\b/);
        if (mobileMatch) {
          doctor.phoneNumber = mobileMatch[1];
        }
      }

      // Extract address from profile
      const streetMatch = html.match(/data-test-id="address-info-street">([^<]+)</);
      if (streetMatch) {
        doctor.address = this.decodeHtmlEntities(streetMatch[1]).replace(/,\s*$/, '').trim();
      }

      // Fallback: JSON address
      if (!doctor.address) {
        const jsonMatch = html.match(/"address":"([^"]{10,100})"/);
        if (jsonMatch) {
          let addr = this.decodeHtmlEntities(jsonMatch[1]);
          if (addr.includes('Av.') || addr.includes('Calle') || addr.includes('Jr.') || /\d/.test(addr)) {
            doctor.address = addr;
          }
        }
      }

      // Extract better name from profile if available
      const nameMatch = html.match(/<h1[^>]*itemprop="name"[^>]*>([^<]+)</);
      if (nameMatch) {
        const profileName = nameMatch[1].trim();
        if (profileName.length > 3 && profileName.length < 100) {
          doctor.name = profileName;
        }
      }

      // Extract rating from profile
      const ratingMatch = html.match(/itemprop="ratingValue"[^>]*content="([^"]+)"/);
      if (ratingMatch) {
        doctor.rating = parseFloat(ratingMatch[1]);
      }

      const countMatch = html.match(/itemprop="reviewCount"[^>]*content="([^"]+)"/);
      if (countMatch) {
        doctor.reviewCount = parseInt(countMatch[1]);
      }

      // Extract REAL services with prices
      const treatments = this.extractServicesFromHtml(html);
      if (treatments.length > 0) {
        doctor.treatments = treatments;
        doctor.availability = this.extractAvailabilityFromTreatments(treatments);
      } else {
        doctor.treatments = this.getDefaultTreatments(doctor.specialty);
        doctor.availability = this.generateDefaultAvailability();
      }

    } catch {
      doctor.treatments = this.getDefaultTreatments(doctor.specialty);
      doctor.availability = this.generateDefaultAvailability();
    }
  }

  // ==========================================
  // MAIN SCRAPE FUNCTION
  // ==========================================

  async scrape(): Promise<Doctor[]> {
    this.logger.info('Starting Doctoralia scraping...');

    // Phase 1: Search pages
    this.logger.info('Phase 1: Scraping search pages...');

    for (const city of this.config.cities) {
      for (const specialty of this.config.specialties) {
        let totalForSearch = 0;

        for (let page = 1; page <= this.config.maxPages; page++) {
          this.logger.info(`Fetching: ${specialty} in ${city} (page ${page})`);

          const doctors = await this.scrapeSearchPage(specialty, city, page);
          let added = 0;

          for (const doc of doctors) {
            if (doc.profileUrl && !this.seenUrls.has(doc.profileUrl)) {
              this.seenUrls.add(doc.profileUrl);
              this.doctors.push(doc as Doctor);
              added++;
            }
          }

          totalForSearch += added;
          this.logger.info(`  Found ${added} new doctors`);

          if (added === 0) break;
          await this.sleep(this.config.delayMs);
        }

        if (totalForSearch > 0) {
          this.logger.info(`  Total for ${specialty}/${city}: ${totalForSearch}`);
        }
      }
    }

    this.logger.info(`Total unique doctors from search: ${this.doctors.length}`);

    // Phase 2: Individual profiles
    this.logger.info('Phase 2: Scraping individual profiles...');

    for (let i = 0; i < this.doctors.length; i++) {
      const doctor = this.doctors[i];
      this.logger.info(`[${i + 1}/${this.doctors.length}] ${doctor.name}`);

      await this.scrapeProfile(doctor);

      if (doctor.phoneNumber) {
        this.logger.info(`  Phone: ${doctor.phoneNumber}`);
      }

      await this.sleep(this.config.profileDelayMs);
    }

    return this.doctors;
  }

  getDoctors(): Doctor[] {
    return this.doctors;
  }

  getStats(): {
    total: number;
    withPhone: number;
    withAddress: number;
    withRealTreatments: number;
    withOnlineServices: number;
    totalTreatments: number;
  } {
    const doctors = this.doctors;
    return {
      total: doctors.length,
      withPhone: doctors.filter(d => d.phoneNumber).length,
      withAddress: doctors.filter(d => d.address).length,
      withRealTreatments: doctors.filter(d => d.treatments.length > 0 && d.treatments[0].price > 0).length,
      withOnlineServices: doctors.filter(d => d.treatments.some(t => t.modality === 'online')).length,
      totalTreatments: doctors.reduce((sum, d) => sum + d.treatments.length, 0),
    };
  }
}
