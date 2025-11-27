import { faker } from '@faker-js/faker';
import {
  Appointment,
  AppointmentStatus,
  DoctorAvailability,
  Treatment,
  GeneratedAppointment,
} from '../../domain/entities';
import {
  IAppointmentGenerator,
  GenerationResult,
  AppointmentGenerationContext,
  DataGeneratorConfig,
  GenerationProgressCallback,
} from '../../domain/interfaces';
import { Logger } from '../../presentation/Logger';

/**
 * Generator for fictitious appointment data
 * Ensures appointments are within doctor availability and don't overlap
 */
export class AppointmentGenerator implements IAppointmentGenerator {
  private logger: Logger;
  private existingAppointments: Map<string, Appointment[]> = new Map();

  constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Generates fictitious appointments
   */
  async generate(
    count: number,
    context: AppointmentGenerationContext,
    config: DataGeneratorConfig,
    onProgress?: GenerationProgressCallback
  ): Promise<GenerationResult<Appointment>> {
    const startTime = Date.now();
    const appointments: Appointment[] = [];
    const warnings: string[] = [];

    this.logger.info(`Generating ${count} appointments...`);
    this.existingAppointments.clear();

    // Calculate status distribution
    const statusCounts = {
      completed: Math.floor(count * config.statusDistribution.completed),
      scheduled: Math.floor(count * config.statusDistribution.scheduled),
      cancelled: Math.floor(count * config.statusDistribution.cancelled),
    };

    // Adjust for rounding
    const total = statusCounts.completed + statusCounts.scheduled + statusCounts.cancelled;
    if (total < count) {
      statusCounts.completed += count - total;
    }

    this.logger.info(`Status distribution: completed=${statusCounts.completed}, scheduled=${statusCounts.scheduled}, cancelled=${statusCounts.cancelled}`);

    let generated = 0;
    let attempts = 0;
    const maxAttempts = count * 10;

    while (generated < count && attempts < maxAttempts) {
      attempts++;

      try {
        const appointment = this.generateAppointment(context, config, statusCounts, generated);

        if (!appointment) {
          continue;
        }

        // Validate the appointment
        const doctorId = appointment.doctorId.toString();
        const doctorAppointments = this.existingAppointments.get(doctorId) ?? [];

        if (!this.validateNoOverlap(appointment, doctorAppointments)) {
          continue;
        }

        const availability = context.availabilityByDoctor.get(appointment.doctorId) ?? [];
        if (!this.validateWithinAvailability(appointment, availability)) {
          continue;
        }

        // Add to existing appointments
        doctorAppointments.push(appointment);
        this.existingAppointments.set(doctorId, doctorAppointments);
        appointments.push(appointment);
        generated++;

        if (onProgress && generated % 50 === 0) {
          onProgress(generated, count, `Generated ${generated}/${count} appointments`);
        }
      } catch (error) {
        const message = `Error generating appointment: ${error}`;
        warnings.push(message);
        this.logger.debug(message);
      }
    }

    if (generated < count) {
      warnings.push(`Only generated ${generated}/${count} appointments after ${attempts} attempts`);
      this.logger.warn(warnings[warnings.length - 1]);
    }

    const durationMs = Date.now() - startTime;
    this.logger.info(`Generated ${appointments.length} appointments in ${durationMs}ms`);

    return {
      data: appointments,
      count: appointments.length,
      durationMs,
      warnings,
    };
  }

  /**
   * Generates a single appointment
   */
  private generateAppointment(
    context: AppointmentGenerationContext,
    config: DataGeneratorConfig,
    statusCounts: { completed: number; scheduled: number; cancelled: number },
    currentIndex: number
  ): Appointment | null {
    // Select a random doctor
    if (context.doctors.length === 0) {
      return null;
    }
    const doctor = faker.helpers.arrayElement(context.doctors);

    // Get treatments for this doctor
    const treatments = context.treatmentsByDoctor.get(doctor.id);
    if (!treatments || treatments.length === 0) {
      return null;
    }
    const treatment = faker.helpers.arrayElement(treatments);

    // Get availability for this doctor
    const availability = context.availabilityByDoctor.get(doctor.id);
    if (!availability || availability.length === 0) {
      return null;
    }

    // Select a random availability slot
    const slot = faker.helpers.arrayElement(availability);

    // Select a random patient
    if (context.patients.length === 0) {
      return null;
    }
    const patient = faker.helpers.arrayElement(context.patients);

    // Generate appointment time within the slot
    const durationMinutes = treatment.durationMinutes ?? 30;
    const slotDuration = (slot.endAt.getTime() - slot.startAt.getTime()) / (1000 * 60);

    if (slotDuration < durationMinutes) {
      return null;
    }

    // Generate a random start time within the slot
    const maxStartOffset = Math.floor(slotDuration - durationMinutes);
    const startOffset = faker.number.int({ min: 0, max: maxStartOffset });
    const startAt = new Date(slot.startAt.getTime() + startOffset * 60 * 1000);
    const endAt = new Date(startAt.getTime() + durationMinutes * 60 * 1000);

    // Determine status based on distribution
    let status: AppointmentStatus;
    if (currentIndex < statusCounts.completed) {
      status = 'completed';
    } else if (currentIndex < statusCounts.completed + statusCounts.scheduled) {
      status = 'scheduled';
    } else {
      status = 'cancelled';
    }

    return {
      doctorId: doctor.id,
      patientId: patient.id,
      treatmentId: treatment.id!,
      startAt,
      endAt,
      status,
    };
  }

  /**
   * Validates that an appointment doesn't overlap with existing ones
   */
  validateNoOverlap(appointment: Appointment, existingAppointments: Appointment[]): boolean {
    for (const existing of existingAppointments) {
      // Check for overlap
      const startsWithin = appointment.startAt >= existing.startAt && appointment.startAt < existing.endAt;
      const endsWithin = appointment.endAt > existing.startAt && appointment.endAt <= existing.endAt;
      const contains = appointment.startAt <= existing.startAt && appointment.endAt >= existing.endAt;

      if (startsWithin || endsWithin || contains) {
        return false;
      }
    }
    return true;
  }

  /**
   * Validates that an appointment falls within doctor availability
   */
  validateWithinAvailability(
    appointment: Appointment,
    availability: DoctorAvailability[]
  ): boolean {
    for (const slot of availability) {
      if (appointment.startAt >= slot.startAt && appointment.endAt <= slot.endAt) {
        return true;
      }
    }
    return false;
  }

  /**
   * Converts appointments to JSON format for storage
   */
  toJSON(appointments: Appointment[]): GeneratedAppointment[] {
    const timestamp = new Date().toISOString();
    return appointments.map(a => ({
      doctorId: Number(a.doctorId),
      patientId: Number(a.patientId),
      treatmentId: Number(a.treatmentId),
      startAt: a.startAt.toISOString(),
      endAt: a.endAt.toISOString(),
      status: a.status,
      generatedAt: timestamp,
    }));
  }
}
