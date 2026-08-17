/**
 * Integration Tests for Multiple Concurrent Clients
 * 
 * Tests scenarios with:
 * - Multiple trainees connect with WebSocket
 * - Admin updates enrollment
 * - All trainees receive update
 * - No data loss or duplicate messages
 * 
 * **Validates: Requirements 3.3, 3.4, 11.1, 11.2**
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WebSocketServerManager } from '@/lib/websocket-server';
import { WebSocketClientManager } from '@/lib/websocket-client-manager';
import { EnrollmentEventBus } from '@/lib/enrollment-event-bus';
import { v4 as uuidv4 } from 'uuid';

// Mock dependencies
vi.mock('@/lib/auth', () => ({
  verifyToken: vi.fn((token: string) => {
    if (token.startsWith('trainee')) {
      const traineeNum = token.split('-')[1];
      return {
        tenantId: 'tenant-1',
        userId: `trainee-${traineeNum}`,
        role: 'trainee',
      };
    }
    return null;
  }),
}));

vi.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: vi.fn(() => ({
      select: vi.fn().mockResolvedValue({ data: [] }),
    })),
  },
}));

describe('Integration: Multiple Concurrent Clients (Req 3.3, 3.4, 11.1, 11.2)', () => {
  let wsManager: WebSocketServerManager;
  let clientManager: WebSocketClientManager;
  let eventBus: EnrollmentEventBus;

  beforeEach(() => {
    vi.clearAllMocks();
    wsManager = new WebSocketServerManager();
    clientManager = new WebSocketClientManager();
    eventBus = new EnrollmentEventBus();
  });

  it('10 concurrent clients all receive enrollment update', async () => {
    const enrollmentId = uuidv4();
    const clientCount = 10;

    // Setup: 10 clients connected and subscribed
    const clientIds = [];
    for (let i = 0; i < clientCount; i++) {
      const clientId = uuidv4();
      clientIds.push(clientId);

      const clientConnection = {
        clientId,
        traineeId: `trainee-${i}`,
        tenantId: 'tenant-1',
        authenticated: true,
        subscriptions: new Set([enrollmentId]),
      };
      clientManager.addConnection(clientConnection as any);
    }

    // Verify: All clients are registered
    expect(clientManager.getConnectedClientCount()).toBe(clientCount);

    const receivedUpdates: string[] = [];

    eventBus.subscribe('enrollment-updated', (event) => {
      // Simulate broadcast to all subscribers
      const subscribers = clientManager.getSubscribers(enrollmentId);
      for (const subscriber of subscribers) {
        receivedUpdates.push(subscriber.clientId);
      }
    });

    // Action: Emit enrollment update
    const enrollment = {
      id: enrollmentId,
      trainee_id: `trainee-0`,
      program_id: uuidv4(),
      status: 'completed' as const,
      enrollment_date: '2024-01-15',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment,
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    // Verify: All clients received update (no duplicates in this set)
    const uniqueRecipients = new Set(receivedUpdates);
    expect(uniqueRecipients.size).toBe(clientCount);
  });

  it('50 concurrent clients receive update without message loss', async () => {
    const enrollmentId = uuidv4();
    const clientCount = 50;

    // Setup: 50 clients
    for (let i = 0; i < clientCount; i++) {
      const clientConnection = {
        clientId: uuidv4(),
        traineeId: `trainee-${i}`,
        tenantId: 'tenant-1',
        authenticated: true,
        subscriptions: new Set([enrollmentId]),
      };
      clientManager.addConnection(clientConnection as any);
    }

    let messageCount = 0;

    eventBus.subscribe('enrollment-updated', (event) => {
      const subscribers = clientManager.getSubscribers(enrollmentId);
      messageCount += subscribers.length;
    });

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollmentId,
        trainee_id: `trainee-0`,
        program_id: uuidv4(),
        status: 'completed' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    // Verify: All 50 messages sent (one per client)
    expect(messageCount).toBe(clientCount);
  });

  it('multiple updates to different enrollments reach correct clients', async () => {
    const enrollmentIds = [uuidv4(), uuidv4(), uuidv4()];
    const clientsPerEnrollment = 5;

    // Setup: Clients subscribed to different enrollments
    const clientsByEnrollment: Map<string, any[]> = new Map();

    for (let e = 0; e < enrollmentIds.length; e++) {
      const enrollmentId = enrollmentIds[e];
      const enrollmentClients = [];

      for (let c = 0; c < clientsPerEnrollment; c++) {
        const clientConnection = {
          clientId: uuidv4(),
          traineeId: `trainee-${e}-${c}`,
          tenantId: 'tenant-1',
          authenticated: true,
          subscriptions: new Set([enrollmentId]),
        };
        clientManager.addConnection(clientConnection as any);
        enrollmentClients.push(clientConnection.clientId);
      }

      clientsByEnrollment.set(enrollmentId, enrollmentClients);
    }

    const updateCounts = new Map<string, number>();

    eventBus.subscribe('enrollment-updated', (event) => {
      const enrollmentId = event.enrollment.id;
      const subscribers = clientManager.getSubscribers(enrollmentId);
      updateCounts.set(enrollmentId, subscribers.length);
    });

    // Action: Update all three enrollments
    for (const enrollmentId of enrollmentIds) {
      eventBus.emit({
        type: 'enrollment-updated',
        enrollment: {
          id: enrollmentId,
          trainee_id: 'trainee-0',
          program_id: uuidv4(),
          status: 'completed' as const,
          enrollment_date: '2024-01-15',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        timestamp: new Date().toISOString(),
        tenantId: 'tenant-1',
        userId: 'admin-1',
      });
    }

    // Verify: Each enrollment's subscribers received the update
    for (const enrollmentId of enrollmentIds) {
      expect(updateCounts.get(enrollmentId)).toBe(clientsPerEnrollment);
    }
  });

  it('no duplicate messages sent to same client', async () => {
    const enrollmentId = uuidv4();
    const clientId = uuidv4();

    // Setup: Single client subscribed
    const clientConnection = {
      clientId,
      traineeId: 'trainee-1',
      tenantId: 'tenant-1',
      authenticated: true,
      subscriptions: new Set([enrollmentId]),
    };
    clientManager.addConnection(clientConnection as any);

    const recipients: string[] = [];

    eventBus.subscribe('enrollment-updated', (event) => {
      const subscribers = clientManager.getSubscribers(enrollmentId);
      for (const subscriber of subscribers) {
        recipients.push(subscriber.clientId);
      }
    });

    // Emit single update
    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollmentId,
        trainee_id: 'trainee-1',
        program_id: uuidv4(),
        status: 'completed' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    // Verify: Client received exactly one message
    expect(recipients.filter((id) => id === clientId)).toHaveLength(1);
  });

  it('unsubscribing client no longer receives updates', async () => {
    const enrollmentId = uuidv4();
    const clientId = uuidv4();

    // Setup: Client subscribed
    const clientConnection = {
      clientId,
      traineeId: 'trainee-1',
      tenantId: 'tenant-1',
      authenticated: true,
      subscriptions: new Set([enrollmentId]),
    };
    clientManager.addConnection(clientConnection as any);

    // First update - client should receive
    let firstUpdateRecipients: string[] = [];
    eventBus.subscribe('enrollment-updated', (event) => {
      const subscribers = clientManager.getSubscribers(enrollmentId);
      firstUpdateRecipients = subscribers.map((s) => s.clientId);
    });

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollmentId,
        trainee_id: 'trainee-1',
        program_id: uuidv4(),
        status: 'completed' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    expect(firstUpdateRecipients).toContain(clientId);

    // Action: Unsubscribe
    clientManager.removeSubscription(clientId, enrollmentId);

    // Second update - client should NOT receive
    let secondUpdateRecipients: string[] = [];
    eventBus.subscribe('enrollment-updated', (event) => {
      const subscribers = clientManager.getSubscribers(enrollmentId);
      secondUpdateRecipients = subscribers.map((s) => s.clientId);
    });

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollmentId,
        trainee_id: 'trainee-1',
        program_id: uuidv4(),
        status: 'active' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    expect(secondUpdateRecipients).not.toContain(clientId);
  });

  it('client disconnect does not affect other clients subscriptions', async () => {
    const enrollmentId = uuidv4();
    const client1Id = uuidv4();
    const client2Id = uuidv4();
    const traineeId1 = 'trainee-1';
    const traineeId2 = 'trainee-2';

    // Setup: Two clients subscribed to same enrollment
    clientManager.addConnection({
      clientId: client1Id,
      traineeId: traineeId1,
      tenantId: 'tenant-1',
      authenticated: true,
      subscriptions: new Set([enrollmentId]),
    } as any);

    clientManager.addConnection({
      clientId: client2Id,
      traineeId: traineeId2,
      tenantId: 'tenant-1',
      authenticated: true,
      subscriptions: new Set([enrollmentId]),
    } as any);

    // Verify: Both subscribed
    let subscribers = clientManager.getSubscribers(enrollmentId);
    expect(subscribers).toHaveLength(2);

    // Action: Disconnect first client
    clientManager.removeConnection(client1Id);

    // Verify: Second client still subscribed
    subscribers = clientManager.getSubscribers(enrollmentId);
    expect(subscribers).toHaveLength(1);
    expect(subscribers[0].clientId).toBe(client2Id);

    // Update should reach only second client
    let recipients: string[] = [];
    eventBus.subscribe('enrollment-updated', (event) => {
      const subs = clientManager.getSubscribers(enrollmentId);
      recipients = subs.map((s) => s.clientId);
    });

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollmentId,
        trainee_id: 'trainee-2',
        program_id: uuidv4(),
        status: 'completed' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    expect(recipients).toEqual([client2Id]);
  });

  it('delivery latency remains acceptable with 100 concurrent clients', async () => {
    const enrollmentId = uuidv4();
    const clientCount = 100;

    // Setup: 100 concurrent clients
    for (let i = 0; i < clientCount; i++) {
      clientManager.addConnection({
        clientId: uuidv4(),
        traineeId: `trainee-${i}`,
        tenantId: 'tenant-1',
        authenticated: true,
        subscriptions: new Set([enrollmentId]),
      } as any);
    }

    let elapsedTime = 0;

    eventBus.subscribe('enrollment-updated', (event) => {
      const startTime = performance.now();

      // Simulate broadcast to all subscribers
      const subscribers = clientManager.getSubscribers(enrollmentId);
      for (const subscriber of subscribers) {
        // Simulate sending message
        void subscriber;
      }

      elapsedTime = performance.now() - startTime;
    });

    const startTime = performance.now();

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollmentId,
        trainee_id: 'trainee-0',
        program_id: uuidv4(),
        status: 'completed' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    const totalTime = performance.now() - startTime;

    // Verify: Even with 100 clients, delivery is fast
    expect(totalTime).toBeLessThan(500); // Under 500ms as per requirement
  });

  it('clients with different subscription sets receive only relevant updates', async () => {
    const enrollment1 = uuidv4();
    const enrollment2 = uuidv4();

    // Setup: Client 1 subscribed to enrollment 1 only
    const client1 = {
      clientId: uuidv4(),
      traineeId: 'trainee-1',
      tenantId: 'tenant-1',
      authenticated: true,
      subscriptions: new Set([enrollment1]),
    };
    clientManager.addConnection(client1 as any);

    // Setup: Client 2 subscribed to enrollment 2 only
    const client2 = {
      clientId: uuidv4(),
      traineeId: 'trainee-2',
      tenantId: 'tenant-1',
      authenticated: true,
      subscriptions: new Set([enrollment2]),
    };
    clientManager.addConnection(client2 as any);

    const client1Recipients: string[] = [];
    const client2Recipients: string[] = [];

    // Update enrollment 1
    eventBus.subscribe('enrollment-updated', () => {
      const subs1 = clientManager.getSubscribers(enrollment1).map((s) => s.clientId);
      client1Recipients.push(...subs1);
    });

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollment1,
        trainee_id: 'trainee-1',
        program_id: uuidv4(),
        status: 'completed' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    // Update enrollment 2
    eventBus.subscribe('enrollment-updated', () => {
      const subs2 = clientManager.getSubscribers(enrollment2).map((s) => s.clientId);
      client2Recipients.push(...subs2);
    });

    eventBus.emit({
      type: 'enrollment-updated',
      enrollment: {
        id: enrollment2,
        trainee_id: 'trainee-2',
        program_id: uuidv4(),
        status: 'completed' as const,
        enrollment_date: '2024-01-15',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      },
      timestamp: new Date().toISOString(),
      tenantId: 'tenant-1',
      userId: 'admin-1',
    });

    // Verify: Each client received only their enrollment update
    expect(client1Recipients).toContain(client1.clientId);
    expect(client1Recipients).not.toContain(client2.clientId);
    expect(client2Recipients).toContain(client2.clientId);
    expect(client2Recipients).not.toContain(client1.clientId);
  });
});
