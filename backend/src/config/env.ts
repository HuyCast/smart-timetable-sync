import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  DATABASE_URL: z.string().default('file:./dev.db'),
  FRONTEND_URL: z.string().default('http://localhost:5173'),
  ENCRYPTION_KEY: z
    .string()
    .length(64, 'ENCRYPTION_KEY must be a 64-character hex string (32 bytes)')
    .default('9f8e7d6c5b4a392817263544536271809f8e7d6c5b4a39281726354453627180'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().optional().default(''),
  GOOGLE_REDIRECT_URI: z.string().default('http://localhost:4000/api/google/callback'),
  GOOGLE_WEBHOOK_URL: z.string().optional().default(''),
});

export const env = envSchema.parse(process.env);
