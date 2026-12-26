import { DateTime } from 'luxon';
import { prisma } from '../../lib/prisma.js';
import { runConflictDetection } from '../conflict/engine.js';
import {
  registerGoogleWatchChannel,
  syncExternalGoogleEvents,
} from '../google/calendarSync.js';
import { runFullTimetableSync } from '../sync/orchestrator.js';

const lastPolledAt = new Map<string, number>();
let workerTimer: NodeJS.Timeout | null = null;
let googleReconcileTimer: NodeJS.Timeout | null = null;

async function pollTick() {
  try {
    const connections = await prisma.universityConnection.findMany({
      where: {
        connectionStatus: { in: ['connected', 'error'] },
        encryptedAccessToken: { not: null },
      },
    });

    const nowMs = Date.now();
    for (const conn of connections) {
      const intervalMs = Math.max(60, conn.pollingIntervalSec || 90) * 1000;
      const last = lastPolledAt.get(conn.userId) ?? 0;
      if (nowMs - last >= intervalMs) {
        lastPolledAt.set(conn.userId, nowMs);
        await runFullTimetableSync({
          userId: conn.userId,
          syncType: 'UNIVERSITY_POLL',
        });
      }
    }
  } catch (err) {
    console.error('[BackgroundWorker] Poll tick error:', err);
  }
}

async function googleReconcileTick() {
  try {
    const gConns = await prisma.googleConnection.findMany({
      where: { connectionStatus: 'connected' },
    });

    const now = DateTime.now().setZone('Asia/Ho_Chi_Minh');
    const winStart = now.minus({ days: 7 }).toJSDate();
    const winEnd = now.plus({ days: 60 }).toJSDate();

    for (const gc of gConns) {
      try {
        await syncExternalGoogleEvents(gc.userId, winStart, winEnd);
        await runConflictDetection(
          gc.userId,
          winStart,
          winEnd,
          'Đối chiếu sự kiện Google Calendar định kỳ'
        );

        // Renew Google push channel if expiring within 24 hours
        if (
          gc.syncChannelExpiry &&
          gc.syncChannelExpiry.getTime() - Date.now() < 24 * 60 * 60 * 1000
        ) {
          await registerGoogleWatchChannel(gc.userId);
        }
      } catch (err) {
        console.error(`[BackgroundWorker] Google reconcile failed for ${gc.userId}:`, err);
      }
    }
  } catch (err) {
    console.error('[BackgroundWorker] Google reconcile tick error:', err);
  }
}

export function startBackgroundWorker() {
  if (workerTimer) return;
  console.log('[BackgroundWorker] Starting NCTU polling & Google Calendar reconciliation worker');

  // Check every 15s which users are due for polling (respecting each user's pollingIntervalSec)
  workerTimer = setInterval(() => {
    void pollTick();
  }, 15_000);

  // Reconcile Google Calendar external events every 5 minutes
  googleReconcileTimer = setInterval(() => {
    void googleReconcileTick();
  }, 5 * 60_000);

  // Run an initial tick shortly after startup to recover from restarts
  setTimeout(() => {
    void pollTick();
  }, 5_000);
}

export function stopBackgroundWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
  if (googleReconcileTimer) {
    clearInterval(googleReconcileTimer);
    googleReconcileTimer = null;
  }
}
