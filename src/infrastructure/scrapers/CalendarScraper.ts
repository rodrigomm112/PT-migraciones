/**
 * Simple Calendar Scraper using Puppeteer
 * Extracts real calendar availability from Doctoralia profiles
 */

import puppeteer, { Browser, Page } from 'puppeteer';
import { AvailabilitySlot, RealCalendarSlot } from '../../domain/entities';
import { Logger } from '../../presentation/Logger';

export class CalendarScraper {
  private browser: Browser | null = null;
  private logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  async initialize(): Promise<void> {
    this.logger.info('Initializing Puppeteer browser...');
    this.browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    });
    this.logger.info('Browser initialized');
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
      this.logger.info('Browser closed');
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
          } catch {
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

    } catch {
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
