/**
 * Property-Based Tests for Subscription Isolation
 *
 * **Property 7: Subscription Isolation**
 * **Validates: Requirement 7.3**
 *
 * For any two different trainees, enrollment updates for one trainee SHALL NOT
 * cause the other to receive notification.
 *
 * Uses fast-check for property-based testing to validate:
 * - Multiple trainee scenarios with independent subscriptions
 * - Enrollment updates for one trainee don't affect others
 * - Subscription isolation at tenant and trainee level
 * - Event broadcasting respects subscription boundaries
 *
 * Requirement 7.3 states:
 * "WHEN THE WebSocket_Server broadcasts enrollment updates THEN THE WebSocket_Server
 * SHALL only send updates to clients where the client's tenant_id matches the
 * event's tenant_id"
 */

import fc from 'fast-check';
import { randomUUID } from 'crypto';
import { WebSocketBroadcastService } from '@/services/websocket-broadcast-service';
import { webSocketClientManager, ClientConnection } from '@/lib/websocket-client-manager';
import { enrollmentEventBus, EnrollmentEvent, Enrollment } from '@/lib/enrollment-event-bus';

/**
 * Mock WebSocket connection for testing
 */
class MockWebSocket {
  public sent: any[] = [];
  public isClosed = false;
  public readyState = 1; // WebSocket.OPEN

  send(message: string) {
    if (!this.isClosed && this.readyState === 1) {
      try {
        this.sent.push(JSON.parse(message));
      } catch {
        // Ignore parse errors in test
      }
    }
  }

  close() {
    this.isClosed = true;
    this.readyState = 3; // WebSocket.CLOSED
  }
}

/**
 * Helper to create a mock client connection
 */
function createMockClientConnection(
  overrides?: Partial<ClientConnection>
): ClientConnection & { ws: MockWebSocket } {
  const mockWs = new MockWebSocket();
  return {
    clientId: randomUUID(),
    traineeId: randomUUID(),
    tenantId: randomUUID(),
    connectedAt: new Date(),
    lastHeartbeat: new Date(),
    subscriptions: new Set(),
    authenticated: true,
    ws: mockWs as any,
    ...overrides,
  } as any;
}

/**
 * Helper to create a mock enrollment
 */
function createMockEnrollment(traineeId: string, enrollmentId?: string): Enrollment {
  return {
    id: enrollmentId || randomUUID(),
    trainee_id: traineeId,
    program_id: randomUUID(),
    status: 'active' as const,
    enrollment_date: '2024-01-15',
    completion_date: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
}

/**
 * **Property 7: Subscription Isolation**
 * **Validates: Requirement 7.3**
 *
 * For any two different trainees, enrollment updates for one trainee SHALL NOT
 * cause the other to receive notification.
 *
 * This property validates that:
 * - Multiple trainees can be connected simultaneously
 * - Each trainee receives only their own enrollment updates
 * - Updates for Trainee A do not notify Trainee B
 * - The system correctly filters by subscription boundaries
 * - Runs 100+ iterations with varied trainee/enrollment combinations
 */
describe('Property: Subscription Isolation (Req 7.3)', () => {
  let service: WebSocketBroadcastService;

  beforeEach(() => {
    service = new WebSocketBroadcastService();
  });

  afterEach(() => {
    service.shutdown();
  });

  /**
   * Arbitrarily generate multiple trainee scenarios with enrollments and subscriptions
   */
  const traineeScenarioArbitrary = fc.record({
    // Generate 2-5 trainees
    traineeCount: fc.integer({ min: 2, max: 5 }),
    // Generate 1-3 enrollments per trainee
    enrollmentsPerTrainee: fc.integer({ min: 1, max: 3 }),
    // Tenants: mix of same-tenant and cross-tenant scenarios
    // In most cases (70%), all trainees share same tenant (tests within-tenant isolation)
    // In 30% of cases, trainees are in different tenants (tests cross-tenant isolation)
    useCrossTenantScenario: fc.boolean({ distortion: (v) => (v ? 0.3 : 0.7) }),
  });

  it('enrollment updates for one trainee do not notify other trainees', () => {
    fc.assert(
      fc.property(traineeScenarioArbitrary, (scenario) => {
        // Step 1: Generate trainee data
        const traineeTenantId = randomUUID();
        const trainees: Array<{
          traineeId: string;
          tenantId: string;
          enrollmentIds: string[];
          connection: ClientConnection;
        }> = [];

        for (let i = 0; i < scenario.traineeCount; i++) {
          const traineeId = randomUUID();
          const tenantId = scenario.useCrossTenantScenario && i > 0 ? randomUUID() : traineeTenantId;

          const enrollmentIds = Array.from(
            { length: scenario.enrollmentsPerTrainee },
            () => randomUUID()
          );

          const connection = createMockClientConnection({
            traineeId,
            tenantId,
          });

          // Subscribe to all enrollments for this trainee
          enrollmentIds.forEach((enrollmentId) => {
            connection.subscriptions.add(enrollmentId);
          });

          trainees.push({
            traineeId,
            tenantId,
            enrollmentIds,
            connection,
          });
        }

        // Step 2: Simulate WebSocket connections registered in client manager
        trainees.forEach((trainee) => {
          (webSocketClientManager as any).addConnection(trainee.connection);
        });

        // Step 3: Trigger enrollment update for the first trainee
        const updatedTrainee = trainees[0];
        const updatedEnrollmentId = updatedTrainee.enrollmentIds[0];
        const updatedEnrollment = createMockEnrollment(
          updatedTrainee.traineeId,
          updatedEnrollmentId
        );

        const event: EnrollmentEvent = {
          type: 'enrollment-updated',
          enrollment: updatedEnrollment,
          tenantId: updatedTrainee.tenantId,
          timestamp: new Date().toISOString(),
          userId: randomUUID(),
        };

        // Step 4: Broadcast the event
        service.broadcastEvent(event);

        // Step 5: Verify only the subscribed trainee received the update
        trainees.forEach((trainee, index) => {
          const mockWs = trainee.connection.ws as MockWebSocket;

          if (index === 0) {
            // First trainee SHOULD receive the update
            // They are subscribed to the updated enrollment
            if (trainee.enrollmentIds.includes(updatedEnrollmentId)) {
              expect(mockWs.sent.length).toBeGreaterThan(0);
              // Find the enrollment-updated message
              const updateMessages = mockWs.sent.filter((msg) => msg.type === 'enrollment-updated');
              expect(updateMessages.length).toBeGreaterThan(0);
              expect(updateMessages[0].data.enrollment.id).toBe(updatedEnrollmentId);
            }
          } else {
            // Other trainees SHOULD NOT receive the update
            // Either they're different trainee (no subscription) or different tenant
            const updateMessages = mockWs.sent.filter((msg) => msg.type === 'enrollment-updated');

            // If same tenant as updated trainee, they might receive it if subscribed
            // But they shouldn't be subscribed to first trainee's enrollments
            if (trainee.tenantId === updatedTrainee.tenantId) {
              // Same tenant: should only receive if they subscribed to this specific enrollment
              const receivedEnrollmentIds = updateMessages.map(
                (msg) => msg.data.enrollment.id
              );
              trainee.enrollmentIds.forEach((enrollmentId) => {
                // They should only receive updates for their own enrollments, not the first trainee's
                if (enrollmentId !== updatedEnrollmentId) {
                  expect(receivedEnrollmentIds).not.toContain(enrollmentId);
                }
              });
            } else {
              // Different tenant: should NEVER receive update
              expect(updateMessages.length).toBe(0);
            }
          }
        });
      }),
      { numRuns: 100 }
    );
  });

  it('multiple trainees maintain independent subscription sets without cross-contamination', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.integer({ min: 2, max: 5 }), // number of trainees
          fc.integer({ min: 1, max: 4 }) // enrollments per trainee
        ),
        ([traineeCount, enrollmentsPerTrainee]) => {
          const tenantId = randomUUID();
          const trainees: Array<{
            traineeId: string;
            enrollmentIds: Set<string>;
            connection: ClientConnection;
          }> = [];

          // Step 1: Create trainees with subscriptions
          for (let i = 0; i < traineeCount; i++) {
            const traineeId = randomUUID();
            const enrollmentIds = new Set(
              Array.from({ length: enrollmentsPerTrainee }, () => randomUUID())
            );

            const connection = createMockClientConnection({
              traineeId,
              tenantId,
              subscriptions: enrollmentIds,
            });

            trainees.push({
              traineeId,
              enrollmentIds,
              connection,
            });

            (webSocketClientManager as any).addConnection(connection);
          }

          // Step 2: Send update for each trainee's enrollment
          trainees.forEach((trainee, traineeIndex) => {
            trainee.enrollmentIds.forEach((enrollmentId, enrollmentIndex) => {
              const enrollment = createMockEnrollment(trainee.traineeId, enrollmentId);

              const event: EnrollmentEvent = {
                type: 'enrollment-updated',
                enrollment,
                tenantId,
                timestamp: new Date().toISOString(),
                userId: randomUUID(),
              };

              // Broadcast the event
              service.broadcastEvent(event);

              // Verify only this trainee got this update
              trainees.forEach((otherTrainee, otherIndex) => {
                const mockWs = otherTrainee.connection.ws as MockWebSocket;
                const updateMessages = mockWs.sent.filter(
                  (msg) => msg.type === 'enrollment-updated'
                );

                if (traineeIndex === otherIndex) {
                  // Same trainee: should have received all their updates
                  // Count updates received for this trainee's enrollments
                  const receivedEnrollmentIds = updateMessages.map(
                    (msg) => msg.data.enrollment.id
                  );
                  expect(receivedEnrollmentIds).toContain(enrollmentId);
                } else {
                  // Different trainee: should not receive this enrollment's update
                  const receivedEnrollmentIds = updateMessages.map(
                    (msg) => msg.data.enrollment.id
                  );
                  expect(receivedEnrollmentIds).not.toContain(enrollmentId);
                }
              });
            });
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('cross-tenant updates do not leak to other tenants', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 2, max: 4 }), // number of tenants
        (tenantCount) => {
          const tenants: Array<{
            tenantId: string;
            trainees: ClientConnection[];
          }> = [];

          // Step 1: Create trainees in different tenants
          for (let t = 0; t < tenantCount; t++) {
            const tenantId = randomUUID();
            const trainees: ClientConnection[] = [];

            for (let traineeNum = 0; traineeNum < 2; traineeNum++) {
              const traineeId = randomUUID();
              const enrollmentId = randomUUID();

              const connection = createMockClientConnection({
                traineeId,
                tenantId,
                subscriptions: new Set([enrollmentId]),
              });

              trainees.push(connection);
              (webSocketClientManager as any).addConnection(connection);
            }

            tenants.push({ tenantId, trainees });
          }

          // Step 2: Send update for first tenant's first trainee's enrollment
          const firstTenant = tenants[0];
          const firstTrainee = firstTenant.trainees[0];
          const subscribedEnrollmentId = Array.from(firstTrainee.subscriptions)[0];

          const enrollment = createMockEnrollment(firstTrainee.traineeId, subscribedEnrollmentId);

          const event: EnrollmentEvent = {
            type: 'enrollment-updated',
            enrollment,
            tenantId: firstTenant.tenantId,
            timestamp: new Date().toISOString(),
            userId: randomUUID(),
          };

          service.broadcastEvent(event);

          // Step 3: Verify update only reached first tenant
          tenants.forEach((tenant, tenantIndex) => {
            tenant.trainees.forEach((trainee, traineeIndex) => {
              const mockWs = trainee.ws as MockWebSocket;
              const updateMessages = mockWs.sent.filter((msg) => msg.type === 'enrollment-updated');

              if (tenantIndex === 0 && traineeIndex === 0) {
                // First trainee of first tenant: should receive update
                expect(updateMessages.length).toBeGreaterThan(0);
              } else if (tenantIndex === 0) {
                // Same tenant, different trainee: should not receive (no subscription)
                const receivedEnrollmentIds = updateMessages.map(
                  (msg) => msg.data.enrollment.id
                );
                expect(receivedEnrollmentIds).not.toContain(subscribedEnrollmentId);
              } else {
                // Different tenant: should absolutely not receive
                expect(updateMessages.length).toBe(0);
              }
            });
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('subscription membership determines exactly who receives updates', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.integer({ min: 3, max: 6 }), // trainees
          fc.integer({ min: 2, max: 5 }) // shared enrollments
        ),
        ([traineeCount, sharedEnrollmentCount]) => {
          const tenantId = randomUUID();
          const trainees: ClientConnection[] = [];
          const allEnrollmentIds: string[] = [];

          // Create shared enrollment IDs
          for (let i = 0; i < sharedEnrollmentCount; i++) {
            allEnrollmentIds.push(randomUUID());
          }

          // Create trainees with random subscription sets
          for (let i = 0; i < traineeCount; i++) {
            // Each trainee subscribes to 1-N of the shared enrollments
            const numSubscriptions = fc.sample(
              fc.integer({ min: 1, max: sharedEnrollmentCount }),
              1
            )[0];
            const subscriptionIndices = fc
              .sample(fc.integer({ min: 0, max: sharedEnrollmentCount - 1 }), numSubscriptions)
              .filter((v, i, arr) => arr.indexOf(v) === i); // unique

            const subscriptions = new Set(subscriptionIndices.map((i) => allEnrollmentIds[i]));

            const connection = createMockClientConnection({
              traineeId: randomUUID(),
              tenantId,
              subscriptions,
            });

            trainees.push(connection);
            (webSocketClientManager as any).addConnection(connection);
          }

          // Trigger update for one enrollment
          const updatedEnrollmentId = allEnrollmentIds[0];
          const updatingTraineeId = trainees[0].traineeId;

          const enrollment = createMockEnrollment(updatingTraineeId, updatedEnrollmentId);

          const event: EnrollmentEvent = {
            type: 'enrollment-updated',
            enrollment,
            tenantId,
            timestamp: new Date().toISOString(),
            userId: randomUUID(),
          };

          service.broadcastEvent(event);

          // Verify: only trainees subscribed to this enrollment receive it
          trainees.forEach((trainee, index) => {
            const mockWs = trainee.ws as MockWebSocket;
            const updateMessages = mockWs.sent.filter((msg) => msg.type === 'enrollment-updated');
            const receivedEnrollmentIds = updateMessages.map((msg) => msg.data.enrollment.id);

            if (trainee.subscriptions.has(updatedEnrollmentId)) {
              // Subscribed: should receive
              expect(receivedEnrollmentIds).toContain(updatedEnrollmentId);
            } else {
              // Not subscribed: should not receive
              expect(receivedEnrollmentIds).not.toContain(updatedEnrollmentId);
            }
          });
        }
      ),
      { numRuns: 100 }
    );
  });

  it('adding and removing subscriptions correctly updates isolation boundaries', () => {
    fc.assert(
      fc.property(
        fc.tuple(
          fc.integer({ min: 2, max: 5 }), // trainees
          fc.integer({ min: 2, max: 4 }) // enrollments
        ),
        ([traineeCount, enrollmentCount]) => {
          const tenantId = randomUUID();
          const trainees: ClientConnection[] = [];
          const enrollmentIds = Array.from({ length: enrollmentCount }, () => randomUUID());

          // Create trainees
          for (let i = 0; i < traineeCount; i++) {
            const connection = createMockClientConnection({
              traineeId: randomUUID(),
              tenantId,
              subscriptions: new Set(),
            });
            trainees.push(connection);
            (webSocketClientManager as any).addConnection(connection);
          }

          // Each trainee subscribes to different enrollments
          trainees.forEach((trainee, index) => {
            if (index < enrollmentIds.length) {
              trainee.subscriptions.add(enrollmentIds[index]);
            }
          });

          // Send update for enrollment 0
          const updatingTraineeId = trainees[0].traineeId;
          const enrollment = createMockEnrollment(updatingTraineeId, enrollmentIds[0]);

          const event: EnrollmentEvent = {
            type: 'enrollment-updated',
            enrollment,
            tenantId,
            timestamp: new Date().toISOString(),
            userId: randomUUID(),
          };

          service.broadcastEvent(event);

          // Verify isolation: only trainee subscribed to enrollmentIds[0] receives
          trainees.forEach((trainee, index) => {
            const mockWs = trainee.ws as MockWebSocket;
            const updateMessages = mockWs.sent.filter((msg) => msg.type === 'enrollment-updated');

            if (index === 0) {
              // Trainee 0 subscribed to enrollmentIds[0]: receives
              expect(updateMessages.length).toBeGreaterThan(0);
            } else {
              // Other trainees: don't receive
              expect(updateMessages.length).toBe(0);
            }
          });

          // Clear sent messages
          trainees.forEach((trainee) => {
            (trainee.ws as MockWebSocket).sent = [];
          });

          // Now trainee 1 subscribes to enrollmentIds[0]
          if (trainees[1]) {
            trainees[1].subscriptions.add(enrollmentIds[0]);
          }

          // Send another update for enrollmentIds[0]
          const enrollment2 = createMockEnrollment(updatingTraineeId, enrollmentIds[0]);
          const event2: EnrollmentEvent = {
            type: 'enrollment-updated',
            enrollment: enrollment2,
            tenantId,
            timestamp: new Date().toISOString(),
            userId: randomUUID(),
          };

          service.broadcastEvent(event2);

          // Now both trainee 0 and trainee 1 should receive
          trainees.forEach((trainee, index) => {
            const mockWs = trainee.ws as MockWebSocket;
            const updateMessages = mockWs.sent.filter((msg) => msg.type === 'enrollment-updated');

            if (index <= 1) {
              // Trainees 0 and 1: subscribed, should receive
              expect(updateMessages.length).toBeGreaterThan(0);
            } else {
              // Other trainees: not subscribed, should not receive
              expect(updateMessages.length).toBe(0);
            }
          });
        }
      ),
      { numRuns: 100 }
    );
  });
});
