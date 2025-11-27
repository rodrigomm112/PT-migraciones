#!/usr/bin/env node
/**
 * Docker Entrypoint Script
 *
 * Handles:
 * 1. Wait for database to be ready
 * 2. Run Prisma migrations
 * 3. Start the main application
 */

const { execSync, spawn } = require('child_process');
const net = require('net');

const MAX_RETRIES = 30;
const RETRY_DELAY_MS = 2000;

/**
 * Logs with timestamp
 */
function log(message) {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
}

/**
 * Logs error with timestamp
 */
function logError(message) {
  const timestamp = new Date().toISOString();
  console.error(`[${timestamp}] ERROR: ${message}`);
}

/**
 * Parses DATABASE_URL to extract host and port
 */
function parseDatabaseUrl(url) {
  try {
    // postgresql://user:pass@host:port/dbname?schema=xxx
    const match = url.match(/@([^:]+):(\d+)\//);
    if (match) {
      return { host: match[1], port: parseInt(match[2], 10) };
    }
    // Default
    return { host: 'db', port: 5432 };
  } catch {
    return { host: 'db', port: 5432 };
  }
}

/**
 * Checks if a TCP port is open
 */
function checkPort(host, port, timeout = 5000) {
  return new Promise((resolve) => {
    const socket = new net.Socket();

    socket.setTimeout(timeout);

    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });

    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });

    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });

    socket.connect(port, host);
  });
}

/**
 * Waits for PostgreSQL to be ready
 */
async function waitForDatabase() {
  log('Waiting for PostgreSQL to be ready...');

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is not set');
  }

  const { host, port } = parseDatabaseUrl(connectionString);
  log(`Checking PostgreSQL at ${host}:${port}...`);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const isOpen = await checkPort(host, port);

    if (isOpen) {
      log(`PostgreSQL port is open! (attempt ${attempt}/${MAX_RETRIES})`);

      // Additional wait for PostgreSQL to be fully ready
      await new Promise(resolve => setTimeout(resolve, 2000));

      // Port is open, PostgreSQL is ready
      log('PostgreSQL is fully ready!');
      return true;
    } else {
      log(`PostgreSQL not ready (attempt ${attempt}/${MAX_RETRIES})`);
    }

    if (attempt < MAX_RETRIES) {
      await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }

  throw new Error(`PostgreSQL not available after ${MAX_RETRIES} attempts`);
}

/**
 * Runs Prisma schema push (creates tables)
 */
async function runMigrations() {
  log('Pushing Prisma schema to database...');

  try {
    execSync('npx prisma db push --accept-data-loss', {
      stdio: 'inherit',
      env: process.env
    });
    log('Schema pushed successfully!');
  } catch (error) {
    logError(`Schema push failed: ${error.message}`);
    throw error;
  }
}

/**
 * Generates Prisma client (if needed)
 */
async function generatePrismaClient() {
  log('Ensuring Prisma client is generated...');

  try {
    execSync('npx prisma generate', {
      stdio: 'inherit',
      env: process.env
    });
    log('Prisma client ready!');
  } catch (error) {
    logError(`Prisma generate failed: ${error.message}`);
    throw error;
  }
}

/**
 * Starts the data loading script (loads pre-scraped JSON into database)
 */
function startApplication() {
  log('Starting Doctoralia Data Loader...');
  log('');
  log('='.repeat(60));
  log('  DOCTORALIA DATA LOADER');
  log('  Loading pre-scraped JSON data into PostgreSQL...');
  log('  (No scraping - data already exists in /data folder)');
  log('='.repeat(60));
  log('');

  const child = spawn('node', ['dist/loadData.js'], {
    stdio: 'inherit',
    env: process.env
  });

  child.on('error', (error) => {
    logError(`Application error: ${error.message}`);
    process.exit(1);
  });

  child.on('exit', (code) => {
    if (code === 0) {
      log('');
      log('='.repeat(60));
      log('  DATA LOADING COMPLETED SUCCESSFULLY!');
      log('='.repeat(60));
      log('');
      log('The database has been populated with:');
      log('  - Real doctors from Doctoralia Peru (from JSON)');
      log('  - Treatments and availability data');
      log('  - Fictitious patients and appointments');
      log('');
      log('Data loaded from ./data directory.');
      log('');
    } else {
      logError(`Application exited with code ${code}`);
    }
    process.exit(code || 0);
  });
}

/**
 * Main entry point
 */
async function main() {
  log('');
  log('='.repeat(60));
  log('  DOCKER ENTRYPOINT');
  log('  Initializing Doctoralia Migration Pipeline...');
  log('='.repeat(60));
  log('');

  try {
    // Step 1: Wait for database
    await waitForDatabase();

    // Step 2: Generate Prisma client (ensures it matches the schema)
    await generatePrismaClient();

    // Step 3: Run migrations
    await runMigrations();

    // Step 4: Start the application
    startApplication();

  } catch (error) {
    logError(`Startup failed: ${error.message}`);
    process.exit(1);
  }
}

// Run
main();
