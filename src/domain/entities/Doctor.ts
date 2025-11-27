/**
 * Doctor entity representing a medical professional from Doctoralia
 */
export interface Doctor {
  /** Unique identifier */
  id?: bigint;
  /** Full name of the doctor */
  fullName: string;
  /** Medical specialty (e.g., Cardiología, Dermatología) */
  specialty: string;
  /** City where the doctor practices */
  city: string;
  /** Physical address of the clinic/office */
  address?: string;
  /** Phone country code (e.g., +51 for Peru) */
  phoneCountryCode?: string;
  /** Phone number without country code */
  phoneNumber?: string;
  /** Average rating from reviews (0-5) */
  rating?: number;
  /** Total number of reviews */
  reviewCount?: number;
  /** URL to the doctor's profile on Doctoralia */
  sourceProfileUrl: string;
}

/**
 * Raw doctor data as scraped from Doctoralia
 */
export interface RawDoctorData {
  fullName: string;
  specialty: string;
  city: string;
  address?: string;
  phone?: string;
  rating?: string;
  reviewCount?: string;
  profileUrl: string;
}

/**
 * Doctor data ready for database insertion
 */
export interface DoctorCreateInput {
  full_name: string;
  specialty: string;
  city: string;
  address?: string;
  phone_country_code?: string;
  phone_number?: string;
  rating?: number;
  review_count?: number;
  source_profile_url: string;
}

/**
 * Converts a Doctor entity to database input format
 */
export function doctorToCreateInput(doctor: Doctor): DoctorCreateInput {
  return {
    full_name: doctor.fullName,
    specialty: doctor.specialty,
    city: doctor.city,
    address: doctor.address,
    phone_country_code: doctor.phoneCountryCode,
    phone_number: doctor.phoneNumber,
    rating: doctor.rating,
    review_count: doctor.reviewCount,
    source_profile_url: doctor.sourceProfileUrl,
  };
}

/**
 * Parses raw phone data into country code and number
 */
export function parsePhone(phone?: string): { countryCode?: string; number?: string } {
  if (!phone) return {};

  const cleaned = phone.replace(/\s+/g, '');
  const match = cleaned.match(/^(\+\d{1,3})(.*)$/);

  if (match) {
    return {
      countryCode: match[1],
      number: match[2],
    };
  }

  return { number: cleaned };
}
