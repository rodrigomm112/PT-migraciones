/**
 * Patient entity representing a fictitious patient
 */
export interface Patient {
  /** Unique identifier */
  id?: bigint;
  /** Full name of the patient */
  fullName: string;
  /** National ID document number (DNI in Peru) */
  documentNumber?: string;
  /** Phone number */
  phoneNumber?: string;
  /** Email address */
  email?: string;
}

/**
 * Patient data ready for database insertion
 */
export interface PatientCreateInput {
  full_name: string;
  document_number?: string;
  phone_number?: string;
  email?: string;
}

/**
 * Converts a Patient entity to database input format
 */
export function patientToCreateInput(patient: Patient): PatientCreateInput {
  return {
    full_name: patient.fullName,
    document_number: patient.documentNumber,
    phone_number: patient.phoneNumber,
    email: patient.email,
  };
}

/**
 * Generated patient data for JSON storage
 */
export interface GeneratedPatient {
  fullName: string;
  documentNumber: string;
  phoneNumber: string;
  email: string;
  /** Timestamp of generation */
  generatedAt: string;
}
