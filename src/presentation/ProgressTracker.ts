import cliProgress from 'cli-progress';
import { Logger } from './Logger';

/**
 * Progress bar configuration
 */
export interface ProgressConfig {
  name: string;
  total: number;
  showETA: boolean;
  showSpeed: boolean;
}

/**
 * Tracks progress for long-running operations
 * Uses cli-progress for visual progress bars
 */
export class ProgressTracker {
  private bars: Map<string, cliProgress.SingleBar> = new Map();
  private multiBar: cliProgress.MultiBar;
  private logger: Logger;
  private startTimes: Map<string, number> = new Map();

  constructor(logger: Logger) {
    this.logger = logger;
    this.multiBar = new cliProgress.MultiBar({
      clearOnComplete: false,
      hideCursor: true,
      format: '{name} |{bar}| {percentage}% | {value}/{total} | ETA: {eta}s | {message}',
      barCompleteChar: '\u2588',
      barIncompleteChar: '\u2591',
    }, cliProgress.Presets.shades_classic);
  }

  /**
   * Starts a new progress bar
   */
  start(config: ProgressConfig): void {
    const bar = this.multiBar.create(config.total, 0, {
      name: config.name.padEnd(20),
      message: 'Starting...',
    });
    this.bars.set(config.name, bar);
    this.startTimes.set(config.name, Date.now());
  }

  /**
   * Updates progress for a specific bar
   */
  update(name: string, current: number, message?: string): void {
    const bar = this.bars.get(name);
    if (bar) {
      bar.update(current, { message: message ?? '' });
    }
  }

  /**
   * Increments progress by one
   */
  increment(name: string, message?: string): void {
    const bar = this.bars.get(name);
    if (bar) {
      bar.increment({ message: message ?? '' });
    }
  }

  /**
   * Completes a progress bar
   */
  complete(name: string): void {
    const bar = this.bars.get(name);
    const startTime = this.startTimes.get(name);

    if (bar) {
      bar.stop();
      this.bars.delete(name);
    }

    if (startTime) {
      const duration = Date.now() - startTime;
      this.logger.info(`${name} completed in ${this.formatDuration(duration)}`);
      this.startTimes.delete(name);
    }
  }

  /**
   * Stops all progress bars
   */
  stopAll(): void {
    this.multiBar.stop();
    this.bars.clear();
    this.startTimes.clear();
  }

  /**
   * Creates a simple progress callback
   */
  createCallback(name: string, total: number): (current: number, _total: number, message: string) => void {
    this.start({ name, total, showETA: true, showSpeed: true });

    return (current: number, _total: number, message: string): void => {
      this.update(name, current, message);
      if (current >= total) {
        this.complete(name);
      }
    };
  }

  /**
   * Formats duration in human-readable format
   */
  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(1);
    return `${minutes}m ${seconds}s`;
  }
}

/**
 * Simple inline progress display (no progress bar)
 */
export class SimpleProgress {
  private logger: Logger;
  private startTime: number = 0;
  private name: string = '';
  private total: number = 0;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  /**
   * Starts tracking
   */
  start(name: string, total: number): void {
    this.name = name;
    this.total = total;
    this.startTime = Date.now();
    this.logger.info(`Starting ${name}...`);
  }

  /**
   * Updates progress
   */
  update(current: number, message?: string): void {
    const percentage = Math.round((current / this.total) * 100);
    const elapsed = Date.now() - this.startTime;
    const eta = current > 0 ? Math.round((elapsed / current) * (this.total - current) / 1000) : 0;

    process.stdout.write(
      `\r${this.name}: ${current}/${this.total} (${percentage}%) | ETA: ${eta}s ${message ? `| ${message}` : ''}`.padEnd(80)
    );
  }

  /**
   * Completes tracking
   */
  complete(): void {
    const duration = Date.now() - this.startTime;
    process.stdout.write('\n');
    this.logger.success(`${this.name} completed in ${this.formatDuration(duration)}`);
  }

  /**
   * Creates a progress callback
   */
  createCallback(name: string, total: number): (current: number, _total: number, message: string) => void {
    this.start(name, total);

    return (current: number, _total: number, message: string): void => {
      this.update(current, message);
      if (current >= total) {
        this.complete();
      }
    };
  }

  private formatDuration(ms: number): string {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = ((ms % 60000) / 1000).toFixed(1);
    return `${minutes}m ${seconds}s`;
  }
}
