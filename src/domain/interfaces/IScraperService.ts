import { RawDoctorData, RawTreatmentData, RawAvailabilityData } from '../entities';

/**
 * Scraper configuration options
 */
export interface ScraperConfig {
  /** Delay between requests in milliseconds */
  delayMs: number;
  /** Maximum number of retries for failed requests */
  maxRetries: number;
  /** Base delay for exponential backoff in milliseconds */
  retryDelayMs: number;
  /** List of user agents to rotate */
  userAgents: string[];
  /** Whether to use headless browser mode */
  headless: boolean;
  /** Request timeout in milliseconds */
  timeoutMs: number;
}

/**
 * Result of a scraping operation
 */
export interface ScrapeResult<T> {
  /** Whether the operation was successful */
  success: boolean;
  /** Scraped data (if successful) */
  data?: T;
  /** Error message (if failed) */
  error?: string;
  /** URL that was scraped */
  url: string;
  /** Time taken in milliseconds */
  durationMs: number;
}

/**
 * Progress callback for scraping operations
 */
export type ScrapeProgressCallback = (current: number, total: number, message: string) => void;

/**
 * Interface for scraper services
 */
export interface IScraperService {
  /**
   * Initializes the scraper (e.g., launches browser)
   */
  initialize(): Promise<void>;

  /**
   * Scrapes doctor data from the source
   * @param cities - Cities to scrape doctors from
   * @param onProgress - Progress callback
   */
  scrapeDoctors(
    cities: string[],
    onProgress?: ScrapeProgressCallback
  ): Promise<ScrapeResult<RawDoctorData[]>>;

  /**
   * Scrapes treatment data for a doctor
   * @param doctorUrl - URL of the doctor's profile
   */
  scrapeTreatments(doctorUrl: string): Promise<ScrapeResult<RawTreatmentData[]>>;

  /**
   * Scrapes availability data for a doctor
   * @param doctorUrl - URL of the doctor's profile
   */
  scrapeAvailability(doctorUrl: string): Promise<ScrapeResult<RawAvailabilityData>>;

  /**
   * Closes the scraper and releases resources
   */
  close(): Promise<void>;
}

/**
 * Interface for cacheable scraper operations
 */
export interface ICacheableScaper extends IScraperService {
  /**
   * Checks if cached data exists
   * @param key - Cache key
   */
  hasCache(key: string): boolean;

  /**
   * Gets cached data
   * @param key - Cache key
   */
  getCache<T>(key: string): T | null;

  /**
   * Sets cached data
   * @param key - Cache key
   * @param data - Data to cache
   */
  setCache<T>(key: string, data: T): void;

  /**
   * Clears all cached data
   */
  clearCache(): void;
}
