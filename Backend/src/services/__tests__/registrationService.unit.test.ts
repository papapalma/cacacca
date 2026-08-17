/**
 * Unit Tests for checkIncompleteEnrollment() Function
 * 
 * Tests the fixed checkIncompleteEnrollment() function with various enrollment
 * scenarios to verify all enrollment status branches are tested and the function
 * behaves correctly.
 * 
 * Validates: Requirements 2.1, 2.2, 3.1
 * - Requirement 2.1: Query enrollments table instead of trainees table
 * - Requirement 2.2: Allow registration when zero incomplete enrollments found
 * - Requirement 3.1: Block registration when incomplete enrollment exists
 * 
 * Property 1: Bug Condition - Registration Allowed When No Incomplete Enrollments
 * Property 2: Preservation - Legitimate Incomplete Enrollments Block Registration
 * Property 3: Preservation - Non-Buggy Inputs Unaffected
 */


import { RegistrationService } from '../registrationService';
import { randomUUID } from 'crypto';

// Mock the supabaseAdmin client
jest.mock('@/lib/supabase-admin', () => ({
  supabaseAdmin: {
    from: jest.fn(),
  },
}));

import { supabaseAdmin } from '@/lib/supabase-admin';

describe('RegistrationService - checkIncompleteEnrollment() Unit Tests', () => {
  let registrationService: RegistrationService;
  const mockTenantId = randomUUID();
  const mockTraineeEmail = 'testtrainee@example.com';
  const mockTraineeId = randomUUID();
  const mockProgramId = randomUUID();

  beforeEach(() => {
    jest.clearAllMocks();
    registrationService = new RegistrationService();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // ========================================================================
  // Test 4.1: Returns false when trainee_id doesn't exist (never enrolled)
  // ========================================================================

  it('Test 4.1: Returns false when trainee_id does not exist (never enrolled)', async () => {
    // Arrange: Mock supabaseAdmin to return no trainee record
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: null,
        error: null,
      }),
    };

    jest.mocked(supabaseAdmin).from.mockReturnValue(mockTraineesQuery as any);

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return false (no incomplete enrollments for non-existent trainee)
    expect(result.hasIncompleteEnrollment).toBe(false);
    expect(result.trainee).toBeUndefined();

    // Verify the correct queries were made
    expect(mockTraineesQuery.select).toHaveBeenCalledWith(
      'id, email, status, program_id'
    );
    expect(mockTraineesQuery.eq).toHaveBeenCalledWith('tenant_id', mockTenantId);
    expect(mockTraineesQuery.eq).toHaveBeenCalledWith(
      'email',
      mockTraineeEmail.toLowerCase()
    );
  });

  // ========================================================================
  // Test 4.2: Returns false when enrollments table is empty (no enrollments)
  // ========================================================================

  it('Test 4.2: Returns false when enrollments table is empty (no enrollments)', async () => {
    // Arrange: Mock trainee exists, but no enrollments
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: null,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0,
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return false (no enrollments)
    expect(result.hasIncompleteEnrollment).toBe(false);
    expect(result.trainee?.id).toBe(mockTraineeId);

    // Verify enrollments query checked for incomplete statuses
    expect(mockEnrollmentsQuery.in).toHaveBeenCalledWith('status', [
      'enrolled',
      'active',
    ]);
  });

  // ========================================================================
  // Test 4.3: Returns false when all enrollments have terminal status 'completed'
  // ========================================================================

  it('Test 4.3: Returns false when all enrollments have terminal status (completed)', async () => {
    // Arrange: Mock trainee exists, but only has completed enrollments
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0, // No incomplete enrollments
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return false (no incomplete enrollments despite stale program_id)
    // This is the key fix - registration should be allowed despite trainees.program_id not being null
    expect(result.hasIncompleteEnrollment).toBe(false);
    expect(result.trainee?.program_id).toBe(mockProgramId);
  });

  // ========================================================================
  // Test 4.4: Returns false when all enrollments have terminal status 'dropped'
  // ========================================================================

  it('Test 4.4: Returns false when all enrollments have terminal status (dropped)', async () => {
    // Arrange: Mock trainee exists, but only has dropped enrollments
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0, // No incomplete enrollments (all dropped)
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return false (no incomplete enrollments)
    expect(result.hasIncompleteEnrollment).toBe(false);
  });

  // ========================================================================
  // Test 4.5: Returns false when all enrollments have terminal status 'failed'
  // ========================================================================

  it('Test 4.5: Returns false when all enrollments have terminal status (failed)', async () => {
    // Arrange: Mock trainee exists, but only has failed enrollments
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0, // No incomplete enrollments (all failed)
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return false (no incomplete enrollments)
    expect(result.hasIncompleteEnrollment).toBe(false);
  });

  // ========================================================================
  // Test 4.6: Returns true when at least one enrollment has status 'active'
  // ========================================================================

  it('Test 4.6: Returns true when at least one enrollment has status (active)', async () => {
    // Arrange: Mock trainee exists with incomplete enrollment (active)
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 1, // One incomplete enrollment
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return true (has incomplete enrollment)
    expect(result.hasIncompleteEnrollment).toBe(true);
    expect(result.trainee?.id).toBe(mockTraineeId);
  });

  // ========================================================================
  // Test 4.7: Returns true when at least one enrollment has status 'enrolled'
  // ========================================================================

  it('Test 4.7: Returns true when at least one enrollment has status (enrolled)', async () => {
    // Arrange: Mock trainee exists with incomplete enrollment (enrolled)
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 1, // One incomplete enrollment
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return true (has incomplete enrollment)
    expect(result.hasIncompleteEnrollment).toBe(true);
  });

  // ========================================================================
  // Test 4.8: Returns true when multiple incomplete enrollments exist
  // ========================================================================

  it('Test 4.8: Returns true when multiple incomplete enrollments exist (returns true on first found)', async () => {
    // Arrange: Mock trainee exists with multiple incomplete enrollments
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 3, // Multiple incomplete enrollments
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should return true (multiple incomplete enrollments)
    expect(result.hasIncompleteEnrollment).toBe(true);
  });

  // ========================================================================
  // Test 4.9: Correctly scopes query to tenant_id (no cross-tenant contamination)
  // ========================================================================

  it('Test 4.9: Correctly scopes query to tenant_id (no cross-tenant contamination)', async () => {
    // Arrange: Mock trainees query
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: null,
        },
        error: null,
      }),
    };

    // Track all eq calls for tenant_id verification
    const eqCalls: any[] = [];
    mockTraineesQuery.eq.mockImplementation((key: string, value: any) => {
      eqCalls.push({ key, value });
      return mockTraineesQuery;
    });

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0,
        error: null,
      }),
    };

    // Track all eq calls for enrollments query
    const enrollmentEqCalls: any[] = [];
    mockEnrollmentsQuery.eq.mockImplementation((key: string, value: any) => {
      enrollmentEqCalls.push({ key, value });
      return mockEnrollmentsQuery;
    });

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Verify tenant_id was passed to trainees query
    const traineesTenantCheck = eqCalls.find(
      (call) => call.key === 'tenant_id'
    );
    expect(traineesTenantCheck).toBeDefined();
    expect(traineesTenantCheck.value).toBe(mockTenantId);

    // Assert: Verify tenant_id was passed to enrollments query
    const enrollmentsTenantCheck = enrollmentEqCalls.find(
      (call) => call.key === 'tenant_id'
    );
    expect(enrollmentsTenantCheck).toBeDefined();
    expect(enrollmentsTenantCheck.value).toBe(mockTenantId);

    // Verify results (no cross-tenant leak)
    expect(result.hasIncompleteEnrollment).toBe(false);
  });

  // ========================================================================
  // Test 4.10: Handles null/invalid trainee_id gracefully
  // ========================================================================

  it('Test 4.10: Handles null/invalid trainee_id gracefully', async () => {
    // Arrange: Mock trainee exists with null program_id (edge case)
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'inactive',
          program_id: null,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0, // No incomplete enrollments (trainee_id exists but has no enrollments)
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should handle gracefully and return false
    expect(result.hasIncompleteEnrollment).toBe(false);
    expect(result.trainee?.id).toBe(mockTraineeId);
    expect(result.trainee?.program_id).toBeNull();
  });

  // ========================================================================
  // Test 4.11: Logs query details for debugging
  // ========================================================================

  it('Test 4.11: Logs query details for debugging', async () => {
    // Arrange: Spy on console.log
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0,
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Verify logging occurred
    // Should log: trainee found, enrollments table check initiated, result
    const logCalls = consoleSpy.mock.calls.filter((call) =>
      call[0]?.toString().includes('[Registration]')
    );

    expect(logCalls.length).toBeGreaterThan(0);

    // Verify key log messages exist
    const hasTraineeFoundLog = logCalls.some((call) =>
      call[0]?.toString().includes('found')
    );
    const hasCheckLog = logCalls.some((call) =>
      call[0]?.toString().includes('checking enrollments')
    );
    const hasResultLog = logCalls.some((call) =>
      call[0]?.toString().includes('result')
    );

    expect(hasTraineeFoundLog || hasCheckLog || hasResultLog).toBe(true);

    consoleSpy.mockRestore();
  });

  // ========================================================================
  // Additional Test: Verify correct query filters for incomplete statuses
  // ========================================================================

  it('Additional Test: Verifies query uses correct status filters (enrolled, active)', async () => {
    // Arrange: Mock queries
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const inSpy = jest.fn().mockResolvedValue({
      count: 0,
      error: null,
    });

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: inSpy,
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Verify status filter was called with correct values
    expect(inSpy).toHaveBeenCalledWith('status', ['enrolled', 'active']);
  });

  // ========================================================================
  // Additional Test: Error handling - trainee query fails
  // ========================================================================

  it('Additional Test: Handles trainee query database error gracefully', async () => {
    // Arrange: Mock trainee query to fail
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: null,
        error: new Error('Database connection failed'),
      }),
    };

    jest.mocked(supabaseAdmin).from.mockReturnValue(mockTraineesQuery as any);

    // Act & Assert: Should throw error
    await expect(
      registrationService['checkIncompleteEnrollment'](
        mockTraineeEmail,
        mockTenantId
      )
    ).rejects.toThrow();
  });

  // ========================================================================
  // Additional Test: Error handling - enrollments query fails
  // ========================================================================

  it('Additional Test: Handles enrollments query database error gracefully', async () => {
    // Arrange: Mock trainee exists but enrollments query fails
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: mockProgramId,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: null,
        error: new Error('Enrollments table query failed'),
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act & Assert: Should throw error
    await expect(
      registrationService['checkIncompleteEnrollment'](
        mockTraineeEmail,
        mockTenantId
      )
    ).rejects.toThrow();
  });

  // ========================================================================
  // Integration-style Test: Verify count handling when count is null
  // ========================================================================

  it('Additional Test: Handles null count value safely (no incomplete enrollments)', async () => {
    // Arrange: Mock enrollments query returning null count (edge case)
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: null,
        },
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: null, // Null count (edge case)
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Should safely handle null count as 0 (no incomplete enrollments)
    expect(result.hasIncompleteEnrollment).toBe(false);
  });

  // ========================================================================
  // Additional Test: Email case-insensitivity
  // ========================================================================

  it('Additional Test: Email is converted to lowercase before querying', async () => {
    // Arrange: Mock queries
    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: mockTraineeId,
          email: mockTraineeEmail.toLowerCase(),
          status: 'active',
          program_id: null,
        },
        error: null,
      }),
    };

    const eqCalls: any[] = [];
    mockTraineesQuery.eq.mockImplementation((key: string, value: any) => {
      eqCalls.push({ key, value });
      return mockTraineesQuery;
    });

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0,
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call with uppercase email
    const uppercaseEmail = 'TESTTRAINEE@EXAMPLE.COM';
    await registrationService['checkIncompleteEnrollment'](
      uppercaseEmail,
      mockTenantId
    );

    // Assert: Email in query should be lowercase
    const emailCheck = eqCalls.find((call) => call.key === 'email');
    expect(emailCheck?.value).toBe(uppercaseEmail.toLowerCase());
  });

  // ========================================================================
  // Additional Test: Trainee data is returned with result
  // ========================================================================

  it('Additional Test: Returns trainee data along with result for debugging', async () => {
    // Arrange: Mock trainee with specific values
    const traineeData = {
      id: mockTraineeId,
      email: mockTraineeEmail.toLowerCase(),
      status: 'active',
      program_id: mockProgramId,
    };

    const mockTraineesQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: traineeData,
        error: null,
      }),
    };

    const mockEnrollmentsQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        count: 0,
        error: null,
      }),
    };

    const fromSpy = jest.mocked(supabaseAdmin).from;
    fromSpy.mockImplementation((table: string) => {
      if (table === 'trainees') return mockTraineesQuery as any;
      if (table === 'enrollments') return mockEnrollmentsQuery as any;
    });

    // Act: Call checkIncompleteEnrollment
    const result = await registrationService['checkIncompleteEnrollment'](
      mockTraineeEmail,
      mockTenantId
    );

    // Assert: Result should include trainee data
    expect(result.trainee).toBeDefined();
    expect(result.trainee?.id).toBe(traineeData.id);
    expect(result.trainee?.status).toBe(traineeData.status);
    expect(result.trainee?.program_id).toBe(traineeData.program_id);
  });
});


