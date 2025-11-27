/**
 * Scraper-specific entities
 * These types are used for web scraping and JSON storage
 */

/**
 * Treatment/service offered by a doctor
 */
export interface ScraperTreatment {
  id: number;
  name: string;
  price: number;
  currency: string;
  durationMinutes: number | null;
  modality: 'online' | 'presencial';
  earliestAvailableDate: string | null;
}

/**
 * Availability slot for a doctor
 */
export interface AvailabilitySlot {
  dayOfWeek: number; // 1=Monday, 7=Sunday (ISO)
  startTime: string; // HH:MM
  endTime: string;   // HH:MM
  modality: 'online' | 'presencial';
}

/**
 * Doctor entity as scraped from Doctoralia
 * Includes treatments and availability
 */
export interface ScraperDoctor {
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
  treatments: ScraperTreatment[];
  availability: AvailabilitySlot[];
}

/**
 * Patient entity for fictitious data generation
 */
export interface ScraperPatient {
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

/**
 * Appointment status types
 */
export type ScraperAppointmentStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show';

/**
 * Appointment entity for JSON storage
 * Uses indices to reference doctors/patients/treatments by array position
 */
export interface ScraperAppointment {
  id: string;
  doctorIndex: number;
  patientIndex: number;
  treatmentIndex: number;
  startDateTime: string; // ISO date string
  endDateTime: string;   // ISO date string
  status: ScraperAppointmentStatus;
  reason: string;
}

/**
 * Real calendar slot scraped with Puppeteer
 */
export interface RealCalendarSlot {
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  modality: 'online' | 'presencial';
}
