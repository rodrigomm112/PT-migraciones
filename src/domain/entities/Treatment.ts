/**
 * Treatment entity representing a medical service offered by a doctor
 */
export interface Treatment {
  /** Unique identifier */
  id?: bigint;
  /** ID of the doctor offering this treatment */
  doctorId: bigint;
  /** Name of the treatment/service */
  name: string;
  /** Price of the treatment (if available) */
  price?: number;
  /** Currency code (e.g., PEN, USD) */
  currency?: string;
  /** Duration of the treatment in minutes */
  durationMinutes?: number;
}

/**
 * Raw treatment data as scraped from Doctoralia
 */
export interface RawTreatmentData {
  /** Name of the treatment */
  name: string;
  /** Price as string (may include currency symbol) */
  price?: string;
  /** Duration as string */
  duration?: string;
  /** Associated doctor profile URL */
  doctorProfileUrl: string;
}

/**
 * Treatment data ready for database insertion
 */
export interface TreatmentCreateInput {
  doctor_id: bigint;
  name: string;
  price?: number;
  currency?: string;
  duration_minutes?: number;
}

/**
 * Converts a Treatment entity to database input format
 */
export function treatmentToCreateInput(treatment: Treatment): TreatmentCreateInput {
  return {
    doctor_id: treatment.doctorId,
    name: treatment.name,
    price: treatment.price,
    currency: treatment.currency,
    duration_minutes: treatment.durationMinutes,
  };
}

/**
 * Parses a price string and extracts numeric value and currency
 */
export function parsePrice(priceStr?: string): { price?: number; currency?: string } {
  if (!priceStr) return {};

  // Common currency patterns
  const patterns = [
    /S\/\.?\s*(\d+(?:[.,]\d+)?)/i, // Peruvian Sol (S/. or S/)
    /PEN\s*(\d+(?:[.,]\d+)?)/i,    // PEN code
    /(\d+(?:[.,]\d+)?)\s*(?:soles?|PEN)/i, // Number followed by currency
    /\$\s*(\d+(?:[.,]\d+)?)/,      // USD
  ];

  for (const pattern of patterns) {
    const match = priceStr.match(pattern);
    if (match) {
      const price = parseFloat(match[1].replace(',', '.'));
      const currency = priceStr.toLowerCase().includes('sol') || priceStr.includes('S/')
        ? 'PEN'
        : priceStr.includes('$') ? 'USD' : 'PEN';
      return { price, currency };
    }
  }

  // Try to extract just a number
  const numMatch = priceStr.match(/(\d+(?:[.,]\d+)?)/);
  if (numMatch) {
    return { price: parseFloat(numMatch[1].replace(',', '.')), currency: 'PEN' };
  }

  return {};
}

/**
 * Parses duration string to minutes
 */
export function parseDuration(durationStr?: string): number | undefined {
  if (!durationStr) return undefined;

  const hourMatch = durationStr.match(/(\d+)\s*(?:hora|hour|h)/i);
  const minMatch = durationStr.match(/(\d+)\s*(?:min|minuto|minute|m(?!\w))/i);

  let totalMinutes = 0;

  if (hourMatch) {
    totalMinutes += parseInt(hourMatch[1], 10) * 60;
  }

  if (minMatch) {
    totalMinutes += parseInt(minMatch[1], 10);
  }

  return totalMinutes > 0 ? totalMinutes : undefined;
}
