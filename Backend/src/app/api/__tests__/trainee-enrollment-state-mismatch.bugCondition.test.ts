/**
 * Bug Condition Exploration Test - Trainee Enrollment State Mismatch
 *
 * **Validates: Requirements 2.1, 2.2**
 *
 * **Property 1: Bug Condition** - Stale Program ID Blocks Registration Incorrectly
 *
 * **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
 * **DO NOT attempt to fix the test or the code when it fails**
 * **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
 *
 * **GOAL**: Surface counterexamples that demonstrate the bug exists when trainees have:
 * - status='active' or 'inactive' with non-null program_id in trainees table
 * - BUT zero incomplete (status IN ('enrolled', 'active')) enrollments in enrollments table
 *
 * **Bug Condition (C)**:
 * WHEN a trainee's record in the trainees table has status 'active'/'inactive' with non-null program_id
 * AND the enrollments table contains zero incomplete enrollments for that trainee
 * THEN the registration service incorrectly blocks new program registration with 409 Conflict
 *
 * **Expected Behavior** (what the test asserts - will fail on unfixed code):
 * WHEN a trainee attempts to enroll in a new program
 * AND the enrollments table shows zero incomplete enrollments
 * THEN the system SHALL ALLOW the registration (return 200/201)
 * REGARDLESS of the trainees.status or trainees.program_id values
 *
 * **Expected Test Outcome on UNFIXED code**: FAILURES
 * - Registration blocked with 409 Conflict response status
 * - Conflict message: "You are already enrolled in an incomplete program"
 * - Confirms that registrationService queries trainees table instead of enrollments table
 *
 * **Test Cases**:
 * 1. Stale Program ID After Completion - trainees.program_id points to completed enrollment
 * 2. Stale Program ID After Dropout - trainees.program_id points to dropped enrollment  
 * 3. Orphaned Program Reference - trainees.program_id references deleted/non-existent program
 * 4. Mixed Enrollment History - multiple terminal enrollments, no incomplete ones
 */

import { NextRequest } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase-admin';
import { generateToken } from '@/lib/auth/jwt';
import { POST } from '../registrations/route';

describe('Bug Condition Exploration: Trainee Enrollment State Mismatch', () => {
  // Increase timeout for database operations
  jest.setTimeout(60000);

  let TEST_TENANT_ID = 'a1111111-1111-1111-1111-111111111111';
  const TEST_PROGRAMS: { id: string; name: string }[] = [];
  const TEST_TRAINEES: { id: string; email: string; traineeUserId: string }[] = [];

  /**
   * Helper: Create a test program
   */
  async function createTestProgram(name: string): Promise<string> {
    const startDate = new Date().toISOString().split('T')[0];
    const endDate = new Date(new Date().getTime() + 28 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    const { data: program, error } = await supabaseAdmin
      .from('programs')
      .insert({
        tenant_id: TEST_TENANT_ID,
        name: name,
        description: 'Test program for bug condition exploration',
        status: 'active',
        duration_weeks: 4,
        start_date: startDate,
        end_date: endDate,
        max_trainees: 50,
      })
      .select('id')
      .single();

    if (error) throw new Error(`Failed to create test program: ${error.message}`);
    TEST_PROGRAMS.push({ id: program.id, name });
    return program.id;
  }

  /**
   * Helper: Create a test trainee user account
   */
  async function createTestTrainee(email: string): Promise<{ traineeId: string; userId: string }> {
    // For testing, we don't need to create an actual auth user
    // Just create the trainee record with null user_id
    const testUserId = 'test-user-' + Date.now();

    // Create trainee record with all required fields
    const { data: trainee, error: traineeError } = await supabaseAdmin
      .from('trainees')
      .insert({
        tenant_id: TEST_TENANT_ID,
        user_id: null,  // Don't link to auth user for this test
        email: email.toLowerCase(),
        first_name: 'Test',
        last_name: 'Trainee',
        phone: '+1234567890',
        sex: 'Male',
        birth_date: '2000-01-01',
        status: 'inactive',
        enrollment_date: new Date().toISOString().split('T')[0],
        qr_code: `qr_${Date.now()}_${Math.random()}`,
        // Initially null - will be set by test cases
        program_id: null,
      })
      .select('id')
      .single();

    if (traineeError) throw new Error(`Failed to create trainee: ${traineeError.message}`);

    TEST_TRAINEES.push({ id: trainee.id, email, traineeUserId: testUserId });
    return { traineeId: trainee.id, userId: testUserId };
  }

  /**
   * Helper: Create an enrollment record with specified status
   */
  async function createEnrollment(
    traineeId: string,
    programId: string,
    status: 'enrolled' | 'active' | 'completed' | 'dropped' | 'failed'
  ): Promise<string> {
    const { data: enrollment, error } = await supabaseAdmin
      .from('enrollments')
      .insert({
        tenant_id: TEST_TENANT_ID,
        trainee_id: traineeId,
        program_id: programId,
        status,
        enrollment_date: new Date().toISOString().split('T')[0],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select('id')
      .single();

    if (error) throw new Error(`Failed to create enrollment: ${error.message}`);
    return enrollment.id;
  }

  /**
   * Helper: Create an authenticated NextRequest for trainee registration
   */
  function createRegistrationRequest(
    userId: string,
    email: string,
    newProgramId: string,
    method: string = 'POST'
  ): NextRequest {
    // For test purposes, we'll create a mock token using the test user ID
    const token = 'test-token-' + userId;

    const requestBody = {
      email,
      program_id: newProgramId,
      tenant_id: TEST_TENANT_ID,
      first_name: 'Test',
      last_name: 'Trainee',
      password: 'TestPassword123!',
      isExistingTrainee: true,  // Mark as existing trainee
      username: email,
      phone: '+1234567890',
      sex: 'Male',
      birth_date: '2000-01-01',
      birth_place: 'Test Place',
      civil_status: 'Single',
      province: 'Test Province',
      municipality: 'Test Municipality',
      barangay: 'Test Barangay',
      street: 'Test Street',
      educational_attainment: 'College',
      classification: 'Unemployed',
      employment_status: 'Unemployed',
    };

    const req = new NextRequest('http://localhost:3001/api/registrations', {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(requestBody),
    });

    return req;
  }

  /**
   * Helper: Submit a registration and return the response status
   */
  async function submitRegistration(
    userId: string,
    email: string,
    newProgramId: string
  ): Promise<{ status: number; body: any }> {
    const request = createRegistrationRequest(userId, email, newProgramId);
    const response = await POST(request);
    const body = await response.json();
    return { status: response.status, body };
  }

  /**
   * Cleanup: Delete all test data
   */
  async function cleanup() {
    // Delete enrollments
    await supabaseAdmin
      .from('enrollments')
      .delete()
      .eq('tenant_id', TEST_TENANT_ID);

    // Delete trainees
    await supabaseAdmin
      .from('trainees')
      .delete()
      .eq('tenant_id', TEST_TENANT_ID);

    // Delete programs
    await supabaseAdmin
      .from('programs')
      .delete()
      .eq('tenant_id', TEST_TENANT_ID);
  }

  beforeAll(async () => {
    // Find or create a test tenant
    const { data: existingTenants, error: queryError } = await supabaseAdmin
      .from('tenants')
      .select('id')
      .eq('status', 'active')
      .limit(1);

    if (existingTenants && existingTenants.length > 0) {
      TEST_TENANT_ID = existingTenants[0].id;
      console.log('[Test Setup] Using existing tenant ID:', TEST_TENANT_ID);
    } else {
      // Create a new test tenant with unique name
      const tenantName = `Test Tenant Enrollment ${Date.now()}`;
      const { data: newTenant, error: insertError } = await supabaseAdmin
        .from('tenants')
        .insert({
          name: tenantName,
          contact_email: 'test@example.com',
        })
        .select('id')
        .single();

      if (insertError || !newTenant) {
        throw new Error(`Failed to create test tenant: ${insertError?.message}`);
      }

      TEST_TENANT_ID = newTenant.id;
      console.log('[Test Setup] Created new test tenant ID:', TEST_TENANT_ID);
    }
  });

  afterAll(async () => {
    await cleanup();
  });

  /**
   * Bug Case 1: Stale Program ID After Completion
   *
   * Scenario:
   * - Trainee previously completed program 1 (enrollment status='completed')
   * - trainees.program_id still points to program 1 and status='active'
   * - Trainee attempts to register for program 2
   *
   * Expected (FIXED): Registration ALLOWED (200 OK) - zero incomplete enrollments
   * Actual (UNFIXED): Registration BLOCKED (409 Conflict) - queries trainees table
   */
  describe('Case 1: Stale Program ID After Completion', () => {
    it('SHOULD allow registration when trainee has completed previous program but stale program_id exists (will FAIL on unfixed code with 409 Conflict)', async () => {
      jest.setTimeout(45000);
      // Arrange: Setup bug condition
      const program1 = await createTestProgram('Program 1 - Completed');
      const program2 = await createTestProgram('Program 2 - New');
      const { traineeId, userId } = await createTestTrainee(`trainee-case1-${Date.now()}@test.com`);
      const email = `trainee-case1-${Date.now()}@test.com`;

      // Create completed enrollment in program 1
      await createEnrollment(traineeId, program1, 'completed');

      // Set trainee to active status with stale program_id
      await supabaseAdmin
        .from('trainees')
        .update({ status: 'active', program_id: program1 })
        .eq('id', traineeId);

      // Act: Trainee attempts to register for program 2
      const { status, body } = await submitRegistration(userId, email, program2);

      // Assert: Expected behavior (200/201 OK)
      // On UNFIXED code: This will FAIL - response status will be 409 Conflict
      // On FIXED code: This will PASS - response status will be 200/201
      expect([200, 201]).toContain(status);
      expect(body.success).toBe(true);

      // Verify no conflict error message
      expect(body.message || '').not.toContain('already enrolled');
      expect(body.error || '').not.toContain('Conflict');

      console.log(`✓ Case 1 FIXED: Trainee with completed enrollment in program 1 can register for program 2`);
    });
  });

  /**
   * Bug Case 2: Stale Program ID After Dropout
   *
   * Scenario:
   * - Trainee dropped program 1 (enrollment status='dropped')
   * - trainees.program_id still points to program 1 and status='active'
   * - Trainee attempts to register for program 3
   *
   * Expected (FIXED): Registration ALLOWED (200 OK) - zero incomplete enrollments
   * Actual (UNFIXED): Registration BLOCKED (409 Conflict) - queries trainees table
   */
  describe('Case 2: Stale Program ID After Dropout', () => {
    it('SHOULD allow registration when trainee has dropped previous program but stale program_id exists (will FAIL on unfixed code with 409 Conflict)', async () => {
      jest.setTimeout(45000);
      // Arrange: Setup bug condition
      const program1 = await createTestProgram('Program 1 - Dropped');
      const program3 = await createTestProgram('Program 3 - New');
      const { traineeId, userId } = await createTestTrainee(`trainee-case2-${Date.now()}@test.com`);
      const email = `trainee-case2-${Date.now()}@test.com`;

      // Create dropped enrollment in program 1
      await createEnrollment(traineeId, program1, 'dropped');

      // Set trainee to active status with stale program_id
      await supabaseAdmin
        .from('trainees')
        .update({ status: 'active', program_id: program1 })
        .eq('id', traineeId);

      // Act: Trainee attempts to register for program 3
      const { status, body } = await submitRegistration(userId, email, program3);

      // Assert: Expected behavior (200/201 OK)
      // On UNFIXED code: This will FAIL - response status will be 409 Conflict
      // On FIXED code: This will PASS - response status will be 200/201
      expect([200, 201]).toContain(status);
      expect(body.success).toBe(true);

      console.log(`✓ Case 2 FIXED: Trainee with dropped enrollment in program 1 can register for program 3`);
    });
  });

  /**
   * Bug Case 3: Orphaned Program Reference
   *
   * Scenario:
   * - Trainee's program_id=999 (references non-existent/deleted program)
   * - No matching enrollment record in enrollments table
   * - Trainee attempts to register for program 4
   *
   * Expected (FIXED): Registration ALLOWED (200 OK) - zero incomplete enrollments
   * Actual (UNFIXED): Registration BLOCKED (409 Conflict) - queries trainees table
   */
  describe('Case 3: Orphaned Program Reference', () => {
    it('SHOULD allow registration when trainee has orphaned program_id reference (will FAIL on unfixed code with 409 Conflict)', async () => {
      jest.setTimeout(45000);
      // Arrange: Setup bug condition
      const program4 = await createTestProgram('Program 4 - New');
      const { traineeId, userId } = await createTestTrainee(`trainee-case3-${Date.now()}@test.com`);
      const email = `trainee-case3-${Date.now()}@test.com`;

      // Set trainee with orphaned program_id (points to non-existent program)
      const orphanedProgramId = '00000000-0000-0000-0000-000000000999';
      await supabaseAdmin
        .from('trainees')
        .update({ status: 'active', program_id: orphanedProgramId })
        .eq('id', traineeId);

      // Verify no enrollment record exists for this trainee
      const { data: enrollments } = await supabaseAdmin
        .from('enrollments')
        .select('id')
        .eq('trainee_id', traineeId);
      expect(enrollments?.length).toBe(0);

      // Act: Trainee attempts to register for program 4
      const { status, body } = await submitRegistration(userId, email, program4);

      // Assert: Expected behavior (200/201 OK)
      // On UNFIXED code: This will FAIL - response status will be 409 Conflict
      // On FIXED code: This will PASS - response status will be 200/201
      expect([200, 201]).toContain(status);
      expect(body.success).toBe(true);

      console.log(`✓ Case 3 FIXED: Trainee with orphaned program_id can register for program 4`);
    });
  });

  /**
   * Bug Case 4: Mixed Enrollment History (Multiple Terminal Enrollments)
   *
   * Scenario:
   * - Trainee has multiple completed/dropped enrollments (all terminal status)
   * - trainees.program_id points to one of these completed programs
   * - No incomplete enrollments exist
   * - Trainee attempts to register for program 5
   *
   * Expected (FIXED): Registration ALLOWED (200 OK) - zero incomplete enrollments
   * Actual (UNFIXED): Registration BLOCKED (409 Conflict) - queries trainees table
   */
  describe('Case 4: Mixed Enrollment History (Multiple Terminal Enrollments)', () => {
    it('SHOULD allow registration when trainee has only terminal enrollments (will FAIL on unfixed code with 409 Conflict)', async () => {
      jest.setTimeout(45000);
      // Arrange: Setup bug condition with multiple enrollments
      const prog1 = await createTestProgram('Program A - History');
      const prog2 = await createTestProgram('Program B - History');
      const prog5 = await createTestProgram('Program 5 - New');
      const { traineeId, userId } = await createTestTrainee(`trainee-case4-${Date.now()}@test.com`);
      const email = `trainee-case4-${Date.now()}@test.com`;

      // Create multiple terminal enrollments
      await createEnrollment(traineeId, prog1, 'completed');
      await createEnrollment(traineeId, prog2, 'dropped');

      // Set trainee to active with program_id pointing to one of the completed ones
      await supabaseAdmin
        .from('trainees')
        .update({ status: 'active', program_id: prog1 })
        .eq('id', traineeId);

      // Verify all enrollments are terminal (no incomplete ones)
      const { data: allEnrollments } = await supabaseAdmin
        .from('enrollments')
        .select('status')
        .eq('trainee_id', traineeId);
      const incompleteCount = allEnrollments?.filter((e: any) => ['enrolled', 'active'].includes(e.status)).length || 0;
      expect(incompleteCount).toBe(0);

      // Act: Trainee attempts to register for program 5
      const { status, body } = await submitRegistration(userId, email, prog5);

      // Assert: Expected behavior (200/201 OK)
      // On UNFIXED code: This will FAIL - response status will be 409 Conflict
      // On FIXED code: This will PASS - response status will be 200/201
      expect([200, 201]).toContain(status);
      expect(body.success).toBe(true);

      console.log(`✓ Case 4 FIXED: Trainee with mixed terminal enrollment history can register for program 5`);
    });
  });

  /**
   * Preservation Case: Legitimate Incomplete Enrollment Still Blocks
   *
   * Verify that the fix doesn't break the normal blocking behavior:
   * When a trainee HAS an incomplete enrollment, registration should still be blocked.
   *
   * This ensures we're fixing the right thing and not just removing all blocking logic.
   */
  describe('Preservation: Legitimate Incomplete Enrollment Still Blocks', () => {
    it('SHOULD still block registration when trainee has incomplete enrollment in enrollments table (preservation check)', async () => {
      jest.setTimeout(45000);
      // Arrange: Setup legitimate blocking scenario
      const progA = await createTestProgram('Program A - Active');
      const progB = await createTestProgram('Program B - Attempt');
      const { traineeId, userId } = await createTestTrainee(`trainee-preservation-${Date.now()}@test.com`);
      const email = `trainee-preservation-${Date.now()}@test.com`;

      // Create incomplete enrollment with status='active'
      await createEnrollment(traineeId, progA, 'active');

      // Set trainee to active with matching program_id
      await supabaseAdmin
        .from('trainees')
        .update({ status: 'active', program_id: progA })
        .eq('id', traineeId);

      // Act: Trainee attempts to register for program B
      const { status, body } = await submitRegistration(userId, email, progB);

      // Assert: Should still be blocked with 409 (this is correct behavior - MUST preserve)
      expect(status).toBe(409);
      expect(body.success).toBe(false);
      expect((body.message || body.error || '').toLowerCase()).toContain('already enrolled');

      console.log(`✓ Preservation PASSED: Legitimate incomplete enrollment still blocks registration`);
    });
  });
});
