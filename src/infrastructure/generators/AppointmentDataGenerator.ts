/**
 * Appointment Data Generator
 * Generates fictitious appointments for testing
 */

import { faker } from '@faker-js/faker';
import {
  ScraperDoctor as Doctor,
  ScraperAppointment as Appointment,
} from '../../domain/entities';

export class AppointmentDataGenerator {
  /**
   * Generates fictitious appointments
   */
  generate(doctors: Doctor[], patientCount: number, count: number): Appointment[] {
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
      console.log('  Warning: No doctors with valid treatments/availability, using all doctors');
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
}
