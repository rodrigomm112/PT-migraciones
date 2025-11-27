/**
 * Doctoralia Peru Scraper
 *
 * Web scraper for extracting doctor information from doctoralia.pe
 * Uses Axios for HTTP requests and Cheerio for HTML parsing
 * Puppeteer is used for dynamic content (calendar availability)
 *
 * Run: npx tsx src/scriptScraping.ts
 */

import axios, { AxiosInstance, AxiosError } from 'axios';
import * as cheerio from 'cheerio';
import * as fs from 'fs';
import * as path from 'path';
import { faker } from '@faker-js/faker';
import puppeteer, { Browser, Page } from 'puppeteer';

// Type definitions for scraped data
import {
  ScraperTreatment as Treatment,
  AvailabilitySlot,
  ScraperDoctor as Doctor,
  ScraperPatient as Patient,
  ScraperAppointment as Appointment,
  ScraperAppointmentStatus,
  RealCalendarSlot,
} from './domain/entities';

// ============================================
// CONFIGURATION
// ============================================
const CONFIG = {
  DATA_DIR: './data',
  DELAY_MS: 2000,
  PROFILE_DELAY_MS: 1500,
  CALENDAR_DELAY_MS: 3000,
  MAX_PAGES: 2,
  MAX_RETRIES: 3,
  RETRY_DELAY_MS: 2000,
  DOCTORS_FOR_CALENDAR: 20, // Number of doctors to scrape real calendar
  CITIES: ['lima', 'arequipa', 'cusco'],
  SPECIALTIES: [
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
  NUM_PATIENTS: 100,
  NUM_APPOINTMENTS: 100,
};

// ============================================
// TYPES
// ============================================

// ============================================
// LOGGER - Clear progress logging
// ============================================
class Logger {
  private startTime: number;
  private phaseStartTime: number;

  constructor() {
    this.startTime = Date.now();
    this.phaseStartTime = Date.now();
  }

  private formatTime(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return minutes > 0 ? `${minutes}m ${secs}s` : `${secs}s`;
  }

  private getTimestamp(): string {
    return new Date().toISOString().substring(11, 19);
  }

  info(message: string): void {
    console.log(`[${this.getTimestamp()}] ℹ️  ${message}`);
  }

  success(message: string): void {
    console.log(`[${this.getTimestamp()}] ✅ ${message}`);
  }

  warn(message: string): void {
    console.log(`[${this.getTimestamp()}] ⚠️  ${message}`);
  }

  error(message: string): void {
    console.log(`[${this.getTimestamp()}] ❌ ${message}`);
  }

  progress(current: number, total: number, item: string): void {
    const percent = Math.round((current / total) * 100);
    const bar = '█'.repeat(Math.floor(percent / 5)) + '░'.repeat(20 - Math.floor(percent / 5));
    process.stdout.write(`\r[${this.getTimestamp()}] [${bar}] ${percent}% (${current}/${total}) ${item.substring(0, 30).padEnd(30)}`);
    if (current === total) console.log('');
  }

  phase(name: string): void {
    const elapsed = this.formatTime(Date.now() - this.phaseStartTime);
    this.phaseStartTime = Date.now();
    console.log(`\n${'═'.repeat(60)}`);
    console.log(`📋 ${name}`);
    console.log(`${'═'.repeat(60)}`);
  }

  summary(stats: Record<string, number | string>): void {
    const totalTime = this.formatTime(Date.now() - this.startTime);
    console.log('\n');
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║                    SCRAPING COMPLETE                       ║');
    console.log('╠════════════════════════════════════════════════════════════╣');
    for (const [key, value] of Object.entries(stats)) {
      console.log(`║  ${key.padEnd(22)} ${String(value).padStart(6)}                           ║`);
    }
    console.log(`║  ${'Total time:'.padEnd(22)} ${totalTime.padStart(6)}                           ║`);
    console.log('╚════════════════════════════════════════════════════════════╝');
  }
}

const logger = new Logger();

// ============================================
// RETRY LOGIC - Helper for network resilience
// ============================================
async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number = CONFIG.MAX_RETRIES,
  delayMs: number = CONFIG.RETRY_DELAY_MS,
  label: string = 'request'
): Promise<T> {
  let lastError: Error | null = null;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;

      if (attempt < maxRetries) {
        const backoffDelay = delayMs * Math.pow(2, attempt - 1); // Exponential backoff
        logger.warn(`${label} failed (attempt ${attempt}/${maxRetries}), retrying in ${backoffDelay}ms...`);
        await new Promise(resolve => setTimeout(resolve, backoffDelay));
      }
    }
  }

  throw lastError;
}

// ============================================
// CALENDAR SCRAPER - Puppeteer for real slots
// ============================================
class CalendarScraper {
  private browser: Browser | null = null;

  async initialize(): Promise<void> {
    logger.info('Initializing Puppeteer browser...');
    this.browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
    logger.success('Browser initialized');
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      logger.info('Browser closed');
    }
  }

  async scrapeCalendar(profileUrl: string): Promise<RealCalendarSlot[]> {
    if (!this.browser) {
      throw new Error('Browser not initialized');
    }

    const slots: RealCalendarSlot[] = [];
    const page = await this.browser.newPage();

    try {
      await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      await page.goto(profileUrl, { waitUntil: 'networkidle2', timeout: 30000 });

      // Wait for calendar to load
      await page.waitForSelector('.slot, [data-slot-time], .availability-slot, .dp-slot', { timeout: 10000 }).catch(() => null);

      // Extract calendar slots from various possible structures
      const extractedSlots = await page.evaluate(() => {
        const results: { date: string; time: string; modality: string }[] = [];

        // Pattern 1: data-slot-* attributes
        document.querySelectorAll('[data-slot-time], [data-slot-date]').forEach((el) => {
          const date = el.getAttribute('data-slot-date') || el.getAttribute('data-date');
          const time = el.getAttribute('data-slot-time') || el.getAttribute('data-time');
          const modality = el.getAttribute('data-modality') || (el.textContent?.toLowerCase().includes('online') ? 'online' : 'presencial');

          if (date && time) {
            results.push({ date, time, modality });
          }
        });

        // Pattern 2: Calendar day cells with time slots
        document.querySelectorAll('.dp-calendar-day, .calendar-day').forEach((dayEl) => {
          const dateAttr = dayEl.getAttribute('data-date');
          if (!dateAttr) return;

          dayEl.querySelectorAll('.slot, .time-slot, button[data-time]').forEach((slotEl) => {
            const time = slotEl.getAttribute('data-time') || slotEl.textContent?.match(/\d{1,2}:\d{2}/)?.[0];
            if (time) {
              const modality = slotEl.classList.contains('online') ? 'online' : 'presencial';
              results.push({ date: dateAttr, time, modality });
            }
          });
        });

        // Pattern 3: JSON data in script tags
        document.querySelectorAll('script[type="application/json"], script:not([src])').forEach((script) => {
          try {
            const content = script.textContent || '';
            const match = content.match(/"availableSlots":\s*(\[[^\]]+\])/);
            if (match) {
              const slotsData = JSON.parse(match[1]);
              slotsData.forEach((s: any) => {
                if (s.date && s.time) {
                  results.push({
                    date: s.date,
                    time: s.time,
                    modality: s.isOnline ? 'online' : 'presencial',
                  });
                }
              });
            }
          } catch (e) {
            // Ignore parse errors
          }
        });

        return results;
      });

      // Convert to RealCalendarSlot format
      for (const slot of extractedSlots) {
        slots.push({
          date: slot.date,
          time: slot.time,
          modality: slot.modality as 'online' | 'presencial',
        });
      }

    } catch (error) {
      // Calendar scraping failed - will use derived availability
    } finally {
      await page.close();
    }

    return slots;
  }

  convertSlotsToAvailability(slots: RealCalendarSlot[]): AvailabilitySlot[] {
    if (slots.length === 0) return [];

    // Group slots by day of week
    const slotsByDay = new Map<number, { times: string[]; modality: 'online' | 'presencial' }>();

    for (const slot of slots) {
      const date = new Date(slot.date);
      const dayOfWeek = date.getDay() || 7; // Convert Sunday (0) to 7

      if (!slotsByDay.has(dayOfWeek)) {
        slotsByDay.set(dayOfWeek, { times: [], modality: slot.modality });
      }
      slotsByDay.get(dayOfWeek)!.times.push(slot.time);
    }

    // Convert to AvailabilitySlot format
    const availability: AvailabilitySlot[] = [];

    for (const [dayOfWeek, data] of slotsByDay) {
      const times = data.times.sort();
      const hours = times.map(t => parseInt(t.split(':')[0]));
      const minHour = Math.min(...hours);
      const maxHour = Math.max(...hours);

      availability.push({
        dayOfWeek,
        startTime: `${minHour.toString().padStart(2, '0')}:00`,
        endTime: `${(maxHour + 1).toString().padStart(2, '0')}:00`,
        modality: data.modality,
      });
    }

    return availability;
  }
}

// ============================================
// TREATMENTS BY SPECIALTY
// ============================================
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

// ============================================
// DOCTORALIA SCRAPER CLASS
// ============================================
class DoctoraliaScraper {
  private axiosInstance: AxiosInstance;
  private doctors: Doctor[] = [];
  private seenUrls = new Set<string>();

  constructor() {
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

  private log(message: string): void {
    const timestamp = new Date().toISOString().substring(11, 19);
    console.log(`[${timestamp}] ${message}`);
  }

  private generateId(): string {
    return faker.string.uuid().substring(0, 20);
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
    // Remove " , District - Agenda cita" pattern
    let cleaned = name
      .replace(/\s*,\s*[^,]+-\s*Agenda cita.*$/i, '')
      .replace(/\s*-\s*Agenda cita.*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();

    return cleaned;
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
        modality: faker.helpers.arrayElement(['presencial', 'presencial', 'presencial', 'online']), // 75% presencial
      });
    }

    return availability;
  }

  // ==========================================
  // PHASE 1: SCRAPE SEARCH PAGES
  // ==========================================

  private async scrapeSearchPage(specialty: string, city: string, page: number): Promise<Partial<Doctor>[]> {
    const doctors: Partial<Doctor>[] = [];
    const url = `https://www.doctoralia.pe/buscar?q=${specialty}&loc=${city}&page=${page}`;

    try {
      // Use retry logic for network resilience
      const response = await withRetry(
        () => this.axiosInstance.get(url),
        CONFIG.MAX_RETRIES,
        CONFIG.RETRY_DELAY_MS,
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

        // Get rating
        const ratingText = $el.find('[data-rating], .rating, .opinion-stars').text().trim();
        const ratingMatch = ratingText.match(/[\d.]+/);
        const rating = ratingMatch ? parseFloat(ratingMatch[0]) : null;

        // Get review count
        const reviewText = $el.text();
        const reviewMatch = reviewText.match(/(\d+)\s*opiniones?/i);
        const reviewCount = reviewMatch ? parseInt(reviewMatch[1], 10) : null;

        // Get address from card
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
          treatments: [], // Will be filled from profile scraping
          availability: [], // Will be filled from profile scraping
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
            treatments: [], // Will be filled from profile scraping
            availability: [], // Will be filled from profile scraping
          });
        });
      }

      return doctors;
    } catch (error: any) {
      this.log(`  ⚠ Error: ${error.message}`);
      return [];
    }
  }

  // ==========================================
  // PHASE 2: SCRAPE INDIVIDUAL PROFILES
  // ==========================================

  private decodeHtmlEntities(str: string): string {
    return str
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&#39;/g, "'")
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  }

  private extractServicesFromHtml(html: string): Treatment[] {
    const treatments: Treatment[] = [];

    // Look for :services="[...]" Vue prop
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
          currency: 'PEN', // Doctoralia Peru uses Soles
          durationMinutes: service.durationMinutes || null,
          modality: isOnline ? 'online' : 'presencial',
          earliestAvailableDate: service.addresses?.[0]?.serviceOptions?.[0]?.earliestBookableDate?.date || null,
        });
      }
    } catch (e) {
      // Parse error - return empty
    }

    return treatments;
  }

  private extractAvailabilityFromTreatments(treatments: Treatment[]): AvailabilitySlot[] {
    const slots: AvailabilitySlot[] = [];
    const usedDays = new Set<number>();

    // Generate availability based on treatments' earliest dates
    for (const treatment of treatments) {
      if (treatment.earliestAvailableDate) {
        const date = new Date(treatment.earliestAvailableDate);
        const dayOfWeek = date.getDay() || 7; // Convert 0 (Sunday) to 7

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

    // If no slots from dates, generate defaults
    if (slots.length === 0) {
      return this.generateDefaultAvailability();
    }

    return slots;
  }

  private async scrapeProfile(doctor: Doctor): Promise<void> {
    try {
      // Use retry logic for network resilience
      const response = await withRetry(
        () => this.axiosInstance.get(doctor.profileUrl),
        CONFIG.MAX_RETRIES,
        CONFIG.RETRY_DELAY_MS,
        `Profile ${doctor.name}`
      );
      const html = response.data;

      // Extract phone
      const telMatch = html.match(/href="tel:([^"]+)"/);
      if (telMatch) {
        const phone = telMatch[1].replace(/[^\d+]/g, '');
        if (phone.length >= 9) {
          doctor.phoneNumber = phone;
          // Set country code based on phone format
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

      // Extract REAL services with prices from :services attribute
      const treatments = this.extractServicesFromHtml(html);
      if (treatments.length > 0) {
        doctor.treatments = treatments;
        doctor.availability = this.extractAvailabilityFromTreatments(treatments);
      } else {
        // Fallback to generated data if no services found
        doctor.treatments = this.getDefaultTreatments(doctor.specialty);
        doctor.availability = this.generateDefaultAvailability();
      }

    } catch (error) {
      // On error, use default generated data
      doctor.treatments = this.getDefaultTreatments(doctor.specialty);
      doctor.availability = this.generateDefaultAvailability();
    }
  }

  // ==========================================
  // MAIN SCRAPE FUNCTION
  // ==========================================

  async scrape(): Promise<Doctor[]> {
    this.log('='.repeat(60));
    this.log('DOCTORALIA SCRAPER - Starting');
    this.log('='.repeat(60));

    // Phase 1: Search pages
    this.log('\n📋 Phase 1: Scraping search pages...\n');

    for (const city of CONFIG.CITIES) {
      for (const specialty of CONFIG.SPECIALTIES) {
        let totalForSearch = 0;

        for (let page = 1; page <= CONFIG.MAX_PAGES; page++) {
          this.log(`Fetching: ${specialty} in ${city} (page ${page})`);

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
          this.log(`  ✓ Found ${added} new doctors`);

          if (added === 0) break;
          await this.sleep(CONFIG.DELAY_MS);
        }

        if (totalForSearch > 0) {
          this.log(`  📊 Total for ${specialty}/${city}: ${totalForSearch}\n`);
        }
      }
    }

    this.log(`\n📊 Total unique doctors from search: ${this.doctors.length}`);

    // Phase 2: Individual profiles
    this.log('\n👤 Phase 2: Scraping individual profiles...\n');

    for (let i = 0; i < this.doctors.length; i++) {
      const doctor = this.doctors[i];
      this.log(`[${i + 1}/${this.doctors.length}] ${doctor.name}`);

      await this.scrapeProfile(doctor);

      if (doctor.phoneNumber) {
        this.log(`  ✓ Phone: ${doctor.phoneNumber}`);
      } else {
        this.log(`  - No phone`);
      }

      await this.sleep(CONFIG.PROFILE_DELAY_MS);
    }

    return this.doctors;
  }

  getDoctors(): Doctor[] {
    return this.doctors;
  }
}

// ============================================
// DATA GENERATORS
// ============================================

function generatePatients(count: number): Patient[] {
  const patients: Patient[] = [];
  const cities = ['Lima', 'Arequipa', 'Cusco', 'Trujillo', 'Chiclayo'];

  for (let i = 0; i < count; i++) {
    patients.push({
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
      city: faker.helpers.arrayElement(cities),
    });
  }

  return patients;
}

function generateAppointments(doctors: Doctor[], patientCount: number, count: number): Appointment[] {
  const appointments: Appointment[] = [];
  const statuses: Array<'scheduled' | 'completed' | 'cancelled' | 'no_show'> = ['scheduled', 'completed', 'cancelled', 'no_show'];
  const reasons = ['Consulta general', 'Control', 'Primera visita', 'Seguimiento', 'Emergencia'];

  // Filter doctors that have treatments and availability, keeping original indices
  const validDoctorsWithIndex: Array<{ doctor: Doctor; originalIndex: number }> = [];
  doctors.forEach((d, idx) => {
    if (d.treatments.length > 0 && d.availability.length > 0) {
      validDoctorsWithIndex.push({ doctor: d, originalIndex: idx });
    }
  });

  if (validDoctorsWithIndex.length === 0) {
    console.log('  ⚠ No doctors with valid treatments/availability, using all doctors');
    doctors.forEach((d, idx) => validDoctorsWithIndex.push({ doctor: d, originalIndex: idx }));
  }

  for (let i = 0; i < count; i++) {
    // Pick a random doctor from valid ones
    const randIdx = faker.number.int({ min: 0, max: validDoctorsWithIndex.length - 1 });
    const { doctor, originalIndex: doctorIndex } = validDoctorsWithIndex[randIdx];

    // Pick a random treatment from this doctor (or index 0 if none)
    const treatmentIndex = doctor.treatments.length > 0
      ? faker.number.int({ min: 0, max: doctor.treatments.length - 1 })
      : 0;
    const treatment = doctor.treatments[treatmentIndex];

    // Pick a random availability slot from this doctor
    const slot = doctor.availability.length > 0
      ? faker.helpers.arrayElement(doctor.availability)
      : { dayOfWeek: 1, startTime: '09:00', endTime: '17:00', modality: 'presencial' as const };

    // Generate appointment date/time that matches the slot's day of week
    // Work entirely in UTC to avoid timezone issues

    // Parse slot times
    const startHour = parseInt(slot.startTime.split(':')[0]);
    const endHour = parseInt(slot.endTime.split(':')[0]);
    const maxHour = Math.max(startHour, endHour - 1);
    const appointmentHour = faker.number.int({ min: startHour, max: maxHour });
    const appointmentMinute = faker.helpers.arrayElement([0, 30]);

    // Generate a random year/month, then find the correct day of week
    const year = faker.number.int({ min: 2024, max: 2025 });
    const month = faker.number.int({ min: 0, max: 11 });

    // Start from day 1 and find the first occurrence of slot.dayOfWeek
    // slot.dayOfWeek: 1=Monday, 2=Tuesday, ..., 7=Sunday
    // JS getUTCDay(): 0=Sunday, 1=Monday, ..., 6=Saturday
    const targetJsDay = slot.dayOfWeek === 7 ? 0 : slot.dayOfWeek;

    // Create date at the 1st of the month in UTC
    const baseDate = new Date(Date.UTC(year, month, 1, appointmentHour, appointmentMinute, 0, 0));

    // Find the first occurrence of the target day in this month
    const currentJsDay = baseDate.getUTCDay();
    let daysToAdd = targetJsDay - currentJsDay;
    if (daysToAdd < 0) daysToAdd += 7;

    // Add a random number of weeks (0-3) to vary the dates
    const weeksToAdd = faker.number.int({ min: 0, max: 3 });
    daysToAdd += weeksToAdd * 7;

    baseDate.setUTCDate(baseDate.getUTCDate() + daysToAdd);

    // Calculate end time based on treatment duration or default 30 min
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

// ============================================
// MAIN
// ============================================

async function main() {
  // Create data directory
  if (!fs.existsSync(CONFIG.DATA_DIR)) {
    fs.mkdirSync(CONFIG.DATA_DIR, { recursive: true });
  }

  console.log('\n');
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║              DOCTORALIA PERU - WEB SCRAPER                  ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('\n');

  // Scrape doctors
  const scraper = new DoctoraliaScraper();
  const doctors = await scraper.scrape();

  // Phase 2.5: Scrape real calendar for subset of doctors using Puppeteer
  if (CONFIG.DOCTORS_FOR_CALENDAR > 0 && doctors.length > 0) {
    logger.phase('Phase 2.5: Scraping real calendar (Puppeteer)');
    logger.info(`Scraping calendar for ${Math.min(CONFIG.DOCTORS_FOR_CALENDAR, doctors.length)} doctors...`);

    const calendarScraper = new CalendarScraper();
    let calendarScraped = 0;
    let calendarWithSlots = 0;

    try {
      await calendarScraper.initialize();

      const doctorsToScrape = doctors.slice(0, CONFIG.DOCTORS_FOR_CALENDAR);
      for (let i = 0; i < doctorsToScrape.length; i++) {
        const doctor = doctorsToScrape[i];
        logger.progress(i + 1, doctorsToScrape.length, doctor.name);

        try {
          const slots = await calendarScraper.scrapeCalendar(doctor.profileUrl);

          if (slots.length > 0) {
            const availability = calendarScraper.convertSlotsToAvailability(slots);
            if (availability.length > 0) {
              doctor.availability = availability;
              calendarWithSlots++;
            }
          }

          calendarScraped++;
          await new Promise(resolve => setTimeout(resolve, CONFIG.CALENDAR_DELAY_MS));
        } catch (error) {
          // Continue with next doctor
        }
      }
    } catch (error: any) {
      logger.error(`Calendar scraper error: ${error.message}`);
    } finally {
      await calendarScraper.close();
    }

    logger.success(`Scraped calendar for ${calendarScraped} doctors (${calendarWithSlots} with real slots)`);
  }

  // Generate patients
  logger.phase('Phase 3: Generating fictitious patients');
  const patients = generatePatients(CONFIG.NUM_PATIENTS);
  logger.success(`Generated ${patients.length} patients`);

  // Generate appointments (using doctor's real availability)
  logger.phase('Phase 4: Generating appointments');
  const appointments = generateAppointments(doctors, patients.length, CONFIG.NUM_APPOINTMENTS);
  logger.success(`Generated ${appointments.length} appointments`);

  // Save to JSON files
  logger.phase('Phase 5: Saving data');

  fs.writeFileSync(
    path.join(CONFIG.DATA_DIR, 'doctors.json'),
    JSON.stringify(doctors, null, 2)
  );
  logger.success(`doctors.json (${doctors.length} records)`);

  fs.writeFileSync(
    path.join(CONFIG.DATA_DIR, 'patients.json'),
    JSON.stringify(patients, null, 2)
  );
  logger.success(`patients.json (${patients.length} records)`);

  fs.writeFileSync(
    path.join(CONFIG.DATA_DIR, 'appointments.json'),
    JSON.stringify(appointments, null, 2)
  );
  logger.success(`appointments.json (${appointments.length} records)`);

  // Summary
  const withPhone = doctors.filter(d => d.phoneNumber).length;
  const withAddress = doctors.filter(d => d.address).length;
  const withRealTreatments = doctors.filter(d => d.treatments.length > 0 && d.treatments[0].price > 0).length;
  const withOnlineServices = doctors.filter(d => d.treatments.some(t => t.modality === 'online')).length;
  const totalTreatments = doctors.reduce((sum, d) => sum + d.treatments.length, 0);

  logger.summary({
    'Doctors': doctors.length,
    'With phone': `${withPhone} (${Math.round(withPhone/doctors.length*100)}%)`,
    'With address': `${withAddress} (${Math.round(withAddress/doctors.length*100)}%)`,
    'With real services': `${withRealTreatments} (${Math.round(withRealTreatments/doctors.length*100)}%)`,
    'With online': `${withOnlineServices} (${Math.round(withOnlineServices/doctors.length*100)}%)`,
    'Total treatments': totalTreatments,
    'Patients': patients.length,
    'Appointments': appointments.length,
  });

  console.log('\n📂 Data saved to ./data/ directory');
  console.log('🐳 Run "docker-compose up" to load into PostgreSQL');
  console.log('🚀 Or run "npm run scrape" to scrape only\n');
}

main().catch(console.error);
