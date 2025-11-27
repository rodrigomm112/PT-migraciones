import winston from 'winston';

/**
 * Log levels supported by the Logger
 */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

/**
 * Logger configuration options
 */
export interface LoggerConfig {
  level: LogLevel;
  showTimestamp: boolean;
  colorize: boolean;
}

/**
 * Custom logger using Winston
 * Provides structured logging with timestamps and levels
 */
export class Logger {
  private logger: winston.Logger;

  constructor(config: Partial<LoggerConfig> = {}) {
    const level = config.level ?? (process.env.LOG_LEVEL as LogLevel) ?? 'info';
    const showTimestamp = config.showTimestamp ?? true;
    const colorize = config.colorize ?? true;

    // Custom format
    const customFormat = winston.format.printf(({ level, message, timestamp }) => {
      const ts = showTimestamp ? `[${timestamp}] ` : '';
      return `${ts}${level}: ${message}`;
    });

    this.logger = winston.createLogger({
      level,
      format: winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        colorize ? winston.format.colorize({ all: true }) : winston.format.uncolorize(),
        customFormat
      ),
      transports: [
        new winston.transports.Console(),
      ],
    });
  }

  /**
   * Logs an error message
   */
  error(message: string, ...meta: unknown[]): void {
    this.logger.error(message, ...meta);
  }

  /**
   * Logs a warning message
   */
  warn(message: string, ...meta: unknown[]): void {
    this.logger.warn(message, ...meta);
  }

  /**
   * Logs an info message
   */
  info(message: string, ...meta: unknown[]): void {
    this.logger.info(message, ...meta);
  }

  /**
   * Logs a debug message
   */
  debug(message: string, ...meta: unknown[]): void {
    this.logger.debug(message, ...meta);
  }

  /**
   * Logs a success message (info level with special formatting)
   */
  success(message: string): void {
    this.logger.info(`✓ ${message}`);
  }

  /**
   * Logs a step in a process
   */
  step(stepNumber: number, totalSteps: number, message: string): void {
    this.logger.info(`[${stepNumber}/${totalSteps}] ${message}`);
  }

  /**
   * Logs a section header
   */
  section(title: string): void {
    const line = '='.repeat(50);
    this.logger.info('');
    this.logger.info(line);
    this.logger.info(title.toUpperCase());
    this.logger.info(line);
  }

  /**
   * Logs a subsection header
   */
  subsection(title: string): void {
    this.logger.info(`\n--- ${title} ---`);
  }

  /**
   * Logs a key-value pair
   */
  keyValue(key: string, value: unknown): void {
    this.logger.info(`  ${key}: ${value}`);
  }

  /**
   * Logs statistics in a formatted way
   */
  stats(title: string, stats: Record<string, unknown>): void {
    this.subsection(title);
    for (const [key, value] of Object.entries(stats)) {
      this.keyValue(key, value);
    }
  }

  /**
   * Creates a child logger with a prefix
   */
  child(prefix: string): Logger {
    const childLogger = new Logger();
    const originalInfo = childLogger.info.bind(childLogger);
    childLogger.info = (message: string, ...meta: unknown[]) => {
      originalInfo(`[${prefix}] ${message}`, ...meta);
    };
    return childLogger;
  }

  // ============================================
  // CLI Progress Tracking Methods
  // ============================================
  private phaseStartTime: number = Date.now();

  /**
   * Formats milliseconds to human readable time
   */
  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return minutes > 0 ? `${minutes}m ${secs}s` : `${secs}s`;
  }

  /**
   * Starts a new phase with a header
   */
  startPhase(phaseName: string): void {
    this.phaseStartTime = Date.now();
    this.logger.info(`\n📋 ${phaseName}`);
  }

  /**
   * Ends the current phase with duration
   */
  endPhase(message: string): void {
    const duration = this.formatDuration(Date.now() - this.phaseStartTime);
    this.logger.info(`✅ ${message} (${duration})`);
  }

  /**
   * Logs progress update (current/total)
   */
  progress(current: number, total: number, message: string): void {
    const percentage = Math.round((current / total) * 100);
    const bar = this.createProgressBar(percentage);
    process.stdout.write(`\r${bar} ${percentage}% - ${message}`);
    if (current === total) {
      process.stdout.write('\n');
    }
  }

  /**
   * Creates a simple progress bar
   */
  private createProgressBar(percentage: number): string {
    const width = 20;
    const filled = Math.round((percentage / 100) * width);
    const empty = width - filled;
    return `[${'█'.repeat(filled)}${'░'.repeat(empty)}]`;
  }
}

// Export singleton instance
let loggerInstance: Logger | null = null;

export function getLogger(config?: Partial<LoggerConfig>): Logger {
  if (!loggerInstance) {
    loggerInstance = new Logger(config);
  }
  return loggerInstance;
}
