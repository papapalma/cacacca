/**
 * Tests for WebSocket Message Formatter
 *
 * Validates: Requirements 8.1, 8.2, 8.3, 8.4
 *
 * Test scenarios:
 * - Enrollment-updated messages include all required fields
 * - Enrollment-added messages include all required fields
 * - Enrollment-removed messages include all required fields
 * - Timestamp format is ISO8601
 * - Message ID is unique UUID
 * - Invalid enrollment data is rejected
 * - All fields are validated against schema
 */

import {
  formatEnrollmentUpdatedMessage,
  formatEnrollmentAddedMessage,
  formatEnrollmentRemovedMessage,
} from './ws-message-formatter';

/**
 * Helper function to create mock enrollment data
 */
function createMockEnrollment(
  id = '550e8400-e29b-41d4-a716-446655440000',
  traineeId = '550e8400-e29b-41d4-a716-446655440001',
  programId = '550e8400-e29b-41d4-a716-446655440002'
) {
  return {
    id,
    trainee_id: traineeId,
    program_id: programId,
    status: 'active' as const,
    enrollment_date: '2024-01-15T10:00:00.000Z',
    completion_date: null,
    created_at: '2024-01-01T08:00:00.000Z',
    updated_at: '2024-01-15T10:30:00.000Z',
  };
}

/**
 * Helper function to validate ISO8601 timestamp format
 */
function isValidISO8601(timestamp: string): boolean {
  return !isNaN(new Date(timestamp).getTime());
}

/**
 * Helper function to validate UUID format
 */
function isValidUUID(id: string): boolean {
  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
}

describe('WebSocket Message Formatter', () => {
  // ========================================================================
  // Test: Enrollment-Updated Message Formatting
  // ========================================================================

  describe('formatEnrollmentUpdatedMessage', () => {
    it('should format enrollment-updated message with all required fields', () => {
      const enrollment = createMockEnrollment();
      const message = formatEnrollmentUpdatedMessage(enrollment);

      // Validate Requirement 8.1: Message has id, type, data, timestamp
      expect(message.id).toBeDefined();
      expect(message.type).toBe('enrollment-updated');
      expect(message.data).toBeDefined();
      expect(message.timestamp).toBeDefined();

      // Validate Requirement 8.2: data contains complete enrollment object
      expect(message.data.enrollment).toEqual(enrollment);
      expect(message.data.enrollment.id).toBe(enrollment.id);
      expect(message.data.enrollment.trainee_id).toBe(enrollment.trainee_id);
      expect(message.data.enrollment.program_id).toBe(enrollment.program_id);
      expect(message.data.enrollment.status).toBe(enrollment.status);
    });

    it('should generate unique UUID for message ID', () => {
      const enrollment = createMockEnrollment();
      const message1 = formatEnrollmentUpdatedMessage(enrollment);
      const message2 = formatEnrollmentUpdatedMessage(enrollment);

      // Both should have UUIDs
      expect(isValidUUID(message1.id)).toBe(true);
      expect(isValidUUID(message2.id)).toBe(true);

      // UUIDs should be unique (different)
      expect(message1.id).not.toBe(message2.id);
    });

    it('should include ISO8601 timestamp', () => {
      const enrollment = createMockEnrollment();
      const message = formatEnrollmentUpdatedMessage(enrollment);

      // Validate Requirement 8.1: timestamp is ISO8601 format
      expect(isValidISO8601(message.timestamp)).toBe(true);
    });

    it('should include all required enrollment fields in data', () => {
      const enrollment = createMockEnrollment();
      const message = formatEnrollmentUpdatedMessage(enrollment);

      // Validate Requirement 8.2: all required fields present
      const requiredFields = [
        'id',
        'trainee_id',
        'program_id',
        'status',
        'enrollment_date',
        'completion_date',
        'created_at',
        'updated_at',
      ];

      requiredFields.forEach((field) => {
        expect(message.data.enrollment).toHaveProperty(field);
      });
    });

    it('should reject invalid enrollment data', () => {
      const invalidEnrollment = {
        id: 'not-a-uuid',
        trainee_id: '550e8400-e29b-41d4-a716-446655440001',
        program_id: '550e8400-e29b-41d4-a716-446655440002',
        status: 'active',
      };

      expect(() => {
        formatEnrollmentUpdatedMessage(invalidEnrollment);
      }).toThrow();
    });

    it('should reject enrollment with invalid status', () => {
      const enrollment = createMockEnrollment();
      const invalidEnrollment = {
        ...enrollment,
        status: 'invalid_status',
      };

      expect(() => {
        formatEnrollmentUpdatedMessage(invalidEnrollment);
      }).toThrow();
    });

    it('should reject enrollment with missing required fields', () => {
      const incompleteEnrollment = {
        id: 'e1234567-89ab-cdef-0123-456789abcdef',
        // missing trainee_id, program_id, etc.
      };

      expect(() => {
        formatEnrollmentUpdatedMessage(incompleteEnrollment);
      }).toThrow();
    });

    it('should reject enrollment with invalid UUID fields', () => {
      const enrollment = createMockEnrollment();
      const invalidEnrollment = {
        ...enrollment,
        trainee_id: 'not-a-uuid',
      };

      expect(() => {
        formatEnrollmentUpdatedMessage(invalidEnrollment);
      }).toThrow();
    });

    it('should reject enrollment with invalid ISO8601 dates', () => {
      const enrollment = createMockEnrollment();
      const invalidEnrollment = {
        ...enrollment,
        enrollment_date: 'not-a-date',
      };

      expect(() => {
        formatEnrollmentUpdatedMessage(invalidEnrollment);
      }).toThrow();
    });

    it('should preserve enrollment data integrity', () => {
      const enrollment = createMockEnrollment();
      const originalEnrollment = { ...enrollment };

      const message = formatEnrollmentUpdatedMessage(enrollment);

      // Original enrollment should not be modified
      expect(enrollment).toEqual(originalEnrollment);

      // Message should contain exact same data
      expect(message.data.enrollment).toEqual(enrollment);
    });
  });

  // ========================================================================
  // Test: Enrollment-Added Message Formatting
  // ========================================================================

  describe('formatEnrollmentAddedMessage', () => {
    it('should format enrollment-added message with all required fields', () => {
      const enrollment = createMockEnrollment();
      const message = formatEnrollmentAddedMessage(enrollment);

      // Validate Requirement 8.1: Message has id, type, data, timestamp
      expect(message.id).toBeDefined();
      expect(message.type).toBe('enrollment-added');
      expect(message.data).toBeDefined();
      expect(message.timestamp).toBeDefined();

      // Validate Requirement 8.3: data contains complete new enrollment object
      expect(message.data.enrollment).toEqual(enrollment);
    });

    it('should generate unique UUID for message ID', () => {
      const enrollment = createMockEnrollment();
      const message1 = formatEnrollmentAddedMessage(enrollment);
      const message2 = formatEnrollmentAddedMessage(enrollment);

      expect(isValidUUID(message1.id)).toBe(true);
      expect(isValidUUID(message2.id)).toBe(true);
      expect(message1.id).not.toBe(message2.id);
    });

    it('should include ISO8601 timestamp', () => {
      const enrollment = createMockEnrollment();
      const message = formatEnrollmentAddedMessage(enrollment);

      expect(isValidISO8601(message.timestamp)).toBe(true);
    });

    it('should include all required enrollment fields', () => {
      const enrollment = createMockEnrollment();
      const message = formatEnrollmentAddedMessage(enrollment);

      const requiredFields = [
        'id',
        'trainee_id',
        'program_id',
        'status',
        'enrollment_date',
        'completion_date',
        'created_at',
        'updated_at',
      ];

      requiredFields.forEach((field) => {
        expect(message.data.enrollment).toHaveProperty(field);
      });
    });

    it('should reject invalid enrollment data', () => {
      const invalidEnrollment = {
        id: 'invalid',
        trainee_id: 't1234567-89ab-cdef-0123-456789abcdef',
      };

      expect(() => {
        formatEnrollmentAddedMessage(invalidEnrollment);
      }).toThrow();
    });

    it('should handle null completion_date', () => {
      const enrollment = createMockEnrollment();
      enrollment.completion_date = null;

      const message = formatEnrollmentAddedMessage(enrollment);
      expect(message.data.enrollment.completion_date).toBeNull();
    });

    it('should accept valid completion_date', () => {
      const enrollment = createMockEnrollment();
      enrollment.completion_date = '2024-02-15T10:30:00.000Z';

      const message = formatEnrollmentAddedMessage(enrollment);
      expect(message.data.enrollment.completion_date).toBe(
        '2024-02-15T10:30:00.000Z'
      );
    });
  });

  // ========================================================================
  // Test: Enrollment-Removed Message Formatting
  // ========================================================================

  describe('formatEnrollmentRemovedMessage', () => {
    it('should format enrollment-removed message with all required fields', () => {
      const enrollmentId = '550e8400-e29b-41d4-a716-446655440000';
      const enrollment = createMockEnrollment(enrollmentId);
      const message = formatEnrollmentRemovedMessage(enrollmentId, enrollment);

      // Validate Requirement 8.1: Message has id, type, data, timestamp
      expect(message.id).toBeDefined();
      expect(message.type).toBe('enrollment-removed');
      expect(message.data).toBeDefined();
      expect(message.timestamp).toBeDefined();

      // Validate Requirement 8.4: data contains enrollmentId and enrollment object
      expect(message.data.enrollmentId).toBe(enrollmentId);
      expect(message.data.enrollment).toEqual(enrollment);
    });

    it('should generate unique UUID for message ID', () => {
      const enrollmentId = '550e8400-e29b-41d4-a716-446655440000';
      const enrollment = createMockEnrollment(enrollmentId);
      const message1 = formatEnrollmentRemovedMessage(enrollmentId, enrollment);
      const message2 = formatEnrollmentRemovedMessage(enrollmentId, enrollment);

      expect(isValidUUID(message1.id)).toBe(true);
      expect(isValidUUID(message2.id)).toBe(true);
      expect(message1.id).not.toBe(message2.id);
    });

    it('should include ISO8601 timestamp', () => {
      const enrollmentId = '550e8400-e29b-41d4-a716-446655440000';
      const enrollment = createMockEnrollment(enrollmentId);
      const message = formatEnrollmentRemovedMessage(enrollmentId, enrollment);

      expect(isValidISO8601(message.timestamp)).toBe(true);
    });

    it('should include enrollmentId in data', () => {
      const enrollmentId = '550e8400-e29b-41d4-a716-446655440000';
      const enrollment = createMockEnrollment(enrollmentId);
      const message = formatEnrollmentRemovedMessage(enrollmentId, enrollment);

      expect(message.data.enrollmentId).toBe(enrollmentId);
    });

    it('should include complete enrollment object for audit purposes', () => {
      const enrollmentId = '550e8400-e29b-41d4-a716-446655440000';
      const enrollment = createMockEnrollment(enrollmentId);
      const message = formatEnrollmentRemovedMessage(enrollmentId, enrollment);

      const requiredFields = [
        'id',
        'trainee_id',
        'program_id',
        'status',
        'enrollment_date',
        'completion_date',
        'created_at',
        'updated_at',
      ];

      requiredFields.forEach((field) => {
        expect(message.data.enrollment).toHaveProperty(field);
      });
    });

    it('should reject invalid enrollmentId', () => {
      const invalidEnrollmentId = 'not-a-uuid';
      const enrollment = createMockEnrollment();

      expect(() => {
        formatEnrollmentRemovedMessage(invalidEnrollmentId, enrollment);
      }).toThrow();
    });

    it('should reject invalid enrollment data', () => {
      const enrollmentId = 'e1234567-89ab-cdef-0123-456789abcdef';
      const invalidEnrollment = {
        id: 'not-a-uuid',
      };

      expect(() => {
        formatEnrollmentRemovedMessage(enrollmentId, invalidEnrollment);
      }).toThrow();
    });

    it('should handle multiple removal messages with different UUIDs', () => {
      const enrollmentId1 = '550e8400-e29b-41d4-a716-446655440000';
      const enrollmentId2 = '550e8400-e29b-41d4-a716-446655440003';
      const enrollment1 = createMockEnrollment(enrollmentId1);
      const enrollment2 = createMockEnrollment(enrollmentId2);

      const message1 = formatEnrollmentRemovedMessage(enrollmentId1, enrollment1);
      const message2 = formatEnrollmentRemovedMessage(enrollmentId2, enrollment2);

      expect(message1.id).not.toBe(message2.id);
      expect(message1.data.enrollmentId).toBe(enrollmentId1);
      expect(message2.data.enrollmentId).toBe(enrollmentId2);
    });
  });

  // ========================================================================
  // Test: Message Format Consistency
  // ========================================================================

  describe('message format consistency', () => {
    it('should have consistent message structure across all types', () => {
      const enrollment = createMockEnrollment();
      const enrollmentId = enrollment.id;

      const updatedMessage = formatEnrollmentUpdatedMessage(enrollment);
      const addedMessage = formatEnrollmentAddedMessage(enrollment);
      const removedMessage = formatEnrollmentRemovedMessage(
        enrollmentId,
        enrollment
      );

      // All messages should have these properties
      expect(updatedMessage).toHaveProperty('id');
      expect(updatedMessage).toHaveProperty('type');
      expect(updatedMessage).toHaveProperty('data');
      expect(updatedMessage).toHaveProperty('timestamp');

      expect(addedMessage).toHaveProperty('id');
      expect(addedMessage).toHaveProperty('type');
      expect(addedMessage).toHaveProperty('data');
      expect(addedMessage).toHaveProperty('timestamp');

      expect(removedMessage).toHaveProperty('id');
      expect(removedMessage).toHaveProperty('type');
      expect(removedMessage).toHaveProperty('data');
      expect(removedMessage).toHaveProperty('timestamp');
    });

    it('should not include error field in valid messages', () => {
      const enrollment = createMockEnrollment();

      const updatedMessage = formatEnrollmentUpdatedMessage(enrollment);
      const addedMessage = formatEnrollmentAddedMessage(enrollment);
      const removedMessage = formatEnrollmentRemovedMessage(
        enrollment.id,
        enrollment
      );

      // error field should not be present in valid messages
      expect(updatedMessage).not.toHaveProperty('error');
      expect(addedMessage).not.toHaveProperty('error');
      expect(removedMessage).not.toHaveProperty('error');
    });
  });

  // ========================================================================
  // Test: Different Enrollment Statuses
  // ========================================================================

  describe('enrollment status variations', () => {
    const validStatuses = [
      'enrolled',
      'active',
      'completed',
      'dropped',
      'failed',
    ];

    validStatuses.forEach((status) => {
      it(`should accept status "${status}"`, () => {
        const enrollment = createMockEnrollment();
        enrollment.status = status as any;

        const message = formatEnrollmentUpdatedMessage(enrollment);
        expect(message.data.enrollment.status).toBe(status);
      });
    });

    it('should reject invalid status', () => {
      const enrollment = createMockEnrollment();
      enrollment.status = 'invalid_status' as any;

      expect(() => {
        formatEnrollmentUpdatedMessage(enrollment);
      }).toThrow();
    });
  });

  // ========================================================================
  // Test: Timestamp Precision
  // ========================================================================

  describe('timestamp precision', () => {
    it('should include milliseconds in timestamp', () => {
      const enrollment = createMockEnrollment();
      const message = formatEnrollmentUpdatedMessage(enrollment);

      // ISO8601 with milliseconds should have format like 2024-01-15T10:30:45.123Z
      expect(message.timestamp).toMatch(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);
    });

    it('should generate timestamps close to current time', () => {
      const enrollment = createMockEnrollment();
      const beforeTime = Date.now();
      const message = formatEnrollmentUpdatedMessage(enrollment);
      const afterTime = Date.now();

      const messageTime = new Date(message.timestamp).getTime();

      // Timestamp should be between before and after times (within 1 second)
      expect(messageTime).toBeGreaterThanOrEqual(beforeTime - 1000);
      expect(messageTime).toBeLessThanOrEqual(afterTime + 1000);
    });
  });

  // ========================================================================
  // Test: UUID Generation
  // ========================================================================

  describe('UUID generation', () => {
    it('should generate valid UUIDs for message IDs', () => {
      const enrollment = createMockEnrollment();

      const message1 = formatEnrollmentUpdatedMessage(enrollment);
      const message2 = formatEnrollmentAddedMessage(enrollment);
      const message3 = formatEnrollmentRemovedMessage(enrollment.id, enrollment);

      expect(isValidUUID(message1.id)).toBe(true);
      expect(isValidUUID(message2.id)).toBe(true);
      expect(isValidUUID(message3.id)).toBe(true);
    });

    it('should generate different UUIDs for each message', () => {
      const enrollment = createMockEnrollment();
      const messages: string[] = [];

      // Generate 10 messages
      for (let i = 0; i < 10; i++) {
        const message = formatEnrollmentUpdatedMessage(enrollment);
        messages.push(message.id);
      }

      // All UUIDs should be unique
      const uniqueMessages = new Set(messages);
      expect(uniqueMessages.size).toBe(10);
    });
  });
});
