/**
 * Unit tests for WebSocket Subscription Authorizer
 *
 * Tests authorization checks for WebSocket subscriptions
 * Requirements: 7.4
 */

import {
  isAdminRole,
  isStaffRole,
  authorizeTraineeSubscription,
  authorizeAdminSubscription,
  authorizeSubscription,
  canModifyEnrollments,
  authorizeSubscriptionBatch,
  fetchEnrollment,
  isEnrollmentInUserTenant,
} from '@/lib/websocket-subscription-authorizer';
import type { UserClaims, SubscriptionAuthResult } from '@/lib/websocket-subscription-authorizer';

// Mock the db module
jest.mock('@/lib/db', () => ({
  executeQuery: jest.fn(),
}));

import { executeQuery } from '@/lib/db';

describe('WebSocket Subscription Authorizer', () => {
  const mockExecuteQuery = executeQuery as jest.MockedFunction<typeof executeQuery>;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  // Test data helpers
  const createTraineeClaims = (traineeId: string = 'trainee-123'): UserClaims => ({
    userId: traineeId,
    traineeId,
    tenantId: 'tenant-123',
    role: 'trainee',
  });

  const createAdminClaims = (role: string = 'local_admin'): UserClaims => ({
    userId: 'admin-456',
    traineeId: 'admin-456', // For staff/admin, traineeId often equals userId
    tenantId: 'tenant-123',
    role,
  });

  const createMockEnrollment = (
    id: string = 'enrollment-789',
    traineeId: string = 'trainee-123'
  ) => ({
    id,
    trainee_id: traineeId,
    program_id: 'program-456',
    status: 'active',
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  });

  // ========== isAdminRole Tests ==========

  describe('isAdminRole', () => {
    it('should identify super_admin as admin', () => {
      expect(isAdminRole('super_admin')).toBe(true);
    });

    it('should identify local_admin as admin', () => {
      expect(isAdminRole('local_admin')).toBe(true);
    });

    it('should identify staff_training_coordinator as admin', () => {
      expect(isAdminRole('staff_training_coordinator')).toBe(true);
    });

    it('should not identify trainee as admin', () => {
      expect(isAdminRole('trainee')).toBe(false);
    });

    it('should not identify staff_inventory_manager as admin', () => {
      expect(isAdminRole('staff_inventory_manager')).toBe(false);
    });

    it('should not identify unknown role as admin', () => {
      expect(isAdminRole('unknown_role')).toBe(false);
    });
  });

  // ========== isStaffRole Tests ==========

  describe('isStaffRole', () => {
    it('should identify super_admin as staff', () => {
      expect(isStaffRole('super_admin')).toBe(true);
    });

    it('should identify local_admin as staff', () => {
      expect(isStaffRole('local_admin')).toBe(true);
    });

    it('should identify staff_training_coordinator as staff', () => {
      expect(isStaffRole('staff_training_coordinator')).toBe(true);
    });

    it('should identify staff_inventory_manager as staff', () => {
      expect(isStaffRole('staff_inventory_manager')).toBe(true);
    });

    it('should not identify trainee as staff', () => {
      expect(isStaffRole('trainee')).toBe(false);
    });
  });

  // ========== fetchEnrollment Tests ==========

  describe('fetchEnrollment', () => {
    it('should return enrollment when found', async () => {
      const mockEnrollment = createMockEnrollment();
      mockExecuteQuery.mockResolvedValueOnce([mockEnrollment]);

      const result = await fetchEnrollment('enrollment-789');
      expect(result).toEqual(mockEnrollment);
    });

    it('should return null when enrollment not found', async () => {
      mockExecuteQuery.mockResolvedValueOnce([]);

      const result = await fetchEnrollment('non-existent');
      expect(result).toBeNull();
    });

    it('should query with correct enrollment ID', async () => {
      mockExecuteQuery.mockResolvedValueOnce([createMockEnrollment()]);

      await fetchEnrollment('enrollment-789');
      expect(mockExecuteQuery).toHaveBeenCalledWith(
        expect.stringContaining('enrollments'),
        ['enrollment-789']
      );
    });

    it('should handle database errors gracefully', async () => {
      mockExecuteQuery.mockRejectedValueOnce(new Error('DB Error'));

      const result = await fetchEnrollment('enrollment-789');
      expect(result).toBeNull();
    });
  });

  // ========== isEnrollmentInUserTenant Tests ==========

  describe('isEnrollmentInUserTenant', () => {
    it('should return true when enrollment is in user tenant', async () => {
      mockExecuteQuery.mockResolvedValueOnce([{ id: 'enrollment-789' }]);

      const result = await isEnrollmentInUserTenant('enrollment-789', 'tenant-123');
      expect(result).toBe(true);
    });

    it('should return false when enrollment is not in user tenant', async () => {
      mockExecuteQuery.mockResolvedValueOnce([]);

      const result = await isEnrollmentInUserTenant('enrollment-789', 'tenant-123');
      expect(result).toBe(false);
    });

    it('should query with correct enrollment and tenant IDs', async () => {
      mockExecuteQuery.mockResolvedValueOnce([{ id: 'enrollment-789' }]);

      await isEnrollmentInUserTenant('enrollment-789', 'tenant-123');
      expect(mockExecuteQuery).toHaveBeenCalledWith(
        expect.stringContaining('enrollments'),
        ['enrollment-789', 'tenant-123']
      );
    });

    it('should handle database errors gracefully', async () => {
      mockExecuteQuery.mockRejectedValueOnce(new Error('DB Error'));

      const result = await isEnrollmentInUserTenant('enrollment-789', 'tenant-123');
      expect(result).toBe(false);
    });
  });

  // ========== authorizeTraineeSubscription Tests ==========

  describe('authorizeTraineeSubscription', () => {
    it('should allow trainee to subscribe to own enrollment (Req 7.4)', async () => {
      const traineeId = 'trainee-123';
      const enrollment = createMockEnrollment('enrollment-789', traineeId);
      const claims = createTraineeClaims(traineeId);

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]); // isEnrollmentInUserTenant

      const result = await authorizeTraineeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(true);
      expect(result.error).toBeUndefined();
      expect(result.enrollment).toEqual(enrollment);
    });

    it('should reject trainee subscribing to other trainee enrollment (Req 7.4)', async () => {
      const myTraineeId = 'trainee-123';
      const otherTraineeId = 'trainee-456';
      const enrollment = createMockEnrollment('enrollment-789', otherTraineeId);
      const claims = createTraineeClaims(myTraineeId);

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]); // isEnrollmentInUserTenant

      const result = await authorizeTraineeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(false);
      expect(result.error).toContain('Trainees can only subscribe to their own enrollments');
    });

    it('should reject when enrollment not found', async () => {
      const claims = createTraineeClaims();

      mockExecuteQuery.mockResolvedValueOnce([]); // fetchEnrollment returns empty

      const result = await authorizeTraineeSubscription('non-existent', claims);
      expect(result.authorized).toBe(false);
      expect(result.error).toContain('Enrollment not found');
    });

    it('should reject when enrollment in different tenant', async () => {
      const enrollment = createMockEnrollment();
      const claims = createTraineeClaims();

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([]); // isEnrollmentInUserTenant returns empty

      const result = await authorizeTraineeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(false);
      expect(result.error).toContain('Enrollment belongs to different tenant');
    });
  });

  // ========== authorizeAdminSubscription Tests ==========

  describe('authorizeAdminSubscription', () => {
    it('should allow admin to subscribe to tenant enrollments (Req 7.4)', async () => {
      const enrollment = createMockEnrollment();
      const claims = createAdminClaims('local_admin');

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]); // isEnrollmentInUserTenant

      const result = await authorizeAdminSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(true);
      expect(result.error).toBeUndefined();
      expect(result.enrollment).toEqual(enrollment);
    });

    it('should allow staff_training_coordinator to subscribe to tenant enrollments', async () => {
      const enrollment = createMockEnrollment();
      const claims = createAdminClaims('staff_training_coordinator');

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]); // isEnrollmentInUserTenant

      const result = await authorizeAdminSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(true);
    });

    it('should reject when enrollment not found', async () => {
      const claims = createAdminClaims();

      mockExecuteQuery.mockResolvedValueOnce([]); // fetchEnrollment

      const result = await authorizeAdminSubscription('non-existent', claims);
      expect(result.authorized).toBe(false);
      expect(result.error).toContain('Enrollment not found');
    });

    it('should reject when enrollment in different tenant', async () => {
      const enrollment = createMockEnrollment();
      const claims = createAdminClaims();

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([]); // isEnrollmentInUserTenant

      const result = await authorizeAdminSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(false);
      expect(result.error).toContain('Enrollment belongs to different tenant');
    });
  });

  // ========== authorizeSubscription Tests ==========

  describe('authorizeSubscription', () => {
    it('should authorize trainee to own enrollment', async () => {
      const traineeId = 'trainee-123';
      const enrollment = createMockEnrollment('enrollment-789', traineeId);
      const claims = createTraineeClaims(traineeId);

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]); // isEnrollmentInUserTenant

      const result = await authorizeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(true);
    });

    it('should authorize admin to tenant enrollment', async () => {
      const enrollment = createMockEnrollment();
      const claims = createAdminClaims('local_admin');

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment]) // fetchEnrollment
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]); // isEnrollmentInUserTenant

      const result = await authorizeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(true);
    });

    it('should reject unauthorized role', async () => {
      const claims: UserClaims = {
        userId: 'user-123',
        traineeId: 'user-123',
        tenantId: 'tenant-123',
        role: 'unknown_role',
      };

      const result = await authorizeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(false);
      expect(result.error).toContain('not authorized to subscribe to enrollments');
    });

    it('should reject missing enrollment ID', async () => {
      const claims = createTraineeClaims();

      const result = await authorizeSubscription('', claims);
      expect(result.authorized).toBe(false);
    });

    it('should reject missing user claims', async () => {
      const result = await authorizeSubscription('enrollment-789', null as any);
      expect(result.authorized).toBe(false);
    });

    it('should reject missing tenant ID in claims', async () => {
      const claims: UserClaims = {
        userId: 'trainee-123',
        traineeId: 'trainee-123',
        tenantId: '',
        role: 'trainee',
      };

      const result = await authorizeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(false);
      expect(result.error).toContain('tenant ID');
    });
  });

  // ========== canModifyEnrollments Tests ==========

  describe('canModifyEnrollments', () => {
    it('should allow super_admin to modify enrollments', () => {
      const claims = createAdminClaims('super_admin');
      expect(canModifyEnrollments(claims)).toBe(true);
    });

    it('should allow local_admin to modify enrollments', () => {
      const claims = createAdminClaims('local_admin');
      expect(canModifyEnrollments(claims)).toBe(true);
    });

    it('should allow staff_training_coordinator to modify enrollments', () => {
      const claims = createAdminClaims('staff_training_coordinator');
      expect(canModifyEnrollments(claims)).toBe(true);
    });

    it('should reject trainee from modifying enrollments', () => {
      const claims = createTraineeClaims();
      expect(canModifyEnrollments(claims)).toBe(false);
    });

    it('should reject staff_inventory_manager from modifying enrollments', () => {
      const claims: UserClaims = {
        userId: 'staff-123',
        traineeId: 'staff-123',
        tenantId: 'tenant-123',
        role: 'staff_inventory_manager',
      };
      expect(canModifyEnrollments(claims)).toBe(false);
    });
  });

  // ========== authorizeSubscriptionBatch Tests ==========

  describe('authorizeSubscriptionBatch', () => {
    it('should authorize batch of trainee subscriptions', async () => {
      const traineeId = 'trainee-123';
      const claims = createTraineeClaims(traineeId);

      const enrollment1 = createMockEnrollment('enrollment-1', traineeId);
      const enrollment2 = createMockEnrollment('enrollment-2', traineeId);

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment1])
        .mockResolvedValueOnce([{ id: 'enrollment-1' }])
        .mockResolvedValueOnce([enrollment2])
        .mockResolvedValueOnce([{ id: 'enrollment-2' }]);

      const results = await authorizeSubscriptionBatch(['enrollment-1', 'enrollment-2'], claims);

      expect(results.get('enrollment-1')?.authorized).toBe(true);
      expect(results.get('enrollment-2')?.authorized).toBe(true);
    });

    it('should handle mixed authorized/unauthorized batch', async () => {
      const traineeId = 'trainee-123';
      const otherTraineeId = 'trainee-456';
      const claims = createTraineeClaims(traineeId);

      const enrollment1 = createMockEnrollment('enrollment-1', traineeId);
      const enrollment2 = createMockEnrollment('enrollment-2', otherTraineeId);

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment1])
        .mockResolvedValueOnce([{ id: 'enrollment-1' }])
        .mockResolvedValueOnce([enrollment2])
        .mockResolvedValueOnce([{ id: 'enrollment-2' }]);

      const results = await authorizeSubscriptionBatch(['enrollment-1', 'enrollment-2'], claims);

      expect(results.get('enrollment-1')?.authorized).toBe(true);
      expect(results.get('enrollment-2')?.authorized).toBe(false);
    });

    it('should return map with all enrollment IDs', async () => {
      const claims = createTraineeClaims();

      mockExecuteQuery
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const results = await authorizeSubscriptionBatch(
        ['enrollment-1', 'enrollment-2', 'enrollment-3'],
        claims
      );

      expect(results.size).toBe(3);
      expect(results.has('enrollment-1')).toBe(true);
      expect(results.has('enrollment-2')).toBe(true);
      expect(results.has('enrollment-3')).toBe(true);
    });

    it('should handle empty batch', async () => {
      const claims = createTraineeClaims();

      const results = await authorizeSubscriptionBatch([], claims);
      expect(results.size).toBe(0);
    });
  });

  // ========== Integration Tests ==========

  describe('Integration - Complete Authorization Flow', () => {
    it('should handle trainee subscription flow', async () => {
      const traineeId = 'trainee-123';
      const enrollment = createMockEnrollment('enrollment-789', traineeId);
      const claims = createTraineeClaims(traineeId);

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment])
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]);

      // Step 1: Check user role
      const isAdmin = isAdminRole(claims.role);
      expect(isAdmin).toBe(false);

      // Step 2: Authorize subscription
      const result = await authorizeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(true);

      // Step 3: Check modify permissions
      const canModify = canModifyEnrollments(claims);
      expect(canModify).toBe(false);
    });

    it('should handle admin subscription and modification flow', async () => {
      const enrollment = createMockEnrollment();
      const claims = createAdminClaims('local_admin');

      mockExecuteQuery
        .mockResolvedValueOnce([enrollment])
        .mockResolvedValueOnce([{ id: 'enrollment-789' }]);

      // Step 1: Check user role
      const isAdmin = isAdminRole(claims.role);
      expect(isAdmin).toBe(true);

      // Step 2: Authorize subscription
      const result = await authorizeSubscription('enrollment-789', claims);
      expect(result.authorized).toBe(true);

      // Step 3: Check modify permissions
      const canModify = canModifyEnrollments(claims);
      expect(canModify).toBe(true);
    });
  });

  // ========== Edge Cases ==========

  describe('Edge Cases', () => {
    it('should handle empty string enrollment ID', async () => {
      const claims = createTraineeClaims();
      const result = await authorizeSubscription('', claims);
      expect(result.authorized).toBe(false);
    });

    it('should handle enrollment ID with special characters', async () => {
      const claims = createTraineeClaims();
      mockExecuteQuery.mockResolvedValueOnce([]);

      const result = await authorizeSubscription('enrollment-!@#$%^&*()', claims);
      expect(result.authorized).toBe(false);
    });

    it('should handle very long enrollment ID', async () => {
      const claims = createTraineeClaims();
      const longId = 'enrollment-' + 'a'.repeat(1000);
      mockExecuteQuery.mockResolvedValueOnce([]);

      const result = await authorizeSubscription(longId, claims);
      expect(result.authorized).toBe(false);
    });

    it('should handle case-sensitive role comparison', () => {
      expect(isAdminRole('LOCAL_ADMIN')).toBe(false); // Should be case-sensitive
      expect(isAdminRole('local_admin')).toBe(true);
    });
  });
});
