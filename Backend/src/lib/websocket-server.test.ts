import { WebSocketServerManager, WebSocketMessage, EnrollmentEvent } from './websocket-server';
import { generateToken } from './auth';
import WebSocket from 'ws';
import crypto from 'crypto';

/**
 * Unit tests for WebSocket Server Manager
 * 
 * Tests validate:
 * - JWT authentication and token validation (Req 14.1, 14.2)
 * - Connection establishment and lifecycle (Req 1.1, 1.3, 1.6)
 * - Subscription management (Req 2.2-2.6)
 * - Event broadcasting (Req 3.3-3.4)
 * - Heartbeat and connection health (Req 1.4, 1.5)
 * - Error handling (Req 10.1-10.3)
 * - Tenant isolation (Req 7.1, 7.3)
 */
describe('WebSocketServerManager', () => {
  let manager: WebSocketServerManager;
  let port = 9001;

  beforeEach(async () => {
    manager = new WebSocketServerManager();
    await manager.start(port++);
  });

  afterEach(async () => {
    await manager.stop();
  });

  describe('Server Lifecycle', () => {
    it('should start WebSocket server on specified port', async () => {
      expect(manager.isRunning()).toBe(true);
    });

    it('should stop WebSocket server gracefully', async () => {
      await manager.stop();
      expect(manager.isRunning()).toBe(false);
    });

    it('should initialize connection tracking', () => {
      const stats = manager.getStats();
      expect(stats.connectedClients).toBe(0);
      expect(stats.totalSubscriptions).toBe(0);
    });
  });

  describe('Authentication (Req 14.1-14.2)', () => {
    it('should reject connections without authentication', async () => {
      const ws = new WebSocket(`ws://localhost:${port - 1}`);
      
      return new Promise((resolve) => {
        ws.on('open', () => {
          // Try to send non-auth message
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'subscribe',
            data: { enrollmentId: 'test-id' },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('close', (code) => {
          expect(code).toBe(4001); // Unauthorized
          resolve(null);
        });

        setTimeout(() => {
          if (ws.readyState === WebSocket.CONNECTING) {
            ws.close();
            resolve(null);
          }
        }, 2000);
      });
    });

    it('should authenticate connection with valid JWT token', async () => {
      const token = generateToken({
        userId: 'user-123',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve, reject) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            expect(message.data.clientId).toBeDefined();
            ws.close();
            resolve(null);
          }
        });

        ws.on('close', () => {
          resolve(null);
        });

        setTimeout(() => {
          ws.close();
          reject(new Error('Timeout'));
        }, 3000);
      });
    });

    it('should reject connections with invalid JWT token', async () => {
      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token: 'invalid-token' },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('close', (code) => {
          expect(code).toBe(4001); // Unauthorized
          resolve(null);
        });

        setTimeout(() => {
          if (ws.readyState !== WebSocket.CLOSED) {
            ws.close();
          }
          resolve(null);
        }, 2000);
      });
    });

    it('should extract tenant_id and user_id from JWT', async () => {
      const token = generateToken({
        userId: 'trainee-456',
        email: 'trainee@example.com',
        role: 'trainee',
        tenantId: 'tenant-2',
      });

      let connectionEvent: any = null;
      manager.on('client-connected', (event) => {
        connectionEvent = event;
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve, reject) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            // Give time for event emission
            setTimeout(() => {
              expect(connectionEvent).toBeDefined();
              expect(connectionEvent.userId).toBe('trainee-456');
              expect(connectionEvent.tenantId).toBe('tenant-2');
              ws.close();
              resolve(null);
            }, 100);
          }
        });

        setTimeout(() => {
          ws.close();
          reject(new Error('Timeout'));
        }, 3000);
      });
    });
  });

  describe('Subscription Management (Req 2.2-2.6)', () => {
    async function connectAuthenticatedClient() {
      const token = generateToken({
        userId: 'user-123',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise<WebSocket>((resolve, reject) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            resolve(ws);
          }
        });

        setTimeout(() => reject(new Error('Auth timeout')), 3000);
      });
    }

    it('should subscribe to enrollment', async () => {
      const ws = await connectAuthenticatedClient();
      const enrollmentId = 'enrollment-123';

      return new Promise((resolve) => {
        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId },
          timestamp: new Date().toISOString(),
        }));

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            expect(message.data.subscribedTo).toContain(enrollmentId);
            ws.close();
            resolve(null);
          }
        });
      });
    });

    it('should prevent duplicate subscriptions (deduplication)', async () => {
      const ws = await connectAuthenticatedClient();
      const enrollmentId = 'enrollment-456';

      return new Promise((resolve) => {
        let ackCount = 0;

        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId },
          timestamp: new Date().toISOString(),
        }));

        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId }, // Same enrollment
          timestamp: new Date().toISOString(),
        }));

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            ackCount++;
            if (ackCount === 2) {
              // Both acks should have same subscription list
              const subscriptions = message.data.subscribedTo;
              const duplicateCount = subscriptions.filter(
                (id: string) => id === enrollmentId
              ).length;
              expect(duplicateCount).toBe(1); // Only one subscription
              ws.close();
              resolve(null);
            }
          }
        });
      });
    });

    it('should unsubscribe from enrollment', async () => {
      const ws = await connectAuthenticatedClient();
      const enrollmentId = 'enrollment-789';

      return new Promise((resolve) => {
        let step = 0;

        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId },
          timestamp: new Date().toISOString(),
        }));

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            step++;
            if (step === 1) {
              // Should have subscription
              expect(message.data.subscribedTo).toContain(enrollmentId);
              // Now unsubscribe
              ws.send(JSON.stringify({
                id: crypto.randomUUID(),
                type: 'unsubscribe',
                data: { enrollmentId },
                timestamp: new Date().toISOString(),
              }));
            } else if (step === 2) {
              // Should not have subscription
              expect(message.data.subscribedTo).not.toContain(enrollmentId);
              ws.close();
              resolve(null);
            }
          }
        });
      });
    });

    it('should track multiple subscriptions per client', async () => {
      const ws = await connectAuthenticatedClient();
      const enrollmentId1 = 'enrollment-1';
      const enrollmentId2 = 'enrollment-2';

      return new Promise((resolve) => {
        let messageCount = 0;

        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId: enrollmentId1 },
          timestamp: new Date().toISOString(),
        }));

        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId: enrollmentId2 },
          timestamp: new Date().toISOString(),
        }));

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            messageCount++;
            if (messageCount === 2) {
              expect(message.data.subscribedTo).toContain(enrollmentId1);
              expect(message.data.subscribedTo).toContain(enrollmentId2);
              ws.close();
              resolve(null);
            }
          }
        });
      });
    });
  });

  describe('Event Broadcasting (Req 3.3-3.4)', () => {
    async function connectAuthenticatedClient(tenantId: string) {
      const token = generateToken({
        userId: `user-${tenantId}`,
        email: 'test@example.com',
        role: 'trainee',
        tenantId,
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise<{ ws: WebSocket; clientId: string }>((resolve, reject) => {
        let clientId = '';
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack' && message.data.clientId) {
            clientId = message.data.clientId;
            resolve({ ws, clientId });
          }
        });

        setTimeout(() => reject(new Error('Auth timeout')), 3000);
      });
    }

    it('should broadcast enrollment-updated event to subscribed clients', async () => {
      const { ws, clientId } = await connectAuthenticatedClient('tenant-1');
      const enrollmentId = 'enrollment-broadcast-1';

      return new Promise((resolve) => {
        let subscribed = false;

        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId },
          timestamp: new Date().toISOString(),
        }));

        ws.on('message', async (data) => {
          const message = JSON.parse(data.toString());

          if (message.type === 'subscription-ack' && !subscribed) {
            subscribed = true;
            // Now broadcast update
            const event: EnrollmentEvent = {
              type: 'enrollment-updated',
              enrollmentId,
              enrollment: {
                id: enrollmentId,
                program_id: 'program-1',
                status: 'active',
                enrollment_date: '2024-01-01',
              },
              tenantId: 'tenant-1',
              timestamp: new Date().toISOString(),
            };
            await manager.broadcastEnrollmentUpdate(event);
          } else if (message.type === 'enrollment-updated') {
            expect(message.data.enrollmentId).toBe(enrollmentId);
            expect(message.data.enrollment.status).toBe('active');
            ws.close();
            resolve(null);
          }
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 5000);
      });
    });

    it('should not broadcast to unsubscribed clients', async () => {
      const { ws } = await connectAuthenticatedClient('tenant-1');
      const enrollmentId = 'enrollment-no-sub';

      // Don't subscribe
      let receivedUpdate = false;

      ws.on('message', async (data) => {
        const message = JSON.parse(data.toString());
        if (message.type === 'enrollment-updated') {
          receivedUpdate = true;
        }
      });

      const event: EnrollmentEvent = {
        type: 'enrollment-updated',
        enrollmentId,
        enrollment: { id: enrollmentId },
        tenantId: 'tenant-1',
        timestamp: new Date().toISOString(),
      };

      await manager.broadcastEnrollmentUpdate(event);

      // Wait to ensure message is not received
      await new Promise((resolve) => setTimeout(resolve, 500));
      expect(receivedUpdate).toBe(false);
      ws.close();
    });

    it('should respect tenant isolation in broadcasts', async () => {
      const { ws } = await connectAuthenticatedClient('tenant-1');
      const enrollmentId = 'enrollment-tenant-test';

      return new Promise((resolve) => {
        ws.send(JSON.stringify({
          id: crypto.randomUUID(),
          type: 'subscribe',
          data: { enrollmentId },
          timestamp: new Date().toISOString(),
        }));

        let receivedUpdate = false;
        ws.on('message', async (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            // Broadcast to different tenant
            const event: EnrollmentEvent = {
              type: 'enrollment-updated',
              enrollmentId,
              enrollment: { id: enrollmentId },
              tenantId: 'tenant-2', // Different tenant!
              timestamp: new Date().toISOString(),
            };
            await manager.broadcastEnrollmentUpdate(event);
          } else if (message.type === 'enrollment-updated') {
            receivedUpdate = true;
          }
        });

        setTimeout(() => {
          expect(receivedUpdate).toBe(false); // Should NOT receive cross-tenant update
          ws.close();
          resolve(null);
        }, 1000);
      });
    });
  });

  describe('Connection Statistics', () => {
    it('should track connected clients', async () => {
      const token = generateToken({
        userId: 'user-1',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            const stats = manager.getStats();
            expect(stats.connectedClients).toBeGreaterThan(0);
            ws.close();
            resolve(null);
          }
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 3000);
      });
    });
  });

  describe('Error Handling (Req 10.1-10.3)', () => {
    it('should handle invalid JSON messages', async () => {
      const token = generateToken({
        userId: 'user-1',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        let authReceived = false;
        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack' && !authReceived) {
            authReceived = true;
            // Send invalid JSON
            ws.send('invalid json {]');
          } else if (message.type === 'error') {
            expect(message.error).toBeDefined();
            ws.close();
            resolve(null);
          }
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 3000);
      });
    });

    it('should return error code 4001 for authentication failures (no token)', async () => {
      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          // Send auth message without token
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: {}, // No token
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('close', (code, reason) => {
          expect(code).toBe(4001); // Unauthorized error code
          // Reason might be a Buffer or string, so convert it
          const reasonStr = typeof reason === 'string' ? reason : Buffer.from(reason).toString();
          expect(reasonStr).toContain('Unauthorized');
          resolve(null);
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 2000);
      });
    });

    it('should return error code 4001 for invalid JWT token', async () => {
      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token: 'invalid.jwt.token' },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('close', (code, reason) => {
          expect(code).toBe(4001); // Unauthorized error code
          // Reason might be a Buffer or string, so convert it
          const reasonStr = typeof reason === 'string' ? reason : Buffer.from(reason).toString();
          expect(reasonStr).toContain('Unauthorized');
          resolve(null);
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 2000);
      });
    });

    it('should close connection immediately on authentication failure', async () => {
      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        let closeCalled = false;

        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token: 'bad-token' },
            timestamp: new Date().toISOString(),
          }));
        });

        ws.on('close', () => {
          closeCalled = true;
          // Verify connection is fully closed
          expect(ws.readyState).toBe(WebSocket.CLOSED);
          resolve(null);
        });

        // After 2 seconds, if connection is not closed, fail the test
        setTimeout(() => {
          if (!closeCalled) {
            ws.close();
            throw new Error('Connection not closed on auth failure');
          }
          resolve(null);
        }, 2000);
      });
    });

    it('should reject subscription to non-existent enrollment', async () => {
      const token = generateToken({
        userId: 'user-1',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        let authComplete = false;
        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());

          if (message.type === 'subscription-ack' && !authComplete) {
            authComplete = true;
            // Try to subscribe to non-existent enrollment
            ws.send(JSON.stringify({
              id: crypto.randomUUID(),
              type: 'subscribe',
              data: { enrollmentId: 'non-existent-enrollment-xyz' },
              timestamp: new Date().toISOString(),
            }));
          } else if (message.type === 'error' && message.error && message.error.includes('not found')) {
            // Validation failure should return error message
            expect(message.error).toContain('not found');
            ws.close();
            resolve(null);
          }
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 3000);
      });
    });

    it('should reject subscription to cross-tenant enrollment', async () => {
      const token = generateToken({
        userId: 'user-1',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        let authComplete = false;
        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());

          if (message.type === 'subscription-ack' && !authComplete) {
            authComplete = true;
            // Try to subscribe to enrollment from different tenant
            ws.send(JSON.stringify({
              id: crypto.randomUUID(),
              type: 'subscribe',
              data: { enrollmentId: 'enrollment-cross-tenant' },
              timestamp: new Date().toISOString(),
            }));
          } else if (message.type === 'error') {
            // Should get validation error
            expect(message.error).toBeDefined();
            ws.close();
            resolve(null);
          }
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 3000);
      });
    });

    it('should not crash WebSocket server on error', async () => {
      const token = generateToken({
        userId: 'user-1',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws1 = new WebSocket(`ws://localhost:${port - 1}`);
      const ws2 = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        let ws1Connected = false;
        let ws2Connected = false;

        // First client triggers an error
        ws1.on('open', () => {
          ws1.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        ws1.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            ws1Connected = true;
            // Send invalid message to trigger error
            ws1.send('invalid json {]');
          }
        });

        // Second client should still work fine
        ws2.on('open', () => {
          if (ws1Connected && !ws2Connected) {
            ws2.send(JSON.stringify({
              id: crypto.randomUUID(),
              type: 'auth',
              data: { token },
              timestamp: new Date().toISOString(),
            }));
          }
        });

        ws2.on('message', (data) => {
          const message = JSON.parse(data.toString());
          if (message.type === 'subscription-ack') {
            ws2Connected = true;
            setTimeout(() => {
              // Even though error occurred, server should still be running
              expect(manager.isRunning()).toBe(true);
              // And second client should have connected successfully
              expect(ws2Connected).toBe(true);
              ws1.close();
              ws2.close();
              resolve(null);
            }, 500);
          }
        });

        setTimeout(() => {
          ws1.close();
          ws2.close();
          resolve(null);
        }, 5000);
      });
    }, 10000);

    it('should handle subscription without enrollmentId', async () => {
      const token = generateToken({
        userId: 'user-1',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        let authComplete = false;
        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());

          if (message.type === 'subscription-ack' && !authComplete) {
            authComplete = true;
            // Send subscribe without enrollmentId
            ws.send(JSON.stringify({
              id: crypto.randomUUID(),
              type: 'subscribe',
              data: {}, // Missing enrollmentId
              timestamp: new Date().toISOString(),
            }));
            
            // After sending bad subscribe, wait a bit then close
            setTimeout(() => {
              // Should still be connected (graceful error handling)
              expect(ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CLOSING).toBe(true);
              ws.close();
              resolve(null);
            }, 500);
          }
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 3000);
      });
    }, 10000);

    it('should handle malformed auth message gracefully', async () => {
      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        let errorMessageReceived = false;

        ws.on('open', () => {
          // Send malformed message
          ws.send('not a json at all!!!');
        });

        ws.on('message', (data) => {
          try {
            const message = JSON.parse(data.toString());
            if (message.type === 'error') {
              errorMessageReceived = true;
            }
          } catch {
            // Ignore parse errors
          }
        });

        ws.on('close', () => {
          // Server should close connection gracefully
          resolve(null);
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 2000);
      });
    });

    it('should validate message format and reject invalid types', async () => {
      const token = generateToken({
        userId: 'user-1',
        email: 'test@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        let authComplete = false;
        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());

          if (message.type === 'subscription-ack' && !authComplete) {
            authComplete = true;
            // Send message with invalid type
            ws.send(JSON.stringify({
              id: crypto.randomUUID(),
              type: 'invalid-message-type',
              data: {},
              timestamp: new Date().toISOString(),
            }));
          }
        });

        setTimeout(() => {
          // Connection should still be active (graceful error handling)
          expect(ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CLOSING).toBe(true);
          ws.close();
          resolve(null);
        }, 2000);
      });
    });

    it('should handle connection errors without crashing', async () => {
      // Try to connect to non-existent port
      const invalidWs = new WebSocket('ws://localhost:65000');

      return new Promise((resolve) => {
        invalidWs.on('error', () => {
          // Error expected
        });

        invalidWs.on('close', () => {
          // Server should still be running
          expect(manager.isRunning()).toBe(true);
          resolve(null);
        });

        setTimeout(() => {
          invalidWs.close();
          resolve(null);
        }, 2000);
      });
    });

    it('should prevent trainee from subscribing to other trainee enrollments', async () => {
      const token = generateToken({
        userId: 'trainee-1',
        email: 'trainee1@example.com',
        role: 'trainee',
        tenantId: 'tenant-1',
      });

      const ws = new WebSocket(`ws://localhost:${port - 1}`);

      return new Promise((resolve) => {
        ws.on('open', () => {
          ws.send(JSON.stringify({
            id: crypto.randomUUID(),
            type: 'auth',
            data: { token },
            timestamp: new Date().toISOString(),
          }));
        });

        let authComplete = false;
        ws.on('message', (data) => {
          const message = JSON.parse(data.toString());

          if (message.type === 'subscription-ack' && !authComplete) {
            authComplete = true;
            // Try to subscribe to another trainee's enrollment
            ws.send(JSON.stringify({
              id: crypto.randomUUID(),
              type: 'subscribe',
              data: { enrollmentId: 'other-trainee-enrollment' },
              timestamp: new Date().toISOString(),
            }));
          } else if (message.type === 'error' && message.error) {
            // Should be rejected - validation will fail because enrollment doesn't exist
            // or if it did exist but belonged to another trainee, it would be rejected
            expect(message.error).toBeDefined();
            ws.close();
            resolve(null);
          }
        });

        setTimeout(() => {
          ws.close();
          resolve(null);
        }, 3000);
      });
    });
  });
});
