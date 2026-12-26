import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { apiRouter } from './routes/api.js';
import { startBackgroundWorker } from './services/worker/backgroundSync.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: [env.FRONTEND_URL, 'http://localhost:5173', 'http://localhost:5174'],
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

app.use('/api', apiRouter);

app.listen(env.PORT, () => {
  console.log(`Smart Timetable Sync Backend listening on http://localhost:${env.PORT}`);
  startBackgroundWorker();
});
