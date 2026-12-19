import { z } from 'zod';

export const runnerNameSchema = z.enum(['playwright', 'vitest']).default('playwright');
