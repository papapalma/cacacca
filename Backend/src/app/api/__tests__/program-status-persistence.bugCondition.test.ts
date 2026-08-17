/**
 * Bug Condition Exploration Test - Program Status Field Not Persisted
 *
 * **Validates: Requirements 1.1, 1.2, 1.3, 1.4**
 *
 * **Property 1: Bug Condition** - Program Status Field Not Persisted
 *
 * **CRITICAL**: This test MUST FAIL on unfixed code - failure confirms the bug exists
 * **DO NOT attempt to fix the test or the code when it fails**
 * **NOTE**: This test encodes the expected behavior - it will validate the fix when it passes after implementation
 *
 * **GOAL**: Surface counterexamples that demonstrate the bug - the status field is stripped
 * by Zod validator when present in PUT or PATCH request bodies to /api/programs/{id},
 * preventing it from being persisted to the database.
 *
 * **Bug Condition**:
 * WHEN an admin sends a PUT or PATCH request to /api/programs/{id}
 * WITH a status field in the request body (value: 'active', 'completed', 'upcoming', or 'cancelled')
 * THEN the Zod validator strips the status field from validatedData (because status is not in createProgramSchema)
 * AND the status field is NOT persisted to the database
 * AND a subsequent GET request returns the ORIGINAL status, not the requested status
 *
 * **Expected Behavior** (what the test asserts - will fail on unfixed code):
 * WHEN an admin sends a PUT or PATCH request with a valid status value
 * THEN the status field SHALL be included in the validated data
 * AND the status field SHALL be persisted to the database
 * AND a subsequent GET request SHALL return the updated status value
 *
 * **Expected Test Outcome on UNFIXED code**: FAILURES
 * - Assertions that check for persisted status will fail
 * - Database records will show original status, not requested status
 * - Multiple counterexamples will be surfaced across different status values and request types
 */

import { updateProgramSchema } from '@/utils/validators';

describe('Bug Condition Exploration: Program Status Field Not Persisted', () => {
  /**
   * Test 0.1: Direct validator test - status field should be recognized
   * This test confirms the root cause: Zod validator doesn't recognize status field
   */
  describe('Property 0.1: Zod validator recognition of status field', () => {
    it('SHOULD strip status field from update request data (will FAIL on fixed code)', () => {
      // Arrange: Create an update request with status field
      const updateRequestData = {
        name: 'Updated Program',
        status: 'completed', // This should be stripped by Zod on unfixed code
      };

      // Act: Parse the data through updateProgramSchema
      const validatedData = updateProgramSchema.parse(updateRequestData);

      // Assert: On UNFIXED code, status field will NOT be in validatedData
      // because it's not defined in the schema
      console.log('Validated data:', validatedData);

      // This is the BUG - status field is missing from validated data
      // On UNFIXED code: validatedData will NOT have the status property
      // On FIXED code: validatedData WILL have the status property
      expect(validatedData).toHaveProperty('status');
      console.log(`✗ FAIL EXPECTED: validatedData should have 'status' but it's: ${JSON.stringify(validatedData)}`);
    });

    it('SHOULD include status in validated data for all valid enum values', () => {
      const statusValues = ['active', 'completed', 'upcoming', 'cancelled'];

      for (const statusValue of statusValues) {
        // Arrange
        const updateRequestData = {
          name: 'Test Program',
          status: statusValue,
        };

        // Act
        const validatedData = updateProgramSchema.parse(updateRequestData);

        // Assert: status should be preserved in validatedData
        // On UNFIXED code: This assertion WILL FAIL for all status values
        // because status is not defined in baseProgramSchema
        expect(validatedData).toHaveProperty('status');
        expect(validatedData.status).toBe(statusValue);
        console.log(
          `✗ FAIL EXPECTED: Status '${statusValue}' should be in validatedData but isn't`
        );
      }
    });

    it('SHOULD parse status field combined with other fields', () => {
      // Arrange: Request with multiple fields including status
      const updateRequestData = {
        name: 'Updated Name',
        description: 'Updated Description',
        status: 'active',
        max_trainees: 50,
      };

      // Act
      const validatedData = updateProgramSchema.parse(updateRequestData);

      // Assert: All fields should be in validatedData
      // On UNFIXED code: status field will be STRIPPED, others will persist
      // On FIXED code: all fields including status will persist
      expect(validatedData).toHaveProperty('name', 'Updated Name');
      expect(validatedData).toHaveProperty('description', 'Updated Description');
      expect(validatedData).toHaveProperty('max_trainees', 50);
      expect(validatedData).toHaveProperty('status', 'active'); // This will FAIL on unfixed code

      console.log(`✗ FAIL EXPECTED: Status field should be in validatedData`);
    });
  });

  /**
   * Test 1.1: PUT request with status='completed'
   * Bug Condition: Status field should be persisted but is stripped by validator
   * Expected on UNFIXED code: FAIL - database status remains unchanged
   * Expected on FIXED code: PASS - database status updates to 'completed'
   */
  describe('Property 1.1: Validation of status=completed', () => {
    it('SHOULD include status=completed in validated data (will FAIL on unfixed code)', () => {
      // Arrange: Create a PUT request payload with status
      const putRequestData = {
        status: 'completed',
      };

      // Act: Parse through updateProgramSchema
      const validatedData = updateProgramSchema.parse(putRequestData);

      // Assert: Status should be present in validatedData
      // On UNFIXED code: This will FAIL because status is not in schema
      expect(validatedData).toHaveProperty('status');
      expect(validatedData.status).toBe('completed');
      console.log('✓ Status "completed" preserved in validated data');
    });
  });

  /**
   * Test 1.2: PATCH request with status='cancelled'
   * Bug Condition: Status field in PATCH should be persisted but is stripped by validator
   * Expected on UNFIXED code: FAIL - database status unchanged
   * Expected on FIXED code: PASS - database status updates to 'cancelled'
   */
  describe('Property 1.2: Validation of status=cancelled', () => {
    it('SHOULD include status=cancelled in validated data (will FAIL on unfixed code)', () => {
      // Arrange
      const patchRequestData = {
        status: 'cancelled',
      };

      // Act
      const validatedData = updateProgramSchema.parse(patchRequestData);

      // Assert: Status should be present
      // On UNFIXED code: This assertion WILL FAIL
      expect(validatedData).toHaveProperty('status');
      expect(validatedData.status).toBe('cancelled');
      console.log('✓ Status "cancelled" preserved in validated data');
    });
  });

  /**
   * Test 1.3: PUT request with status and other fields
   * Bug Condition: When status is combined with other fields, status is stripped but other fields persist
   * Expected on UNFIXED code: FAIL - status not in validated data, but name is
   * Expected on FIXED code: PASS - both status and name in validated data
   */
  describe('Property 1.3: Validation with status and other fields combined', () => {
    it('SHOULD preserve both status and name in validated data (will FAIL on unfixed code)', () => {
      // Arrange
      const updateRequestData = {
        name: 'Updated Program Name',
        status: 'active',
      };

      // Act
      const validatedData = updateProgramSchema.parse(updateRequestData);

      // Assert: Both fields should persist
      // Name should be there (existing functionality)
      expect(validatedData).toHaveProperty('name', 'Updated Program Name');
      console.log('✓ Name field preserved');

      // Status should also be there (this fails on unfixed code)
      // On UNFIXED code: This assertion WILL FAIL because status is stripped
      expect(validatedData).toHaveProperty('status', 'active');
      console.log('✓ Status field preserved');
    });

    it('SHOULD preserve explicit status even when other date fields are updated', () => {
      // Arrange: Request with dates and explicit status
      const updateRequestData = {
        start_date: new Date().toISOString(),
        end_date: new Date(Date.now() + 86400000).toISOString(),
        status: 'upcoming',
      };

      // Act
      const validatedData = updateProgramSchema.parse(updateRequestData);

      // Assert: Explicit status should be preserved
      // On UNFIXED code: This assertion WILL FAIL because status is not in schema
      expect(validatedData).toHaveProperty('status', 'upcoming');
      console.log('✓ Explicit status "upcoming" preserved despite date fields');
    });
  });

  /**
   * Test 1.4: All valid status enum values
   * Bug Condition: Zod strips status field for all valid enum values
   * Expected on UNFIXED code: FAIL - all status values fail to validate
   * Expected on FIXED code: PASS - all status values preserved
   */
  describe('Property 1.4: All valid status enum values', () => {
    const statusValues = ['active', 'completed', 'upcoming', 'cancelled'];

    statusValues.forEach((statusValue) => {
      it(`SHOULD preserve status='${statusValue}' in validated data (will FAIL on unfixed code)`, () => {
        // Arrange
        const updateRequestData = {
          name: `Test Program ${statusValue}`,
          status: statusValue,
        };

        // Act
        const validatedData = updateProgramSchema.parse(updateRequestData);

        // Assert
        // On UNFIXED code: This assertion WILL FAIL for all status values
        expect(validatedData).toHaveProperty('status');
        expect(validatedData.status).toBe(statusValue);
        console.log(`✓ Status '${statusValue}' preserved`);
      });
    });

    it('SHOULD accept all valid status enum values (will FAIL on unfixed code)', () => {
      // This test demonstrates that validation doesn't error (field is silently ignored),
      // but the field is not preserved - which is the bug

      for (const statusValue of statusValues) {
        // Arrange
        const updateRequestData = {
          name: `Program ${statusValue}`,
          status: statusValue,
        };

        // Act
        const validatedData = updateProgramSchema.parse(updateRequestData);

        // Assert: Field should be preserved
        // On UNFIXED code: WILL FAIL - status property missing
        expect(validatedData).toHaveProperty('status', statusValue);
        console.log(`Status '${statusValue}': Correctly preserved in validation`);
      }
    });
  });
});

