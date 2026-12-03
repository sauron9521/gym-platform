import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

import type { AppEnv } from '../../../src/common/config/env.schema.js';
import { PrismaService } from '../../../src/infra/database/index.js';
import { useTestDatabase } from '../../utility/test-db-helper.js';

describe('PostgreSQL pool capacity and recovery', () => {
  it('isolates saturated replica pools, preserves UTC, and releases connections at shutdown', async () => {
    useTestDatabase();
    const url = new URL(process.env.DATABASE_URL!);
    url.searchParams.set('options', '-c timezone=Europe/Kyiv');
    const config = new ConfigService<AppEnv, true>({
      DATABASE_URL: url.toString(),
      DATABASE_POOL_MAX: 1,
      DATABASE_POOL_CONNECT_TIMEOUT_MS: 500,
      DATABASE_POOL_IDLE_TIMEOUT_MS: 10_000,
    });
    const prisma = new PrismaService(config);
    const replica = new PrismaService(config);
    let release!: () => void;
    let entered!: () => void;
    const ready = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    let shutdown: Promise<void> | undefined;
    try {
      await prisma.onModuleInit();
      await replica.onModuleInit();
      const transaction = prisma.$transaction(
        async (tx) => {
          const rows = await tx.$queryRaw<
            Array<{ pid: number; zone: string }>
          >`SELECT pg_backend_pid() AS pid, current_setting('TimeZone') AS zone`;
          entered();
          await hold;
          return rows;
        },
        { timeout: 15_000 },
      );
      let peerPid: number;
      try {
        await Promise.race([
          ready,
          transaction.then(() => {
            throw new Error('Transaction ended before acquisition');
          }),
        ]);
        const [peer] = await replica.$queryRaw<
          Array<{ pid: number; zone: string }>
        >`SELECT pg_backend_pid() AS pid, current_setting('TimeZone') AS zone`;
        expect(peer.zone).toBe('UTC');
        await expect(prisma.$queryRaw`SELECT 1`).rejects.toThrow();

        peerPid = peer.pid;
      } finally {
        release();
        await transaction;
      }
      const [heldConnection] = await transaction;
      expect(heldConnection.zone).toBe('UTC');
      expect(heldConnection.pid).not.toBe(peerPid);
      await expect(
        prisma.$queryRaw`SELECT pg_backend_pid() AS pid, current_setting('TimeZone') AS zone`,
      ).resolves.toEqual([heldConnection]);

      const connectionIsOpen = () =>
        replica.$queryRaw<Array<{ connected: boolean }>>`
          SELECT EXISTS (
            SELECT 1 FROM pg_stat_activity WHERE pid = ${heldConnection.pid}
          ) AS connected
        `;
      await expect(connectionIsOpen()).resolves.toEqual([{ connected: true }]);
      shutdown = prisma.onApplicationShutdown();
      await shutdown;
      await vi.waitFor(async () => {
        await expect(connectionIsOpen()).resolves.toEqual([{ connected: false }]);
      });
    } finally {
      await Promise.all([
        shutdown ?? prisma.onApplicationShutdown(),
        replica.onApplicationShutdown(),
      ]);
    }
  }, 20_000);
  it('keeps PostgreSQL connected until an in-flight HTTP request finishes during app.close', async () => {
    useTestDatabase();
    let entered!: () => void;
    let release!: () => void;
    const started = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const hold = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prisma = new PrismaService(
      new ConfigService<AppEnv, true>({
        DATABASE_URL: process.env.DATABASE_URL!,
      }),
    );
    @Controller('drain-probe')
    class DrainProbeController {
      @Get()
      async read() {
        entered();
        await hold;
        await prisma.$queryRaw`SELECT 1`;
        return { ok: true };
      }
    }
    const module = await Test.createTestingModule({
      controllers: [DrainProbeController],
      providers: [{ provide: PrismaService, useValue: prisma }],
    }).compile();
    const app = module.createNestApplication();
    const disconnect = vi.spyOn(prisma, '$disconnect');
    let closing: Promise<void> | undefined;
    try {
      await app.listen(0, '127.0.0.1');
      const response = fetch((await app.getUrl()) + '/drain-probe');
      await Promise.race([
        started,
        response.then(() => {
          throw new Error('Request ended before drain');
        }),
      ]);
      closing = app.close();
      await vi.waitFor(() => expect(app.getHttpServer().listening).toBe(false));
      expect(disconnect).not.toHaveBeenCalled();
      release();
      const result = await response;
      expect(result.status).toBe(200);
      expect(await result.json()).toEqual({ ok: true });
      await closing;
      expect(disconnect).toHaveBeenCalledOnce();
    } finally {
      release();
      await (closing ?? app.close());
      disconnect.mockRestore();
    }
  }, 20_000);
});
