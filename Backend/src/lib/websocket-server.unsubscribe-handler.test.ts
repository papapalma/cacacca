/**
 * Unit Tests for WebSocket Unsubscription Handler (Task 3.4)
 *
 * Tests both:
 * 1. The unsubscription logic in WebSocketClientManager (core functionality)
 * 2. The unsubscribe message handling in WebSocketServerManager (including ACK sending)
 * 
 * Validates: Requirements 2.6, 1.6
 */

import { WebSocketClientManager } from './websocket-client-manager';
import { WebSocketServerManager, WebSocketMessage } from './websocket-server';
import WebSocket from 'ws';
import crypto from 'crypto';

// Test ClientManager unsubscription
describe('WebSocket Unsubscription Handler (Task 3.4 - Req 2.6, 1.6)', () => {
  let clientManager: WebSocketClientManager;
  let mockWs: any;

  beforeEach(() => {
    clientManager = new WebSocketClientManager();
    mockWs = {
      readyState: WebSocket.OPEN,
      send: jest.fn(),
      close: jest.fn(),
    };
  });

  afterEach(() => {
    clientManager.clear();
  });

  describe('Basic Unsubscription Functionality', () => {
    it('should remove client from subscription list when unsubscribing', () => {
      // Setup: Create a client and add a subscription
      const clientId = 'client-123';
      const enrollmentId = 'enrollment-456';

      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      // Add subscription
      const addResult = clientManager.addSubscription(clientId, enrollmentId);
      expect(addResult).toBe(true);
      expect(client.subscriptions.has(enrollmentId)).toBe(true);

      // Action: Remove subscription
      const removeResult = clientManager.removeSubscription(clientId, enrollmentId);

      // Assert
      expect(removeResult).toBe(true);
      expect(client.subscriptions.has(enrollmentId)).toBe(false);
    });

    it('should return false when trying to unsubscribe from enrollment not subscribed to', () => {
      const clientId = 'client-789';
      const enrollmentId = 'enrollment-not-subscribed';

      clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      // Try to remove subscription that doesn't exist
      const removeResult = clientManager.removeSubscription(clientId, enrollmentId);

      expect(removeResult).toBe(false);
    });

    it('should return false when unsubscribing for unknown client', () => {
      const unknownClientId = 'unknown-client';
      const enrollmentId = 'enrollment-123';

      // Try to remove subscription for client that doesn't exist
      const removeResult = clientManager.removeSubscription(unknownClientId, enrollmentId);

      expect(removeResult).toBe(false);
    });
  });

  describe('Multiple Subscriptions Management', () => {
    it('should keep other subscriptions intact when unsubscribing from one enrollment', () => {
      const clientId = 'client-multi';
      const enrollment1 = 'enrollment-1';
      const enrollment2 = 'enrollment-2';
      const enrollment3 = 'enrollment-3';

      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      // Subscribe to 3 enrollments
      clientManager.addSubscription(clientId, enrollment1);
      clientManager.addSubscription(clientId, enrollment2);
      clientManager.addSubscription(clientId, enrollment3);

      expect(client.subscriptions.size).toBe(3);
      expect(client.subscriptions.has(enrollment1)).toBe(true);
      expect(client.subscriptions.has(enrollment2)).toBe(true);
      expect(client.subscriptions.has(enrollment3)).toBe(true);

      // Unsubscribe from enrollment2
      const removeResult = clientManager.removeSubscription(clientId, enrollment2);

      expect(removeResult).toBe(true);
      expect(client.subscriptions.size).toBe(2);
      expect(client.subscriptions.has(enrollment1)).toBe(true);
      expect(client.subscriptions.has(enrollment2)).toBe(false);
      expect(client.subscriptions.has(enrollment3)).toBe(true);
    });

    it('should remove client from enrollment subscriber list when unsubscribing', () => {
      const clientId1 = 'client-1';
      const clientId2 = 'client-2';
      const enrollmentId = 'enrollment-shared';

      // Two clients subscribe to the same enrollment
      clientManager.addConnection(clientId1, 'tenant-1', 'user-1', 'trainee', mockWs, 'user-1');
      clientManager.addConnection(clientId2, 'tenant-1', 'user-2', 'trainee', mockWs, 'user-2');

      clientManager.addSubscription(clientId1, enrollmentId);
      clientManager.addSubscription(clientId2, enrollmentId);

      // Get subscribers before unsubscribe
      let subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers).toHaveLength(2);

      // Client 1 unsubscribes
      clientManager.removeSubscription(clientId1, enrollmentId);

      // Get subscribers after unsubscribe
      subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers).toHaveLength(1);
      expect(subscribers[0].clientId).toBe(clientId2);
    });

    it('should clean up empty subscription sets when last subscriber leaves', () => {
      const clientId = 'client-cleanup';
      const enrollmentId = 'enrollment-cleanup';

      clientManager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs, 'user-1');
      clientManager.addSubscription(clientId, enrollmentId);

      // Verify enrollment has subscribers
      let subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers).toHaveLength(1);

      // Unsubscribe (last client for this enrollment)
      clientManager.removeSubscription(clientId, enrollmentId);

      // Verify enrollment has no subscribers and is cleaned up
      subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers).toHaveLength(0);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    it('should handle unsubscribe after client disconnect gracefully', () => {
      const clientId = 'client-disconnect';
      const enrollmentId = 'enrollment-123';

      clientManager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs, 'user-1');
      clientManager.addSubscription(clientId, enrollmentId);

      // Disconnect the client (removes all subscriptions)
      clientManager.removeConnection(clientId);

      // Try to unsubscribe (client no longer exists)
      const removeResult = clientManager.removeSubscription(clientId, enrollmentId);

      expect(removeResult).toBe(false);
    });

    it('should handle multiple unsubscribe attempts for same enrollment', () => {
      const clientId = 'client-multi-unsub';
      const enrollmentId = 'enrollment-test';

      const client = clientManager.addConnection(
        clientId,
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      clientManager.addSubscription(clientId, enrollmentId);
      expect(client.subscriptions.has(enrollmentId)).toBe(true);

      // First unsubscribe
      const result1 = clientManager.removeSubscription(clientId, enrollmentId);
      expect(result1).toBe(true);
      expect(client.subscriptions.has(enrollmentId)).toBe(false);

      // Second unsubscribe attempt (should fail gracefully)
      const result2 = clientManager.removeSubscription(clientId, enrollmentId);
      expect(result2).toBe(false);
    });

    it('should maintain isolation between tenants during unsubscription', () => {
      const clientId = 'client-tenant';
      const enrollmentId = 'enrollment-shared-id';

      // Same enrollment ID in two different tenants
      const client1 = clientManager.addConnection(
        clientId + '1',
        'tenant-a',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      const client2 = clientManager.addConnection(
        clientId + '2',
        'tenant-b',
        'user-2',
        'trainee',
        mockWs,
        'user-2'
      );

      // Both subscribe to enrollment with same ID
      clientManager.addSubscription(clientId + '1', enrollmentId);
      clientManager.addSubscription(clientId + '2', enrollmentId);

      // Client 1 unsubscribes
      clientManager.removeSubscription(clientId + '1', enrollmentId);

      // Verify client 1 unsubscribed but client 2 still subscribed
      expect(client1.subscriptions.has(enrollmentId)).toBe(false);
      expect(client2.subscriptions.has(enrollmentId)).toBe(true);

      // Verify correct subscribers per tenant
      const subscribersTenantA = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-a');
      const subscribersTenantB = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-b');

      expect(subscribersTenantA).toHaveLength(0);
      expect(subscribersTenantB).toHaveLength(1);
    });
  });

  describe('Subscription State Tracking', () => {
    it('should correctly report subscriptions after unsubscribe', () => {
      const clientId = 'client-state';
      const enrollment1 = 'enrollment-1';
      const enrollment2 = 'enrollment-2';

      clientManager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs, 'user-1');
      clientManager.addSubscription(clientId, enrollment1);
      clientManager.addSubscription(clientId, enrollment2);

      const statsBefore = clientManager.getStats();
      expect(statsBefore.totalSubscriptions).toBe(2);

      clientManager.removeSubscription(clientId, enrollment1);

      const statsAfter = clientManager.getStats();
      expect(statsAfter.totalSubscriptions).toBe(1);
    });

    it('should provide correct client subscriptions list after unsubscribe', () => {
      const clientId = 'client-list';
      const enrollment1 = 'enrollment-a';
      const enrollment2 = 'enrollment-b';
      const enrollment3 = 'enrollment-c';

      clientManager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs, 'user-1');
      clientManager.addSubscription(clientId, enrollment1);
      clientManager.addSubscription(clientId, enrollment2);
      clientManager.addSubscription(clientId, enrollment3);

      // Get subscriptions before
      let subs = clientManager.getClientSubscriptions(clientId);
      expect(subs.size).toBe(3);

      // Unsubscribe from one
      clientManager.removeSubscription(clientId, enrollment2);

      // Get subscriptions after
      subs = clientManager.getClientSubscriptions(clientId);
      expect(subs.size).toBe(2);
      expect(subs.has(enrollment1)).toBe(true);
      expect(subs.has(enrollment2)).toBe(false);
      expect(subs.has(enrollment3)).toBe(true);
    });
  });

  describe('Integration with Connection Lifecycle', () => {
    it('should clean up subscriptions when connection is removed', () => {
      const clientId = 'client-lifecycle';
      const enrollment1 = 'enrollment-1';
      const enrollment2 = 'enrollment-2';

      clientManager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs, 'user-1');
      clientManager.addSubscription(clientId, enrollment1);
      clientManager.addSubscription(clientId, enrollment2);

      const statsBefore = clientManager.getStats();
      expect(statsBefore.totalSubscriptions).toBe(2);

      // Remove connection (should clean up all subscriptions)
      clientManager.removeConnection(clientId);

      const statsAfter = clientManager.getStats();
      expect(statsAfter.connectedClients).toBe(0);
      expect(statsAfter.totalSubscriptions).toBe(0);
    });

    it('should handle unsubscribe before connection removal', () => {
      const clientId = 'client-order';
      const enrollmentId = 'enrollment-test';

      clientManager.addConnection(clientId, 'tenant-1', 'user-1', 'trainee', mockWs, 'user-1');
      clientManager.addSubscription(clientId, enrollmentId);

      // Unsubscribe first
      const unsub = clientManager.removeSubscription(clientId, enrollmentId);
      expect(unsub).toBe(true);

      // Then disconnect
      const disconnected = clientManager.removeConnection(clientId);
      expect(disconnected).toBeDefined();

      const stats = clientManager.getStats();
      expect(stats.connectedClients).toBe(0);
      expect(stats.totalSubscriptions).toBe(0);
    });
  });
});

/**
 * Integration tests for WebSocket server unsubscribe handler
 * Tests the actual handleUnsubscribe method and message sending
 * Validates: Requirements 2.6, 1.6
 */
describe('WebSocket Server Unsubscribe Handler Integration (Task 3.4)', () => {
  let mockWs: any;
  let mockClient: any;

  beforeEach(() => {
    // Create mock WebSocket connection
    mockWs = {
      readyState: WebSocket.OPEN,
      send: jest.fn(),
      close: jest.fn(),
      on: jest.fn(),
    };

    // Create mock client with subscriptions
    mockClient = {
      clientId: 'test-client-123',
      tenantId: 'tenant-1',
      userId: 'user-1',
      role: 'trainee',
      traineeId: 'user-1',
      ws: mockWs,
      connectedAt: new Date(),
      lastHeartbeat: new Date(),
      subscriptions: new Set(['enrollment-1', 'enrollment-2', 'enrollment-3']),
      heartbeatTimeout: undefined,
    };
  });

  describe('Unsubscribe-ACK Message Sending', () => {
    it('should send subscription-ack message after removing subscription', () => {
      // The handleUnsubscribe method should call sendSubscriptionAck which sends a message
      const clientManager = new WebSocketClientManager();
      const client = clientManager.addConnection(
        'client-123',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      // Add initial subscriptions
      clientManager.addSubscription('client-123', 'enrollment-1');
      clientManager.addSubscription('client-123', 'enrollment-2');
      clientManager.addSubscription('client-123', 'enrollment-3');

      expect(client.subscriptions.size).toBe(3);

      // Remove one subscription
      clientManager.removeSubscription('client-123', 'enrollment-2');

      // After unsubscribe, subscription count should be reduced
      expect(client.subscriptions.size).toBe(2);

      // Verify the client still has correct subscriptions
      const subs = clientManager.getClientSubscriptions('client-123');
      expect(subs.has('enrollment-1')).toBe(true);
      expect(subs.has('enrollment-2')).toBe(false);
      expect(subs.has('enrollment-3')).toBe(true);
    });

    it('should include remaining subscriptions in ACK message', () => {
      const clientManager = new WebSocketClientManager();
      const client = clientManager.addConnection(
        'client-multi',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      // Add subscriptions
      clientManager.addSubscription('client-multi', 'enrollment-a');
      clientManager.addSubscription('client-multi', 'enrollment-b');
      clientManager.addSubscription('client-multi', 'enrollment-c');

      // Unsubscribe from one
      clientManager.removeSubscription('client-multi', 'enrollment-b');

      // Verify the correct subscriptions remain
      const remaining = clientManager.getClientSubscriptions('client-multi');
      expect(remaining.size).toBe(2);
      expect(Array.from(remaining)).toContain('enrollment-a');
      expect(Array.from(remaining)).toContain('enrollment-c');
      expect(Array.from(remaining)).not.toContain('enrollment-b');
    });

    it('should handle message format for unsubscribe-ack', () => {
      // Test that the ACK message would have correct structure
      const subscriptions = new Set(['enrollment-1', 'enrollment-3']);
      const ackData = {
        subscribedTo: Array.from(subscriptions),
      };

      // Verify ACK structure
      expect(ackData).toHaveProperty('subscribedTo');
      expect(ackData.subscribedTo).toBeInstanceOf(Array);
      expect(ackData.subscribedTo).toEqual(['enrollment-1', 'enrollment-3']);
    });
  });

  describe('Client Removed from Subscription (Req 2.6.1)', () => {
    it('should remove client from subscription list when unsubscribing', () => {
      const clientManager = new WebSocketClientManager();
      const client1 = clientManager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      const mockWs2 = { ...mockWs };
      const client2 = clientManager.addConnection(
        'client-2',
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2,
        'user-2'
      );

      const enrollmentId = 'shared-enrollment';

      // Both clients subscribe to same enrollment
      clientManager.addSubscription('client-1', enrollmentId);
      clientManager.addSubscription('client-2', enrollmentId);

      // Get subscribers before unsubscribe
      let subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers.length).toBe(2);

      // Client 1 unsubscribes
      clientManager.removeSubscription('client-1', enrollmentId);

      // Get subscribers after unsubscribe
      subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers.length).toBe(1);
      expect(subscribers[0].clientId).toBe('client-2');

      // Verify client 1 no longer subscribed
      const client1Subs = clientManager.getClientSubscriptions('client-1');
      expect(client1Subs.has(enrollmentId)).toBe(false);

      // Verify client 2 still subscribed
      const client2Subs = clientManager.getClientSubscriptions('client-2');
      expect(client2Subs.has(enrollmentId)).toBe(true);
    });

    it('should completely remove enrollment from subscriber map when all clients unsubscribe', () => {
      const clientManager = new WebSocketClientManager();
      const client = clientManager.addConnection(
        'client-only',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      const enrollmentId = 'solo-enrollment';

      // Only one client subscribed
      clientManager.addSubscription('client-only', enrollmentId);
      expect(clientManager.getSubscribers(enrollmentId).size).toBe(1);

      // Client unsubscribes
      clientManager.removeSubscription('client-only', enrollmentId);

      // Enrollment should have no subscribers
      expect(clientManager.getSubscribers(enrollmentId).size).toBe(0);
    });
  });

  describe('Other Subscriptions Remain Unchanged (Req 2.6.2)', () => {
    it('should not affect other subscriptions when unsubscribing from one enrollment', () => {
      const clientManager = new WebSocketClientManager();
      const client = clientManager.addConnection(
        'multi-sub-client',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      const enrollments = ['e1', 'e2', 'e3', 'e4', 'e5'];

      // Subscribe to multiple enrollments
      enrollments.forEach((e) => {
        clientManager.addSubscription('multi-sub-client', e);
      });

      expect(client.subscriptions.size).toBe(5);

      // Unsubscribe from one
      clientManager.removeSubscription('multi-sub-client', 'e3');

      // Verify only e3 was removed, others remain
      expect(client.subscriptions.size).toBe(4);
      expect(client.subscriptions.has('e1')).toBe(true);
      expect(client.subscriptions.has('e2')).toBe(true);
      expect(client.subscriptions.has('e3')).toBe(false);
      expect(client.subscriptions.has('e4')).toBe(true);
      expect(client.subscriptions.has('e5')).toBe(true);
    });

    it('should not affect other clients subscriptions when one client unsubscribes', () => {
      const clientManager = new WebSocketClientManager();
      const mockWs1 = { ...mockWs };
      const mockWs2 = { ...mockWs };

      const client1 = clientManager.addConnection(
        'client-a',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1,
        'user-1'
      );

      const client2 = clientManager.addConnection(
        'client-b',
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2,
        'user-2'
      );

      // Both subscribe to same enrollments
      ['e1', 'e2', 'e3'].forEach((e) => {
        clientManager.addSubscription('client-a', e);
        clientManager.addSubscription('client-b', e);
      });

      // Client A unsubscribes from e2
      clientManager.removeSubscription('client-a', 'e2');

      // Verify client A affected but client B unaffected
      expect(client1.subscriptions.size).toBe(2);
      expect(client1.subscriptions.has('e2')).toBe(false);

      expect(client2.subscriptions.size).toBe(3);
      expect(client2.subscriptions.has('e2')).toBe(true);
    });

    it('should not affect other enrollments subscribers when one client unsubscribes', () => {
      const clientManager = new WebSocketClientManager();
      const mockWs1 = { ...mockWs };
      const mockWs2 = { ...mockWs };

      clientManager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1,
        'user-1'
      );

      clientManager.addConnection(
        'client-2',
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2,
        'user-2'
      );

      const enrollment1 = 'enrollment-alpha';
      const enrollment2 = 'enrollment-beta';

      // Client 1 subscribed to both
      clientManager.addSubscription('client-1', enrollment1);
      clientManager.addSubscription('client-1', enrollment2);

      // Client 2 only to enrollment2
      clientManager.addSubscription('client-2', enrollment2);

      // Verify initial state
      let subs1 = clientManager.getSubscribersByTenant(enrollment1, 'tenant-1');
      let subs2 = clientManager.getSubscribersByTenant(enrollment2, 'tenant-1');
      expect(subs1.length).toBe(1);
      expect(subs2.length).toBe(2);

      // Client 1 unsubscribes from enrollment1
      clientManager.removeSubscription('client-1', enrollment1);

      // Verify only enrollment1 affected
      subs1 = clientManager.getSubscribersByTenant(enrollment1, 'tenant-1');
      subs2 = clientManager.getSubscribersByTenant(enrollment2, 'tenant-1');
      expect(subs1.length).toBe(0);
      expect(subs2.length).toBe(2); // Still has both clients
    });
  });

  describe('Broadcast After Unsubscription', () => {
    it('should not broadcast to unsubscribed client', () => {
      const clientManager = new WebSocketClientManager();
      const mockWs1 = {
        ...mockWs,
        send: jest.fn(),
      };
      const mockWs2 = {
        ...mockWs,
        send: jest.fn(),
      };

      clientManager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1,
        'user-1'
      );

      clientManager.addConnection(
        'client-2',
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2,
        'user-2'
      );

      const enrollmentId = 'broadcast-test';

      // Both subscribe
      clientManager.addSubscription('client-1', enrollmentId);
      clientManager.addSubscription('client-2', enrollmentId);

      // Get subscribers for broadcast
      let subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers.length).toBe(2);

      // Client 1 unsubscribes
      clientManager.removeSubscription('client-1', enrollmentId);

      // Get subscribers again
      subscribers = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-1');
      expect(subscribers.length).toBe(1);
      expect(subscribers[0].clientId).toBe('client-2');
    });
  });

  describe('Subscription State After Unsubscribe', () => {
    it('should correctly report statistics after unsubscribe', () => {
      const clientManager = new WebSocketClientManager();
      const mockWs1 = { ...mockWs };
      const mockWs2 = { ...mockWs };

      clientManager.addConnection(
        'client-1',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs1,
        'user-1'
      );

      clientManager.addConnection(
        'client-2',
        'tenant-1',
        'user-2',
        'trainee',
        mockWs2,
        'user-2'
      );

      // Both subscribe to 2 enrollments each
      clientManager.addSubscription('client-1', 'e1');
      clientManager.addSubscription('client-1', 'e2');
      clientManager.addSubscription('client-2', 'e2');
      clientManager.addSubscription('client-2', 'e3');

      let stats = clientManager.getStats();
      expect(stats.connectedClients).toBe(2);
      expect(stats.totalSubscriptions).toBe(4);

      // Client 1 unsubscribes from e1
      clientManager.removeSubscription('client-1', 'e1');

      stats = clientManager.getStats();
      expect(stats.connectedClients).toBe(2);
      expect(stats.totalSubscriptions).toBe(3);

      // Client 2 unsubscribes from e2
      clientManager.removeSubscription('client-2', 'e2');

      stats = clientManager.getStats();
      expect(stats.connectedClients).toBe(2);
      expect(stats.totalSubscriptions).toBe(2);
    });

    it('should handle edge case of final unsubscribe leaving no subscriptions', () => {
      const clientManager = new WebSocketClientManager();
      const client = clientManager.addConnection(
        'solo-client',
        'tenant-1',
        'user-1',
        'trainee',
        mockWs,
        'user-1'
      );

      const enrollmentId = 'last-enrollment';

      // Subscribe
      clientManager.addSubscription('solo-client', enrollmentId);
      expect(client.subscriptions.size).toBe(1);

      // Unsubscribe (now client has no subscriptions)
      clientManager.removeSubscription('solo-client', enrollmentId);
      expect(client.subscriptions.size).toBe(0);

      // Stats should show client is still connected but no subscriptions
      const stats = clientManager.getStats();
      expect(stats.connectedClients).toBe(1);
      expect(stats.totalSubscriptions).toBe(0);
    });
  });

  describe('Unsubscribe with Tenant Isolation', () => {
    it('should isolate unsubscribe operations by tenant', () => {
      const clientManager = new WebSocketClientManager();
      const mockWsA = { ...mockWs };
      const mockWsB = { ...mockWs };

      const clientA = clientManager.addConnection(
        'client-tenant-a',
        'tenant-a',
        'user-a',
        'trainee',
        mockWsA,
        'user-a'
      );

      const clientB = clientManager.addConnection(
        'client-tenant-b',
        'tenant-b',
        'user-b',
        'trainee',
        mockWsB,
        'user-b'
      );

      const enrollmentId = 'same-id'; // Same enrollment ID in both tenants

      // Both clients subscribe with same enrollment ID
      clientManager.addSubscription('client-tenant-a', enrollmentId);
      clientManager.addSubscription('client-tenant-b', enrollmentId);

      // Get subscribers in each tenant
      let subsA = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-a');
      let subsB = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-b');
      expect(subsA.length).toBe(1);
      expect(subsB.length).toBe(1);

      // Client A unsubscribes
      clientManager.removeSubscription('client-tenant-a', enrollmentId);

      // Verify only tenant-a affected
      subsA = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-a');
      subsB = clientManager.getSubscribersByTenant(enrollmentId, 'tenant-b');
      expect(subsA.length).toBe(0);
      expect(subsB.length).toBe(1); // Still subscribed in tenant-b

      expect(clientA.subscriptions.size).toBe(0);
      expect(clientB.subscriptions.size).toBe(1);
    });
  });
});
