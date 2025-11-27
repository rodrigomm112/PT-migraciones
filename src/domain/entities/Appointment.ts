/**
 * Appointment status enum
 */
export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled';

/**
 * Visit modality enum
 */
export type VisitModality = 'in_person' | 'online';

/**
 * Appointment entity representing a medical appointment
 */
export interface Appointment {
  /** Unique identifier */
  id?: bigint;
  /** ID of the doctor */
  doctorId: bigint;
  /** ID of the patient */
  patientId: bigint;
  /** ID of the treatment */
  treatmentId: bigint;
  /** Start timestamp of the appointment */
  startAt: Date;
  /** End timestamp of the appointment */
  endAt: Date;
  /** Current status of the appointment */
  status: AppointmentStatus;
}

/**
 * Appointment data ready for database insertion
 */
export interface AppointmentCreateInput {
  doctor_id: bigint;
  patient_id: bigint;
  treatment_id: bigint;
  start_at: Date;
  end_at: Date;
  status: AppointmentStatus;
}

/**
 * Converts an Appointment entity to database input format
 */
export function appointmentToCreateInput(appointment: Appointment): AppointmentCreateInput {
  return {
    doctor_id: appointment.doctorId,
    patient_id: appointment.patientId,
    treatment_id: appointment.treatmentId,
    start_at: appointment.startAt,
    end_at: appointment.endAt,
    status: appointment.status,
  };
}

/**
 * Doctor availability entity
 */
export interface DoctorAvailability {
  /** Unique identifier */
  id?: bigint;
  /** ID of the doctor */
  doctorId: bigint;
  /** Start timestamp of availability */
  startAt: Date;
  /** End timestamp of availability */
  endAt: Date;
  /** Type of consultation */
  modality: VisitModality;
}

/**
 * Availability data ready for database insertion
 */
export interface AvailabilityCreateInput {
  doctor_id: bigint;
  start_at: Date;
  end_at: Date;
  modality: VisitModality;
}

/**
 * Raw availability data from scraping
 */
export interface RawAvailabilityData {
  /** Associated doctor profile URL */
  doctorProfileUrl: string;
  /** Date string */
  date: string;
  /** Time slots available */
  timeSlots: Array<{
    time: string;
    modality: string;
  }>;
}

/**
 * Generated appointment data for JSON storage
 */
export interface GeneratedAppointment {
  doctorId: number;
  patientId: number;
  treatmentId: number;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  generatedAt: string;
}

/**
 * Converts an AvailabilityCreateInput to database input format
 */
export function availabilityToCreateInput(availability: DoctorAvailability): AvailabilityCreateInput {
  return {
    doctor_id: availability.doctorId,
    start_at: availability.startAt,
    end_at: availability.endAt,
    modality: availability.modality,
  };
}
