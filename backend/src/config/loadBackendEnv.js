import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

dotenv.config({ path: resolve(backendRoot, '.env') });
