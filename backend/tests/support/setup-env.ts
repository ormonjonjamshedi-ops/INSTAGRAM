import { loadEnvFile } from '../../src/core/config.js';
import { assertTestDatabase } from './test-database.js';

// Every test file talks to the test database, never to DATABASE_URL from .env.
loadEnvFile();
process.env.DATABASE_URL = assertTestDatabase(process.env);
