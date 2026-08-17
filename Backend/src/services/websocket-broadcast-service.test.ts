/**
 * Unit Tests for WebSocket Broadcast Service
 *
 * Validates Requirements: 3.3, 3.4, 7.3, 10.6
 *
 * Test Coverage:
 * - Correct clients receive enrollment updates (Req 3.3, 3.4)
 * - Only relevant tenants receive events (Req 7.3)
 * - Unsubscribed clients don't receive events
 * - Failed client sends are handled gracefully (Req 10.6)
 * - Message formatting is correct
 * - Error messages are created properly
 */

jest.mock('@/utils/logger');
jest.mock('@/lib/websocket-client-manager');
jest.mock('@/lib/enrollment-event-bus');

import WebSocket from 'ws';
import { randomUUID } from 'crypto';
import {
  WebSocketBroadcastService,
  WebSocketMessage,
  BroadcastResult,
} from './websocket-broadcast-service';
import { webSocketClientManager, ClientConnection } from '@/lib/websocket-client-manager';
import {
  enrollmentEventBus,
  EnrollmentEvent,
  Enrollment,
} from '@/lib/enrollment-event-bus';
import { logger } from '@/utils/logger';

describe('WebSocketBroadcastService', () => {
  let service: WebSocketBroadcastService;
  let mockClientManager: any;
  let mockEventBus: any;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock client manager
    mockClientManager = {
      getSubscribersByTenant: jest.fn(),
      getConnection: jest.fn(),
      getAllConnections: jest.fn(),
      getStats: jest.fn(),
    };
    (webSocketClientManager as any).getSubscribersByTenant = mockClientManager.getSubscribersByTenant;
    (webSocketClientManager as any).getConnection = mockClientManager.getConnection;
    (webSocketClientManager as any).getAllConnections = mockClientManager.getAllConnections;
    (webSocketClientManager as any).getStats = mockClientManager.getStats;

    // Setup mock event bus
    mockEventBus = {
      subscribe: jest.fn(),
    };
    (enrollmentEventBus as any).subscribe = mockEventBus.subscribe;

    // Create service (will subscribe to events in constructor)
    service = new WebSocketBroadcastService();
  });

  afterEach(() => {
    service.shutdown();
  });

  describe('Message Formatting', () => {
    it('should format enrollment-updated event correctly', () => {
      const enrollment: Enrollment = {
        id: randomUUID(),
        trainee_id: randomUUID(),
        program_id: randomUUID(),
        status: 'active',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
        userId: 'user-456',
      };

      const message = (service as any).formatMessage(event);

      expect(message).toBeDefined();
      expect(message.type).toBe('enrollment-updated');
      expect(message.id).toBeTruthy();
      expect(message.timestamp).toBeTruthy();
      expect(message.data?.enrollment).toEqual(enrollment);
    });

    it('should format enrollment-added event correctly', () => {
      const enrollment: Enrollment = {
        id: randomUUID(),
        trainee_id: randomUUID(),
        program_id: randomUUID(),
        status: 'enrolled',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-added',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      };

      const message = (service as any).formatMessage(event);

      expect(message.type).toBe('enrollment-added');
      expect(message.data?.enrollment).toEqual(enrollment);
    });

    it('should format enrollment-removed event with enrollment data for audit', () => {
      const enrollment: Enrollment = {
        id: randomUUID(),
        trainee_id: randomUUID(),
        program_id: randomUUID(),
        status: 'dropped',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-removed',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      };

      const message = (service as any).formatMessage(event);

      expect(message.type).toBe('enrollment-removed');
      expect(message.data?.enrollmentId).toBe(enrollment.id);
      expect(message.data?.enrollment).toEqual(enrollment);
    });

    it('should generate unique message IDs', () => {
      const enrollment: Enrollment = {
        id: randomUUID(),
        trainee_id: randomUUID(),
        program_id: randomUUID(),
        status: 'active',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      };

      const message1 = (service as any).formatMessage(event);
      const message2 = (service as any).formatMessage(event);

      expect(message1.id).not.toBe(message2.id);
    });

    it('should use ISO8601 timestamp format', () => {
      const enrollment: Enrollment = {
        id: randomUUID(),
        trainee_id: randomUUID(),
        program_id: randomUUID(),
        status: 'active',
        enrollment_date: '2024-01-15',
        completion_date: null,
        created_at: '2024-01-15T10:00:00Z',
        updated_at: '2024-01-15T10:00:00Z',
      };

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment,
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      };

      const message = (service as any).formatMessage(event);

      // Check ISO8601 format
      expect(message.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
    });
  });

  describe('Error Message Creation', () => {
    it('should create error message with correct format', () => {
      const errorMsg = 'Invalid enrollment data';
      const message = service.createErrorMessage(errorMsg);

      expect(message.type).toBe('error');
      expect(message.error).toBe(errorMsg);
      expect(message.data?.message).toBe(errorMsg);
      expect(message.id).toBeTruthy();
      expect(message.timestamp).toBeTruthy();
    });
  });

  describe('Subscription Acknowledgment', () => {
    it('should create subscription-ack message', () => {
      const enrollmentIds = ['enrollment-1', 'enrollment-2', 'enrollment-3'];
      const message = service.createSubscriptionAckMessage(enrollmentIds);

      expect(message.type).toBe('subscription-ack');
      expect(message.data?.subscribedTo).toEqual(enrollmentIds);
      expect(message.id).toBeTruthy();
    });
  });

  describe('Heartbeat Message', () => {
    it('should create heartbeat message', () => {
      const message = service.createHeartbeatMessage();

      expect(message.type).toBe('heartbeat');
      expect(message.id).toBeTruthy();
      expect(message.timestamp).toBeTruthy();
    });
  });

  describe('Broadcasting to Specific Clients', () => {
    it('should broadcast message to specified clients', async () => {
      // Setup mock clients
      const client1Id = randomUUID();
      const client2Id = randomUUID();
      const clientIds = [client1Id, client2Id];

      const mockWs1 = {
        readyState: WebSocket.OPEN,
        send: jest.fn(),
      } as any;

      const mockWs2 = {
        readyState: WebSocket.OPEN,
        send: jest.fn(),
      } as any;

      mockClientManager.getConnection.mockImplementation((id: string) => {
        if (id === client1Id) return { clientId: client1Id, ws: mockWs1 };
        if (id === client2Id) return { clientId: client2Id, ws: mockWs2 };
        return undefined;
      });

      const message: WebSocketMessage = {
        id: randomUUID(),
        type: 'enrollment-updated',
        timestamp: new Date().toISOString(),
        data: {
          enrollment: {
            id: randomUUID(),
            trainee_id: randomUUID(),
            program_id: randomUUID(),
            status: 'active',
            enrollment_date: '2024-01-15',
            completion_date: null,
            created_at: '2024-01-15T10:00:00Z',
            updated_at: '2024-01-15T10:00:00Z',
          },
        },
      };

      const result = await service.broadcastToClients(clientIds, message);

      expect(result.totalClients).toBe(2);
      expect(result.successfulSends).toBe(2);
      expect(result.failedSends).toBe(0);
      expect(mockWs1.send).toHaveBeenCalledWith(JSON.stringify(message));
      expect(mockWs2.send).toHaveBeenCalledWith(JSON.stringify(message));
    });

    it('should handle missing client gracefully', async () => {
      const clientIds = [randomUUID(), randomUUID()];

      mockClientManager.getConnection.mockReturnValue(undefined);

      const message: WebSocketMessage = {
        id: randomUUID(),
        type: 'enrollment-updated',
        timestamp: new Date().toISOString(),
      };

      const result = await service.broadcastToClients(clientIds, message);

      expect(result.totalClients).toBe(2);
      expect(result.successfulSends).toBe(0);
      expect(result.failedSends).toBe(2);
      expect(result.failedClientIds).toEqual(clientIds);
    });

    it('should handle closed connection gracefully', async () => {
      const clientId = randomUUID();
      const mockWs = {
        readyState: WebSocket.CLOSED,
        send: jest.fn(),
      } as any;

      mockClientManager.getConnection.mockReturnValue({
        clientId,
        ws: mockWs,
      });

      const message: WebSocketMessage = {
        id: randomUUID(),
        type: 'enrollment-updated',
        timestamp: new Date().toISOString(),
      };

      const result = await service.broadcastToClients([clientId], message);

      expect(result.totalClients).toBe(1);
      expect(result.successfulSends).toBe(0);
      expect(result.failedSends).toBe(1);
      expect(result.failedClientIds).toContain(clientId);
      expect(mockWs.send).not.toHaveBeenCalled();
    });

    it('should continue broadcasting on individual send failure', async () => {
      const client1Id = randomUUID();
      const client2Id = randomUUID();
      const client3Id = randomUUID();

      const mockWs1 = {
        readyState: WebSocket.OPEN,
        send: jest.fn(() => {
          throw new Error('Send failed');
        }),
      } as any;

      const mockWs2 = {
        readyState: WebSocket.OPEN,
        send: jest.fn(),
      } as any;

      const mockWs3 = {
        readyState: WebSocket.OPEN,
        send: jest.fn(),
      } as any;

      mockClientManager.getConnection.mockImplementation((id: string) => {
        if (id === client1Id) return { clientId: client1Id, ws: mockWs1 };
        if (id === client2Id) return { clientId: client2Id, ws: mockWs2 };
        if (id === client3Id) return { clientId: client3Id, ws: mockWs3 };
      });

      const message: WebSocketMessage = {
        id: randomUUID(),
        type: 'enrollment-updated',
        timestamp: new Date().toISOString(),
      };

      const result = await service.broadcastToClients(
        [client1Id, client2Id, client3Id],
        message
      );

      expect(result.totalClients).toBe(3);
      expect(result.successfulSends).toBe(2);
      expect(result.failedSends).toBe(1);
      expect(result.failedClientIds).toContain(client1Id);
      expect(mockWs2.send).toHaveBeenCalled();
      expect(mockWs3.send).toHaveBeenCalled();
    });
  });

  describe('Broadcasting Enrollment Update Events', () => {
    it('should broadcast to all subscribed clients for enrollment', async () => {
      const enrollmentId = randomUUID();
      const tenantId = 'tenant-123';
      const client1Id = randomUUID();
      const client2Id = randomUUID();

      const mockSubscribers: Partial<ClientConnection>[] = [
        { clientId: client1Id },
        { clientId: client2Id },
      ];

      mockClientManager.getSubscribersByTenant.mockReturnValue(mockSubscribers);

      // Mock broadcast to clients
      jest.spyOn(service, 'broadcastToClients').mockResolvedValue({
        totalClients: 2,
        successfulSends: 2,
        failedSends: 0,
        failedClientIds: [],
      });

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: {
          id: enrollmentId,
          trainee_id: randomUUID(),
          program_id: randomUUID(),
          status: 'active',
          enrollment_date: '2024-01-15',
          completion_date: null,
          created_at: '2024-01-15T10:00:00Z',
          updated_at: '2024-01-15T10:00:00Z',
        },
        tenantId,
        timestamp: new Date().toISOString(),
      };

      const result = await service.broadcastEnrollmentUpdate(event);

      expect(mockClientManager.getSubscribersByTenant).toHaveBeenCalledWith(
        enrollmentId,
        tenantId
      );
      expect(result.totalClients).toBe(2);
      expect(result.successfulSends).toBe(2);
    });

    it('should only send to clients in the same tenant (Req 7.3)', async () => {
      const enrollmentId = randomUUID();
      const tenantId = 'tenant-123';

      mockClientManager.getSubscribersByTenant.mockReturnValue([]);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: {
          id: enrollmentId,
          trainee_id: randomUUID(),
          program_id: randomUUID(),
          status: 'active',
          enrollment_date: '2024-01-15',
          completion_date: null,
          created_at: '2024-01-15T10:00:00Z',
          updated_at: '2024-01-15T10:00:00Z',
        },
        tenantId,
        timestamp: new Date().toISOString(),
      };

      const result = await service.broadcastEnrollmentUpdate(event);

      // Verify tenant ID was passed to getSubscribersByTenant
      expect(mockClientManager.getSubscribersByTenant).toHaveBeenCalledWith(
        enrollmentId,
        tenantId
      );

      // Result should show 0 clients
      expect(result.totalClients).toBe(0);
      expect(result.successfulSends).toBe(0);
    });

    it('should throw error if event missing tenantId', async () => {
      const event: any = {
        type: 'enrollment-updated',
        enrollment: {
          id: randomUUID(),
          trainee_id: randomUUID(),
          program_id: randomUUID(),
          status: 'active',
          enrollment_date: '2024-01-15',
          completion_date: null,
          created_at: '2024-01-15T10:00:00Z',
          updated_at: '2024-01-15T10:00:00Z',
        },
        // Missing tenantId
        timestamp: new Date().toISOString(),
      };

      await expect(service.broadcastEnrollmentUpdate(event)).rejects.toThrow(
        'Enrollment event missing required tenantId'
      );
    });

    it('should throw error if event missing enrollmentId', async () => {
      const event: any = {
        type: 'enrollment-updated',
        // Missing enrollment and enrollmentId
        tenantId: 'tenant-123',
        timestamp: new Date().toISOString(),
      };

      await expect(service.broadcastEnrollmentUpdate(event)).rejects.toThrow(
        'Enrollment event missing enrollmentId and enrollment.id'
      );
    });

    it('should return 0 clients if no subscribers for enrollment', async () => {
      const enrollmentId = randomUUID();
      const tenantId = 'tenant-123';

      mockClientManager.getSubscribersByTenant.mockReturnValue([]);

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollment: {
          id: enrollmentId,
          trainee_id: randomUUID(),
          program_id: randomUUID(),
          status: 'active',
          enrollment_date: '2024-01-15',
          completion_date: null,
          created_at: '2024-01-15T10:00:00Z',
          updated_at: '2024-01-15T10:00:00Z',
        },
        tenantId,
        timestamp: new Date().toISOString(),
      };

      const result = await service.broadcastEnrollmentUpdate(event);

      expect(result.totalClients).toBe(0);
      expect(result.successfulSends).toBe(0);
      expect(result.failedSends).toBe(0);
    });
  });

  describe('Broadcasting to All Clients', () => {
    it('should broadcast to all connected clients', async () => {
      const client1Id = randomUUID();
      const client2Id = randomUUID();

      const mockClients = [
        { clientId: client1Id },
        { clientId: client2Id },
      ];

      mockClientManager.getAllConnections.mockReturnValue(mockClients);

      jest.spyOn(service, 'broadcastToClients').mockResolvedValue({
        totalClients: 2,
        successfulSends: 2,
        failedSends: 0,
        failedClientIds: [],
      });

      const message: WebSocketMessage = {
        id: randomUUID(),
        type: 'error',
        timestamp: new Date().toISOString(),
        error: 'System maintenance',
      };

      const result = await service.broadcastToAll(message);

      expect(result.totalClients).toBe(2);
      expect(result.successfulSends).toBe(2);
    });
  });

  describe('Broadcasting to Tenant', () => {
    it('should broadcast only to clients in specified tenant (Req 7.3)', async () => {
      const tenantId = 'tenant-123';
      const client1Id = randomUUID();
      const client2Id = randomUUID();

      const mockClients = [
        { clientId: client1Id, tenantId },
        { clientId: client2Id, tenantId: 'tenant-456' }, // Different tenant
      ];

      mockClientManager.getAllConnections.mockReturnValue(mockClients);

      jest.spyOn(service, 'broadcastToClients').mockResolvedValue({
        totalClients: 1,
        successfulSends: 1,
        failedSends: 0,
        failedClientIds: [],
      });

      const message: WebSocketMessage = {
        id: randomUUID(),
        type: 'error',
        timestamp: new Date().toISOString(),
        error: 'Tenant maintenance',
      };

      const result = await service.broadcastToTenant(tenantId, message);

      // Should only call broadcastToClients with client1
      const callArgs = (service.broadcastToClients as any).mock.calls[0];
      expect(callArgs[0]).toEqual([client1Id]);
      expect(result.totalClients).toBe(1);
    });
  });

  describe('Statistics', () => {
    it('should expose statistics from client manager', () => {
      const mockStats = {
        connectedClients: 42,
        totalSubscriptions: 128,
        byTenant: {},
      };

      mockClientManager.getStats.mockReturnValue(mockStats);

      const stats = service.getStats();

      expect(stats).toEqual(mockStats);
      expect(mockClientManager.getStats).toHaveBeenCalled();
    });
  });

  describe('Integration - Event Bus Subscription', () => {
    it('should subscribe to enrollment-updated events in constructor', () => {
      // Verify that subscribe was called for enrollment-updated
      const calls = mockEventBus.subscribe.mock.calls;
      const updateCall = calls.find((call: any[]) => call[0] === 'enrollment-updated');

      expect(updateCall).toBeDefined();
      expect(typeof updateCall[1]).toBe('function');
    });

    it('should subscribe to enrollment-added events in constructor', () => {
      const calls = mockEventBus.subscribe.mock.calls;
      const addCall = calls.find((call: any[]) => call[0] === 'enrollment-added');

      expect(addCall).toBeDefined();
      expect(typeof addCall[1]).toBe('function');
    });

    it('should subscribe to enrollment-removed events in constructor', () => {
      const calls = mockEventBus.subscribe.mock.calls;
      const removeCall = calls.find((call: any[]) => call[0] === 'enrollment-removed');

      expect(removeCall).toBeDefined();
      expect(typeof removeCall[1]).toBe('function');
    });
  });
});
