/**
 * Unit Tests for WebSocket Client Manager
 * 
 * Tests the lifecycle and management of WebSocket client connections including:
 * - Connection addition and removal
 * - Subscription management and deduplication
 * - Tenant isolation
 * - Monitoring and stats
 * - Edge cases and error conditions
 * 
 * Validates: Requirements 1.3, 1.4, 1.6, 2.2, 2.3, 2.4, 2.6, 3.3, 7.1, 7.3, 7.5, 11.4
 */

import { WebSocketClientManager, ClientConnection } from '@/lib/websocket-client-manager';
import WebSocket from 'ws';
import { logger } from '@/utils/logger';
import { writeAuditLog } from '@/lib/auditLog';

// Mock WebSocket
jest.mock('ws');

// Mock logger
jest.mock('@/utils/logger');

// Mock audit log
jest.mock('@/lib/auditLog');

describe('WebSocketClientManager', () => {
  let manager: WebSocketClientManager;
  let mockWs: jest.Mocked<WebSocket>;

  beforeEach(() => {
    manager = new WebSocketClientManager();
    mockWs = {
      send: jest.fn(),
      close: jest.fn(),
      on: jest.fn(),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    } as unknown as jest.Mocked<WebSocket>;

    // Mock writeAuditLog to return a resolved promise
    (writeAuditLog as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => {
    manager.clear();
    jest.clearAllMocks();
  });

  // ========== Connection Lifecycle Tests ==========

  describe('Connection Lifecycle', () => {
    it('should add a connection with valid metadata', () => {
      const clientId = 'client-1';
      const tenantId = 'tenant-1';
      const userId = 'user-1';
      const role = 'trainee';
      const traineeId = 'trainee-1';

      const connection = manager.addConnection(
        clientId,
        tenantId,
        userId,
        role,
        mockWs,
        traineeId
      );

      expect(connection).toBeDefined();
      expect(connection.clientId).toBe(clientId);
      expect(connection.tenantId).toBe(tenantId);
      expect(connection.userId).toBe(userId);
      expect(connection.role).toBe(role);
      expect(connection.traineeId).toBe(traineeId);
      expect(connection.authenticated).toBe(true);
      expect(connection.subscriptions.size).toBe(0);
      expect(connection.connectedAt).toBeInstanceOf(Date);
      expect(connection.lastHeartbeat).toBeInstanceOf(Date);
    });

    it('should add connection without optional traineeId for staff/admin', () => {
      const connection = manager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'admin',
        mockWs
      );

      expect(connection.traineeId).toBeUndefined();
      expect(connection.role).toBe('admin');
    });

    it('should remove a connection and clean up subscriptions', () => {
      // Add a connection with subscriptions
      const clientId = 'client-1';
      manager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs, 'trainee-1');
      manager.addSubscription(clientId, 'enrollment-1');
      manager.addSubscription(clientId, 'enrollment-2');

      // Remove the connection
      const removed = manager.removeConnection(clientId);

      expect(removed).toBeDefined();
      expect(removed?.clientId).toBe(clientId);
      expect(manager.getConnection(clientId)).toBeUndefined();
      expect(manager.getClientCount()).toBe(0);
    });

    it('should return undefined when removing non-existent connection', () => {
      const removed = manager.removeConnection('non-existent');
      expect(removed).toBeUndefined();
    });

    it('should get a connection by ID', () => {
      const clientId = 'client-1';
      manager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs);

      const retrieved = manager.getConnection(clientId);
      expect(retrieved).toBeDefined();
      expect(retrieved?.clientId).toBe(clientId);
    });

    it('should return undefined when getting non-existent connection', () => {
      const retrieved = manager.getConnection('non-existent');
      expect(retrieved).toBeUndefined();
    });

    it('should get all connections', () => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      manager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs);
      manager.addConnection('client-3', 'tenant-2', 'user-3', 'admin', mockWs);

      const allConnections = manager.getAllConnections();
      expect(allConnections).toHaveLength(3);
      expect(allConnections.map(c => c.clientId)).toContain('client-1');
      expect(allConnections.map(c => c.clientId)).toContain('client-2');
      expect(allConnections.map(c => c.clientId)).toContain('client-3');
    });

    it('should track connected client count', () => {
      expect(manager.getClientCount()).toBe(0);

      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      expect(manager.getClientCount()).toBe(1);

      manager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs);
      expect(manager.getClientCount()).toBe(2);

      manager.removeConnection('client-1');
      expect(manager.getClientCount()).toBe(1);
    });

    it('should check if a specific client is connected', () => {
      const clientId = 'client-1';
      expect(manager.isClientConnected(clientId)).toBe(false);

      manager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs);
      expect(manager.isClientConnected(clientId)).toBe(true);

      manager.removeConnection(clientId);
      expect(manager.isClientConnected(clientId)).toBe(false);
    });

    it('should enforce maximum client limit', () => {
      // Try to add more clients than the limit
      // Note: MAX_CLIENTS is 5000, so we test by checking the error
      // For testing purposes, we verify the error is thrown appropriately
      
      for (let i = 0; i < 5000; i++) {
        manager.addConnection(`client-${i}`, 'tenant-1', `user-${i}`, 'trainee', mockWs);
      }

      expect(() => {
        manager.addConnection('client-5001', 'tenant-1', 'user-5001', 'trainee', mockWs);
      }).toThrow('Maximum concurrent connections');
    });
  });

  // ========== Subscription Management Tests ==========

  describe('Subscription Management', () => {
    beforeEach(() => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs, 'trainee-1');
      manager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs, 'trainee-2');
    });

    it('should add a subscription', () => {
      const result = manager.addSubscription('client-1', 'enrollment-1');
      expect(result).toBe(true);

      const subscriptions = manager.getClientSubscriptions('client-1');
      expect(subscriptions.has('enrollment-1')).toBe(true);
    });

    it('should prevent duplicate subscriptions (deduplication)', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      const result = manager.addSubscription('client-1', 'enrollment-1');
      expect(result).toBe(false); // Already subscribed

      const subscriptions = manager.getClientSubscriptions('client-1');
      expect(subscriptions.size).toBe(1); // Only one subscription
    });

    it('should add multiple subscriptions per client', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-1', 'enrollment-2');
      manager.addSubscription('client-1', 'enrollment-3');

      const subscriptions = manager.getClientSubscriptions('client-1');
      expect(subscriptions.size).toBe(3);
      expect(subscriptions.has('enrollment-1')).toBe(true);
      expect(subscriptions.has('enrollment-2')).toBe(true);
      expect(subscriptions.has('enrollment-3')).toBe(true);
    });

    it('should return false when subscribing non-existent client', () => {
      const result = manager.addSubscription('non-existent', 'enrollment-1');
      expect(result).toBe(false);
    });

    it('should remove a subscription', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      const result = manager.removeSubscription('client-1', 'enrollment-1');
      expect(result).toBe(true);

      const subscriptions = manager.getClientSubscriptions('client-1');
      expect(subscriptions.has('enrollment-1')).toBe(false);
    });

    it('should return false when removing non-existent subscription', () => {
      const result = manager.removeSubscription('client-1', 'enrollment-999');
      expect(result).toBe(false);
    });

    it('should return false when unsubscribing from non-existent client', () => {
      const result = manager.removeSubscription('non-existent', 'enrollment-1');
      expect(result).toBe(false);
    });

    it('should get all subscriptions for a client', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-1', 'enrollment-2');

      const subscriptions = manager.getClientSubscriptions('client-1');
      expect(subscriptions.size).toBe(2);
      expect(subscriptions).toEqual(expect.objectContaining({
        has: expect.any(Function),
      }));
    });

    it('should return empty Set for non-existent client', () => {
      const subscriptions = manager.getClientSubscriptions('non-existent');
      expect(subscriptions.size).toBe(0);
      expect(subscriptions instanceof Set).toBe(true);
    });

    it('should track clients per enrollment', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-2', 'enrollment-1');

      const subscribers = manager.getSubscribers('enrollment-1');
      expect(subscribers.size).toBe(2);
      expect(subscribers.has('client-1')).toBe(true);
      expect(subscribers.has('client-2')).toBe(true);
    });

    it('should return empty Set for enrollment with no subscribers', () => {
      const subscribers = manager.getSubscribers('enrollment-999');
      expect(subscribers.size).toBe(0);
      expect(subscribers instanceof Set).toBe(true);
    });

    it('should clean up empty subscription sets on last unsubscribe', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.removeSubscription('client-1', 'enrollment-1');

      const subscribers = manager.getSubscribers('enrollment-1');
      expect(subscribers.size).toBe(0);
    });

    it('should handle subscription removal for multiple clients', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-2', 'enrollment-1');

      manager.removeSubscription('client-1', 'enrollment-1');

      const subscribers = manager.getSubscribers('enrollment-1');
      expect(subscribers.size).toBe(1);
      expect(subscribers.has('client-2')).toBe(true);
    });
  });

  // ========== Tenant Isolation Tests ==========

  describe('Tenant Isolation', () => {
    beforeEach(() => {
      // Tenant 1 clients
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs, 'trainee-1');
      manager.addConnection('client-2', 'tenant-1', 'user-2', 'admin', mockWs);

      // Tenant 2 clients
      manager.addConnection('client-3', 'tenant-2', 'user-3', 'trainee', mockWs, 'trainee-3');
      manager.addConnection('client-4', 'tenant-2', 'user-4', 'admin', mockWs);
    });

    it('should get subscribers filtered by tenant', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-2', 'enrollment-1');
      manager.addSubscription('client-3', 'enrollment-1');

      const subscribers = manager.getSubscribersByTenant('enrollment-1', 'tenant-1');
      expect(subscribers).toHaveLength(2);
      expect(subscribers.map(c => c.clientId)).toContain('client-1');
      expect(subscribers.map(c => c.clientId)).toContain('client-2');
      expect(subscribers.map(c => c.tenantId).every(t => t === 'tenant-1')).toBe(true);
    });

    it('should not return clients from different tenant', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-3', 'enrollment-1');

      const tenant1Subscribers = manager.getSubscribersByTenant('enrollment-1', 'tenant-1');
      const tenant2Subscribers = manager.getSubscribersByTenant('enrollment-1', 'tenant-2');

      expect(tenant1Subscribers).toHaveLength(1);
      expect(tenant1Subscribers[0].clientId).toBe('client-1');

      expect(tenant2Subscribers).toHaveLength(1);
      expect(tenant2Subscribers[0].clientId).toBe('client-3');
    });

    it('should return empty array for non-existent enrollment', () => {
      const subscribers = manager.getSubscribersByTenant('non-existent', 'tenant-1');
      expect(subscribers).toEqual([]);
    });

    it('should return empty array when no subscribers match tenant', () => {
      manager.addSubscription('client-3', 'enrollment-1'); // Only tenant-2

      const subscribers = manager.getSubscribersByTenant('enrollment-1', 'tenant-1');
      expect(subscribers).toEqual([]);
    });

    it('should isolate connections by tenant on removal', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-3', 'enrollment-1');

      manager.removeConnection('client-1');

      const subscribers = manager.getSubscribersByTenant('enrollment-1', 'tenant-1');
      expect(subscribers).toEqual([]);

      const tenant2Subscribers = manager.getSubscribersByTenant('enrollment-1', 'tenant-2');
      expect(tenant2Subscribers).toHaveLength(1);
    });
  });

  // ========== Monitoring Tests ==========

  describe('Monitoring and Heartbeat', () => {
    beforeEach(() => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      manager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs);
      manager.addConnection('client-3', 'tenant-2', 'user-3', 'admin', mockWs);
    });

    it('should update heartbeat timestamp', () => {
      const connection = manager.getConnection('client-1');
      const originalHeartbeat = connection!.lastHeartbeat;

      // Wait a bit to ensure time difference
      const delay = () => new Promise(resolve => setTimeout(resolve, 10));
      return delay().then(() => {
        manager.updateHeartbeat('client-1');
        const updated = manager.getConnection('client-1');
        expect(updated!.lastHeartbeat.getTime()).toBeGreaterThan(originalHeartbeat.getTime());
      });
    });

    it('should not update heartbeat for non-existent client', () => {
      expect(() => {
        manager.updateHeartbeat('non-existent');
      }).not.toThrow();
    });

    it('should get idle connections', () => {
      const now = new Date();
      
      // Mock time for idle detection
      const client1 = manager.getConnection('client-1')!;
      const client2 = manager.getConnection('client-2')!;
      
      // Set client-1 to be idle (60 seconds ago)
      client1.lastHeartbeat = new Date(now.getTime() - 60000);
      
      // Set client-2 to be recently active (10 seconds ago)
      client2.lastHeartbeat = new Date(now.getTime() - 10000);

      const idleConnections = manager.getIdleConnections(30000); // 30 second threshold
      expect(idleConnections).toHaveLength(1);
      expect(idleConnections[0].clientId).toBe('client-1');
    });

    it('should not include active connections in idle list', () => {
      const now = new Date();
      const client1 = manager.getConnection('client-1')!;
      client1.lastHeartbeat = now; // Just now

      const idleConnections = manager.getIdleConnections(30000);
      expect(idleConnections.map(c => c.clientId)).not.toContain('client-1');
    });

    it('should get stats with correct counts', () => {
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-1', 'enrollment-2');
      manager.addSubscription('client-2', 'enrollment-2');
      manager.addSubscription('client-3', 'enrollment-3');

      const stats = manager.getStats();
      expect(stats.connectedClients).toBe(3);
      expect(stats.totalSubscriptions).toBe(4); // client-1: 2, client-2: 1, client-3: 1
      expect(stats.uniqueEnrollments).toBe(3); // enrollment-1, enrollment-2, enrollment-3
    });

    it('should return zero stats on empty manager', () => {
      manager.clear();

      const stats = manager.getStats();
      expect(stats.connectedClients).toBe(0);
      expect(stats.totalSubscriptions).toBe(0);
      expect(stats.uniqueEnrollments).toBe(0);
    });
  });

  // ========== Edge Cases Tests ==========

  describe('Edge Cases', () => {
    it('should handle subscription of non-existent client gracefully', () => {
      const result = manager.addSubscription('non-existent-client', 'enrollment-1');
      expect(result).toBe(false);
    });

    it('should handle removal of non-existent connection gracefully', () => {
      const result = manager.removeConnection('non-existent-client');
      expect(result).toBeUndefined();
    });

    it('should handle empty subscription retrieval', () => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);

      const subscriptions = manager.getClientSubscriptions('client-1');
      expect(subscriptions.size).toBe(0);
      expect(subscriptions instanceof Set).toBe(true);
    });

    it('should handle removal of all subscriptions for a client', () => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-1', 'enrollment-2');

      manager.removeSubscription('client-1', 'enrollment-1');
      manager.removeSubscription('client-1', 'enrollment-2');

      const subscriptions = manager.getClientSubscriptions('client-1');
      expect(subscriptions.size).toBe(0);

      // Client should still be connected
      expect(manager.isClientConnected('client-1')).toBe(true);
    });

    it('should clear all data', () => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      manager.addConnection('client-2', 'tenant-2', 'user-2', 'admin', mockWs);
      manager.addSubscription('client-1', 'enrollment-1');

      manager.clear();

      expect(manager.getClientCount()).toBe(0);
      expect(manager.getConnection('client-1')).toBeUndefined();
      expect(manager.getSubscribers('enrollment-1').size).toBe(0);
    });

    it('should handle connection removal that cleans up all subscriptions', () => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      manager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs);

      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-2', 'enrollment-1');
      manager.addSubscription('client-1', 'enrollment-2');

      // Remove client-1 - should clean up enrollment-1's last reference if client-2 unsubscribes
      manager.removeConnection('client-1');

      // enrollment-1 should still have client-2
      expect(manager.getSubscribers('enrollment-1').size).toBe(1);
      expect(manager.getSubscribers('enrollment-1').has('client-2')).toBe(true);

      // enrollment-2 should be cleaned up
      expect(manager.getSubscribers('enrollment-2').size).toBe(0);
    });

    it('should handle rapid add/remove operations', () => {
      for (let i = 0; i < 100; i++) {
        const clientId = `client-${i}`;
        manager.addConnection(clientId, 'tenant-1', `user-${i}`, 'trainee', mockWs);
        manager.addSubscription(clientId, 'enrollment-1');
      }

      expect(manager.getClientCount()).toBe(100);
      expect(manager.getSubscribers('enrollment-1').size).toBe(100);

      for (let i = 0; i < 100; i++) {
        manager.removeConnection(`client-${i}`);
      }

      expect(manager.getClientCount()).toBe(0);
      expect(manager.getSubscribers('enrollment-1').size).toBe(0);
    });

    it('should handle complex subscription patterns', () => {
      // Setup: 5 clients in 2 tenants subscribing to overlapping enrollments
      for (let i = 1; i <= 3; i++) {
        manager.addConnection(`client-${i}`, 'tenant-1', `user-${i}`, 'trainee', mockWs);
      }
      for (let i = 4; i <= 5; i++) {
        manager.addConnection(`client-${i}`, 'tenant-2', `user-${i}`, 'trainee', mockWs);
      }

      // All clients subscribe to enrollment-1
      for (let i = 1; i <= 5; i++) {
        manager.addSubscription(`client-${i}`, 'enrollment-1');
      }

      // Some clients subscribe to additional enrollments
      manager.addSubscription('client-1', 'enrollment-2');
      manager.addSubscription('client-4', 'enrollment-2');

      // Verify tenant isolation
      const tenant1Subs = manager.getSubscribersByTenant('enrollment-1', 'tenant-1');
      const tenant2Subs = manager.getSubscribersByTenant('enrollment-1', 'tenant-2');

      expect(tenant1Subs).toHaveLength(3);
      expect(tenant2Subs).toHaveLength(2);

      // Verify multiple subscriptions per client
      expect(manager.getClientSubscriptions('client-1').size).toBe(2);

      // Remove one client and verify cleanup
      manager.removeConnection('client-1');
      expect(manager.getSubscribers('enrollment-2').size).toBe(1); // Only client-4 remains
    });
  });

  // ========== Subscription State Isolation Tests ==========

  describe('Subscription State Isolation', () => {
    it('should maintain separate subscription sets per client', () => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      manager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs);

      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-1', 'enrollment-2');
      manager.addSubscription('client-2', 'enrollment-2');
      manager.addSubscription('client-2', 'enrollment-3');

      const client1Subs = manager.getClientSubscriptions('client-1');
      const client2Subs = manager.getClientSubscriptions('client-2');

      expect(client1Subs.size).toBe(2);
      expect(client2Subs.size).toBe(2);

      // Verify modification of one doesn't affect the other
      expect(client1Subs.has('enrollment-1')).toBe(true);
      expect(client2Subs.has('enrollment-1')).toBe(false);
    });

    it('should maintain correct bidirectional subscription tracking', () => {
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      manager.addConnection('client-2', 'tenant-1', 'user-2', 'trainee', mockWs);

      manager.addSubscription('client-1', 'enrollment-1');
      manager.addSubscription('client-2', 'enrollment-1');

      // From client perspective
      const client1Subs = manager.getClientSubscriptions('client-1');
      expect(client1Subs.has('enrollment-1')).toBe(true);

      // From enrollment perspective
      const enrollmentSubs = manager.getSubscribers('enrollment-1');
      expect(enrollmentSubs.has('client-1')).toBe(true);
      expect(enrollmentSubs.has('client-2')).toBe(true);
    });
  });

  // ========== Connection State Tests ==========

  describe('Connection State Properties', () => {
    it('should preserve connection metadata throughout lifecycle', () => {
      const clientId = 'test-client';
      const tenantId = 'test-tenant';
      const userId = 'test-user';
      const role = 'trainee';
      const traineeId = 'test-trainee';

      manager.addConnection(clientId, tenantId, userId, role, mockWs, traineeId);

      const retrieved = manager.getConnection(clientId)!;
      expect(retrieved.clientId).toBe(clientId);
      expect(retrieved.tenantId).toBe(tenantId);
      expect(retrieved.userId).toBe(userId);
      expect(retrieved.role).toBe(role);
      expect(retrieved.traineeId).toBe(traineeId);
      expect(retrieved.authenticated).toBe(true);
    });

    it('should set connection timestamps correctly', () => {
      const beforeAdd = new Date();
      manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
      const afterAdd = new Date();

      const connection = manager.getConnection('client-1')!;
      expect(connection.connectedAt.getTime()).toBeGreaterThanOrEqual(beforeAdd.getTime());
      expect(connection.connectedAt.getTime()).toBeLessThanOrEqual(afterAdd.getTime());
      expect(connection.lastHeartbeat.getTime()).toBeGreaterThanOrEqual(beforeAdd.getTime());
    });
  });

  // ========== Connection Lifecycle Logging Tests ==========

  describe('Connection Lifecycle Logging (Req 9.3, 9.4, 9.5)', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    describe('Connection Logging (Req 9.3)', () => {
      it('should log connection event with client_id, trainee_id, tenant_id, and timestamp', () => {
        const clientId = 'client-123';
        const tenantId = 'tenant-456';
        const userId = 'user-789';
        const traineeId = 'trainee-999';
        const role = 'trainee';

        manager.addConnection(clientId, tenantId, userId, role, mockWs, traineeId);

        // Verify logger was called
        expect(logger.info).toHaveBeenCalledWith(
          '[WebSocket] Client connected',
          expect.objectContaining({
            clientId,
            traineeId,
            tenantId,
            userId,
            role,
            timestamp: expect.any(String),
          })
        );
      });

      it('should log connection for admin without trainee_id', () => {
        const clientId = 'admin-123';
        const tenantId = 'tenant-456';
        const userId = 'admin-user';
        const role = 'admin';

        manager.addConnection(clientId, tenantId, userId, role, mockWs);

        expect(logger.info).toHaveBeenCalledWith(
          '[WebSocket] Client connected',
          expect.objectContaining({
            clientId,
            traineeId: null,
            tenantId,
            userId,
            role,
          })
        );
      });

      it('should write audit log for connection event', (done) => {
        const clientId = 'client-123';
        const tenantId = 'tenant-456';
        const userId = 'user-789';
        const traineeId = 'trainee-999';

        manager.addConnection(clientId, tenantId, userId, 'trainee', mockWs, traineeId);

        // Give async writeAuditLog time to be called
        setTimeout(() => {
          expect(writeAuditLog).toHaveBeenCalledWith(
            expect.objectContaining({
              tenantId,
              userId,
              action: 'websocket.client_connected',
              entityType: 'websocket_connection',
              entityId: clientId,
              details: expect.objectContaining({
                clientId,
                traineeId,
                role: 'trainee',
                connectedAt: expect.any(String),
              }),
            })
          );
          done();
        }, 10);
      });

      it('should include ISO8601 timestamp in connection log', () => {
        const beforeAdd = new Date().toISOString();
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
        const afterAdd = new Date().toISOString();

        expect(logger.info).toHaveBeenCalledWith(
          '[WebSocket] Client connected',
          expect.objectContaining({
            timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), // ISO8601 format
          })
        );
      });
    });

    describe('Disconnection Logging (Req 9.4)', () => {
      it('should log disconnection event with client_id and duration', () => {
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs, 'trainee-1');
        jest.clearAllMocks();

        manager.removeConnection('client-1');

        expect(logger.info).toHaveBeenCalledWith(
          '[WebSocket] Client disconnected',
          expect.objectContaining({
            clientId: 'client-1',
            duration: expect.stringMatching(/\d+s$/), // Duration in seconds
            durationMs: expect.any(Number),
            connectedAt: expect.any(String),
            disconnectedAt: expect.any(String),
          })
        );
      });

      it('should calculate correct connection duration', (done) => {
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
        
        // Wait 100ms before disconnect
        setTimeout(() => {
          jest.clearAllMocks();
          manager.removeConnection('client-1');

          expect(logger.info).toHaveBeenCalledWith(
            '[WebSocket] Client disconnected',
            expect.objectContaining({
              durationMs: expect.any(Number),
              duration: expect.stringMatching(/^\d+s$/),
            })
          );

          // Get the actual call to check duration
          const call = (logger.info as jest.Mock).mock.calls[0];
          const duration = call[1].durationMs;
          expect(duration).toBeGreaterThanOrEqual(90); // At least ~100ms
          done();
        }, 100);
      });

      it('should include timestamps in disconnection log', () => {
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
        jest.clearAllMocks();

        manager.removeConnection('client-1');

        expect(logger.info).toHaveBeenCalledWith(
          '[WebSocket] Client disconnected',
          expect.objectContaining({
            connectedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
            disconnectedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
          })
        );
      });

      it('should write audit log for disconnection event', (done) => {
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs, 'trainee-1');
        jest.clearAllMocks();

        manager.removeConnection('client-1');

        setTimeout(() => {
          expect(writeAuditLog).toHaveBeenCalledWith(
            expect.objectContaining({
              tenantId: 'tenant-1',
              userId: 'user-1',
              action: 'websocket.client_disconnected',
              entityType: 'websocket_connection',
              entityId: 'client-1',
              details: expect.objectContaining({
                clientId: 'client-1',
                traineeId: 'trainee-1',
                durationSeconds: expect.any(Number),
                durationMs: expect.any(Number),
              }),
            })
          );
          done();
        }, 10);
      });

      it('should include trainee_id in disconnection log', () => {
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs, 'trainee-123');
        jest.clearAllMocks();

        manager.removeConnection('client-1');

        expect(logger.info).toHaveBeenCalledWith(
          '[WebSocket] Client disconnected',
          expect.objectContaining({
            traineeId: 'trainee-123',
          })
        );
      });

      it('should set trainee_id to null for admin disconnect', () => {
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'admin', mockWs);
        jest.clearAllMocks();

        manager.removeConnection('client-1');

        expect(logger.info).toHaveBeenCalledWith(
          '[WebSocket] Client disconnected',
          expect.objectContaining({
            traineeId: null,
          })
        );
      });
    });

    describe('Error Logging (Req 9.5)', () => {
      it('should log connection error with error_type and error_message', () => {
        const error = new Error('Connection refused');
        manager.logConnectionError(
          'client-1',
          'tenant-1',
          'user-1',
          error,
          'connection_refused'
        );

        expect(logger.error).toHaveBeenCalledWith(
          '[WebSocket] Connection error',
          expect.objectContaining({
            clientId: 'client-1',
            tenantId: 'tenant-1',
            userId: 'user-1',
            errorType: 'connection_refused',
            errorMessage: 'Connection refused',
            timestamp: expect.any(String),
          })
        );
      });

      it('should handle string errors', () => {
        manager.logConnectionError(
          'client-1',
          'tenant-1',
          'user-1',
          'Connection failed',
          'auth_failed'
        );

        expect(logger.error).toHaveBeenCalledWith(
          '[WebSocket] Connection error',
          expect.objectContaining({
            errorMessage: 'Connection failed',
            errorType: 'auth_failed',
          })
        );
      });

      it('should write audit log for connection error', (done) => {
        const error = new Error('Authentication failed');
        manager.logConnectionError(
          'client-1',
          'tenant-1',
          'user-1',
          error,
          'auth_failed'
        );

        setTimeout(() => {
          expect(writeAuditLog).toHaveBeenCalledWith(
            expect.objectContaining({
              tenantId: 'tenant-1',
              userId: 'user-1',
              action: 'websocket.connection_error',
              entityType: 'websocket_connection',
              entityId: 'client-1',
              details: expect.objectContaining({
                clientId: 'client-1',
                errorType: 'auth_failed',
                errorMessage: 'Authentication failed',
                errorStack: expect.any(String),
              }),
            })
          );
          done();
        }, 10);
      });

      it('should handle null tenant_id and user_id', () => {
        manager.logConnectionError(
          'client-1',
          null,
          null,
          'Unknown error',
          'unknown_error'
        );

        expect(logger.error).toHaveBeenCalledWith(
          '[WebSocket] Connection error',
          expect.objectContaining({
            clientId: 'client-1',
            tenantId: null,
            userId: null,
            errorType: 'unknown_error',
          })
        );
      });

      it('should handle various error types', () => {
        const errorTypes = ['connection_refused', 'auth_failed', 'message_error', 'timeout'];

        errorTypes.forEach((errorType) => {
          jest.clearAllMocks();
          manager.logConnectionError('client-1', 'tenant-1', 'user-1', 'Test error', errorType);

          expect(logger.error).toHaveBeenCalledWith(
            '[WebSocket] Connection error',
            expect.objectContaining({
              errorType,
            })
          );
        });
      });

      it('should include error stack trace for Error objects', () => {
        const error = new Error('Test error with stack');
        manager.logConnectionError('client-1', 'tenant-1', 'user-1', error, 'test_error');

        expect(logger.error).toHaveBeenCalledWith(
          '[WebSocket] Connection error',
          expect.objectContaining({
            errorStack: expect.stringContaining('Error: Test error with stack'),
          })
        );
      });

      it('should not include error stack for string errors', () => {
        jest.clearAllMocks();
        manager.logConnectionError('client-1', 'tenant-1', 'user-1', 'String error', 'string_error');

        const call = (logger.error as jest.Mock).mock.calls[0];
        expect(call[1].errorStack).toBeUndefined();
      });

      it('should handle audit log write failures gracefully', (done) => {
        (writeAuditLog as jest.Mock).mockRejectedValueOnce(new Error('DB error'));

        manager.logConnectionError(
          'client-1',
          'tenant-1',
          'user-1',
          'Test error',
          'test_type'
        );

        setTimeout(() => {
          // Should log warning but not throw
          expect(logger.warn).toHaveBeenCalledWith(
            '[WebSocket] Failed to write error audit log',
            expect.any(Object)
          );
          done();
        }, 10);
      });
    });

    describe('Audit Log Integration', () => {
      it('should handle async audit log write failures on connection', (done) => {
        (writeAuditLog as jest.Mock).mockRejectedValueOnce(new Error('Audit DB error'));

        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);

        setTimeout(() => {
          // Should log warning about failed audit log
          expect(logger.warn).toHaveBeenCalledWith(
            '[WebSocket] Failed to write connection audit log',
            expect.any(Object)
          );
          done();
        }, 10);
      });

      it('should handle async audit log write failures on disconnection', (done) => {
        manager.addConnection('client-1', 'tenant-1', 'user-1', 'trainee', mockWs);
        jest.clearAllMocks();

        (writeAuditLog as jest.Mock).mockRejectedValueOnce(new Error('Audit DB error'));

        manager.removeConnection('client-1');

        setTimeout(() => {
          expect(logger.warn).toHaveBeenCalledWith(
            '[WebSocket] Failed to write disconnection audit log',
            expect.any(Object)
          );
          done();
        }, 10);
      });
    });
  });
});
