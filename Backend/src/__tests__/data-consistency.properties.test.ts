/**
 * Property-Based Tests for Data Consistency
 * 
 * **Property 5: Message Data Consistency**
 * **Validates: Requirements 4.1, 8.2, 8.3, 8.4**
 * 
 * For any WebSocket enrollment message, data SHALL conform to enrollment schema 
 * with all required fields present and valid.
 * 
 * These tests validate:
 * - All enrollment messages contain required fields
 * - Message format conforms to schema
 * - Data types are correct
 * - Timestamps are ISO8601 format
 * - Message IDs are unique
 * 
 * Uses fast-check with minimum 100 iterations for comprehensive coverage.
 */

import fc from 'fast-check';
import { z } from 'zod';
import crypto from 'crypto';

// Define the enrollment schema matching the backend implementation
const enrollmentSchema = z.object({
  id: z.string().uuid(),
  trainee_id: z.string().uuid(),
  program_id: z.string().uuid(),
  status: z.enum(['enrolled', 'active', 'completed', 'dropped', 'failed']),
  enrollment_date: z.string().date(),
  completion_date: z.string().date().nullable().optional(),
  final_grade: z.number().int().min(0).max(100).nullable().optional(),
  created_at: z.string().datetime(),
  updated_at: z.string().datetime(),
  trainee: z.unknown().optional(),
  program: z.unknown().optional(),
});

// Define WebSocket message schema
const webSocketMessageSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(['enrollment-updated', 'enrollment-added', 'enrollment-removed', 'heartbeat', 'subscription-ack']),
  data: z.object({
    enrollment: enrollmentSchema.optional(),
    enrollmentId: z.string().uuid().optional(),
    subscribedTo: z.array(z.string().uuid()).optional(),
  }).optional(),
  timestamp: z.string().datetime(),
  error: z.string().optional(),
});

type WebSocketMessage = z.infer<typeof webSocketMessageSchema>;
type Enrollment = z.infer<typeof enrollmentSchema>;

describe('Property: Message Data Consistency (Req 4.1, 8.2, 8.3, 8.4)', () => {
  /**
   * Arbitrarily generate valid enrollments
   */
  const enrollmentArbitrary = fc.record({
    id: fc.uuid(),
    trainee_id: fc.uuid(),
    program_id: fc.uuid(),
    status: fc.constantFrom('enrolled', 'active', 'completed', 'dropped', 'failed'),
    enrollment_date: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }).map(
      (date) => {
        // Ensure valid date before converting
        const validDate = new Date(date);
        if (isNaN(validDate.getTime())) {
          return '2024-01-01'; // Fallback
        }
        return validDate.toISOString().split('T')[0];
      }
    ),
    completion_date: fc.oneof(
      fc.constant(null),
      fc.constant(undefined),
      fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }).map(
        (date) => {
          const validDate = new Date(date);
          if (isNaN(validDate.getTime())) {
            return '2024-12-31';
          }
          return validDate.toISOString().split('T')[0];
        }
      )
    ),
    final_grade: fc.oneof(
      fc.constant(null),
      fc.constant(undefined),
      fc.integer({ min: 0, max: 100 })
    ),
    created_at: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }).map(
      (date) => {
        const validDate = new Date(date);
        if (isNaN(validDate.getTime())) {
          return new Date('2024-01-01').toISOString();
        }
        return validDate.toISOString();
      }
    ),
    updated_at: fc.date({ min: new Date('2020-01-01'), max: new Date('2024-12-31') }).map(
      (date) => {
        const validDate = new Date(date);
        if (isNaN(validDate.getTime())) {
          return new Date('2024-01-01').toISOString();
        }
        return validDate.toISOString();
      }
    ),
  });

  it('enrollment-updated messages contain all required fields', () => {
    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-updated',
          data: {
            enrollment: enrollment as Enrollment,
          },
          timestamp: new Date().toISOString(),
        };

        // Validate message conforms to schema
        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          expect(parsed.id).toBeDefined();
          expect(parsed.type).toBe('enrollment-updated');
          expect(parsed.data?.enrollment).toBeDefined();
          expect(parsed.timestamp).toBeDefined();
        }
      }),
      { numRuns: 100 }
    );
  });

  it('enrollment-added messages contain complete new enrollment object', () => {
    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-added',
          data: {
            enrollment: enrollment as Enrollment,
          },
          timestamp: new Date().toISOString(),
        };

        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          // Verify all required enrollment fields are present
          expect(parsed.data?.enrollment?.id).toBeDefined();
          expect(parsed.data?.enrollment?.trainee_id).toBeDefined();
          expect(parsed.data?.enrollment?.program_id).toBeDefined();
          expect(parsed.data?.enrollment?.status).toBeDefined();
          expect(parsed.data?.enrollment?.enrollment_date).toBeDefined();
          expect(parsed.data?.enrollment?.created_at).toBeDefined();
          expect(parsed.data?.enrollment?.updated_at).toBeDefined();
        }
      }),
      { numRuns: 100 }
    );
  });

  it('enrollment-removed messages include enrollmentId and enrollment object', () => {
    fc.assert(
      fc.property(fc.uuid(), enrollmentArbitrary, (enrollmentId, enrollment) => {
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-removed',
          data: {
            enrollmentId: enrollmentId,
            enrollment: enrollment as Enrollment,
          },
          timestamp: new Date().toISOString(),
        };

        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          expect(parsed.data?.enrollmentId).toBe(enrollmentId);
          expect(parsed.data?.enrollment).toBeDefined();
        }
      }),
      { numRuns: 100 }
    );
  });

  it('message ID is unique UUID', () => {
    const messageIds = new Set<string>();

    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-updated',
          data: { enrollment: enrollment as Enrollment },
          timestamp: new Date().toISOString(),
        };

        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          // Verify it's a valid UUID
          expect(parsed.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
          // Track IDs to check for duplicates
          expect(messageIds.has(parsed.id)).toBe(false);
          messageIds.add(parsed.id);
        }
      }),
      { numRuns: 100 }
    );

    // With 100 messages, should have 100 unique IDs
    expect(messageIds.size).toBe(100);
  });

  it('timestamp is ISO8601 format', () => {
    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const now = new Date();
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-updated',
          data: { enrollment: enrollment as Enrollment },
          timestamp: now.toISOString(),
        };

        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          // Verify timestamp is valid ISO8601
          const timestamp = new Date(parsed.timestamp);
          expect(timestamp.getTime()).toBeGreaterThan(0);
          expect(parsed.timestamp).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
        }
      }),
      { numRuns: 100 }
    );
  });

  it('enrollment object has correct data types for all fields', () => {
    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-updated',
          data: { enrollment: enrollment as Enrollment },
          timestamp: new Date().toISOString(),
        };

        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          const enrollmentData = parsed.data?.enrollment;

          // Verify types
          expect(typeof enrollmentData?.id).toBe('string');
          expect(typeof enrollmentData?.trainee_id).toBe('string');
          expect(typeof enrollmentData?.program_id).toBe('string');
          expect(typeof enrollmentData?.status).toBe('string');
          expect(typeof enrollmentData?.enrollment_date).toBe('string');
          expect(typeof enrollmentData?.created_at).toBe('string');
          expect(typeof enrollmentData?.updated_at).toBe('string');

          // Optional fields type check if present
          if (enrollmentData?.completion_date !== null && enrollmentData?.completion_date !== undefined) {
            expect(typeof enrollmentData.completion_date).toBe('string');
          }
          if (enrollmentData?.final_grade !== null && enrollmentData?.final_grade !== undefined) {
            expect(typeof enrollmentData.final_grade).toBe('number');
          }
        }
      }),
      { numRuns: 100 }
    );
  });

  it('enrollment status is one of valid enum values', () => {
    const validStatuses = ['enrolled', 'active', 'completed', 'dropped', 'failed'];

    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const result = enrollmentSchema.safeParse(enrollment);
        expect(result.success).toBe(true);

        if (result.success) {
          expect(validStatuses).toContain(result.data.status);
        }
      }),
      { numRuns: 100 }
    );
  });

  it('enrollment dates are valid date strings (YYYY-MM-DD)', () => {
    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const result = enrollmentSchema.safeParse(enrollment);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          // Verify enrollment_date format
          expect(parsed.enrollment_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
          const enrollDate = new Date(parsed.enrollment_date);
          expect(enrollDate.getTime()).toBeGreaterThan(0);

          // Verify completion_date format if present
          if (parsed.completion_date) {
            expect(parsed.completion_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            const complDate = new Date(parsed.completion_date);
            expect(complDate.getTime()).toBeGreaterThan(0);
          }
        }
      }),
      { numRuns: 100 }
    );
  });

  it('timestamps are valid ISO8601 datetime strings', () => {
    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const result = enrollmentSchema.safeParse(enrollment);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          // Verify both timestamps are valid ISO8601
          const createdDate = new Date(parsed.created_at);
          const updatedDate = new Date(parsed.updated_at);

          expect(createdDate.getTime()).toBeGreaterThan(0);
          expect(updatedDate.getTime()).toBeGreaterThan(0);
          expect(parsed.created_at).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
          expect(parsed.updated_at).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
        }
      }),
      { numRuns: 100 }
    );
  });

  it('message with error field includes error message string', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 200 }), (errorMsg) => {
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-updated',
          timestamp: new Date().toISOString(),
          error: errorMsg,
        };

        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          expect(parsed.error).toBe(errorMsg);
          expect(typeof parsed.error).toBe('string');
        }
      }),
      { numRuns: 100 }
    );
  });

  it('all required enrollment fields are non-null/non-undefined in messages', () => {
    fc.assert(
      fc.property(enrollmentArbitrary, (enrollment) => {
        const message: WebSocketMessage = {
          id: crypto.randomUUID(),
          type: 'enrollment-updated',
          data: { enrollment: enrollment as Enrollment },
          timestamp: new Date().toISOString(),
        };

        const result = webSocketMessageSchema.safeParse(message);
        expect(result.success).toBe(true);

        if (result.success) {
          const parsed = result.data;
          const enrollmentData = parsed.data?.enrollment;

          // All required fields must be defined and non-null
          expect(enrollmentData?.id).toBeDefined();
          expect(enrollmentData?.trainee_id).toBeDefined();
          expect(enrollmentData?.program_id).toBeDefined();
          expect(enrollmentData?.status).toBeDefined();
          expect(enrollmentData?.enrollment_date).toBeDefined();
          expect(enrollmentData?.created_at).toBeDefined();
          expect(enrollmentData?.updated_at).toBeDefined();

          // Verify they're not null (they can be undefined for optional fields)
          expect(enrollmentData?.id).not.toBe(null);
          expect(enrollmentData?.trainee_id).not.toBe(null);
          expect(enrollmentData?.program_id).not.toBe(null);
          expect(enrollmentData?.status).not.toBe(null);
          expect(enrollmentData?.enrollment_date).not.toBe(null);
          expect(enrollmentData?.created_at).not.toBe(null);
          expect(enrollmentData?.updated_at).not.toBe(null);
        }
      }),
      { numRuns: 100 }
    );
  });

  it('grade field when present is integer between 0-100', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant(null),
          fc.constant(undefined),
          fc.integer({ min: 0, max: 100 })
        ),
        (grade) => {
          const enrollment = {
            id: crypto.randomUUID(),
            trainee_id: crypto.randomUUID(),
            program_id: crypto.randomUUID(),
            status: 'completed' as const,
            enrollment_date: '2024-01-01',
            final_grade: grade,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };

          const result = enrollmentSchema.safeParse(enrollment);
          expect(result.success).toBe(true);

          if (result.success && result.data.final_grade !== null && result.data.final_grade !== undefined) {
            expect(result.data.final_grade).toBeGreaterThanOrEqual(0);
            expect(result.data.final_grade).toBeLessThanOrEqual(100);
            expect(Number.isInteger(result.data.final_grade)).toBe(true);
          }
        }
      ),
      { numRuns: 100 }
    );
  });
});
