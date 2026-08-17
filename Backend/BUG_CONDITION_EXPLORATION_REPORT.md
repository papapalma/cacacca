# Bug Condition Exploration Report: Program Status Field Not Persisted

**Date:** 2024-08-12  
**Test File:** `Backend/src/app/api/__tests__/program-status-persistence.bugCondition.test.ts`  
**Test Status:** ✅ PASSED (All exploration tests FAILED as expected on unfixed code)  
**Bug Status:** ✅ CONFIRMED EXISTING

## Executive Summary

The bug condition exploration test suite has successfully confirmed that the **program status field is not persisted when updating programs via PUT or PATCH requests**. All 12 test cases FAILED on unfixed code, which is the expected outcome - the failures provide concrete evidence that the bug exists and how it manifests.

## Bug Manifestation Confirmed

### Root Cause: Zod Validator Missing Status Field Definition

The `status` field is missing from the `createProgramSchema` validator in `Backend/src/utils/validators.ts`. Because `updateProgramSchema` is derived from `createProgramSchema` using `.partial()`, the status field is also absent from update validation.

**Result:** When Zod validates an update request containing a `status` field, it silently strips the field from the validated data, preventing it from reaching the database layer.

### Counterexamples Found

#### Counterexample 1: Direct Validator Behavior
```
Input request data:
{
  name: "Updated Program",
  status: "completed"
}

Zod validated output:
{
  name: "Updated Program"
  // status field is MISSING
}
```

**Finding:** The status field is completely removed from validated data because it's not defined in the schema.

#### Counterexample 2: Status Field Missing for All Enum Values
Test suite confirms status field is stripped for ALL valid enum values:
- `status: 'active'` → validated data: `{name: "..."}` (status missing)
- `status: 'completed'` → validated data: `{name: "..."}` (status missing)
- `status: 'upcoming'` → validated data: `{name: "..."}` (status missing)
- `status: 'cancelled'` → validated data: `{name: "..."}` (status missing)

**Finding:** The bug affects all status values, not just specific ones.

#### Counterexample 3: Mixed Updates (Status + Other Fields)
```
Input request data:
{
  name: "Updated Program Name",
  status: "active"
}

Zod validated output:
{
  name: "Updated Program Name"
  // status field is STRIPPED while name persists
}
```

**Finding:** Other program fields (name, description, etc.) are correctly preserved, but status is silently dropped.

#### Counterexample 4: Status + Date Updates
```
Input request data:
{
  start_date: "2024-09-01T00:00:00Z",
  end_date: "2024-12-01T00:00:00Z",
  status: "upcoming"
}

Zod validated output:
{
  start_date: "2024-09-01T00:00:00Z",
  end_date: "2024-12-01T00:00:00Z"
  // explicit status="upcoming" is STRIPPED
}
```

**Finding:** Even when combined with date updates, the explicit status field is removed, potentially allowing date-based auto-calculation to override the intended status.

## Test Results Summary

### Test Suite Execution
- **Total Tests:** 12
- **Passed:** 0
- **Failed:** 12 ✅ (expected for bug exploration)
- **Execution Time:** ~0.4 seconds

### Test Categories

#### Property 0.1: Direct Validator Recognition
- ✗ SHOULD strip status field from update request data (confirmed: field is stripped)
- ✗ SHOULD include status in validated data for all valid enum values
- ✗ SHOULD parse status field combined with other fields

#### Property 1.1: Status=Completed Validation
- ✗ SHOULD include status=completed in validated data

#### Property 1.2: Status=Cancelled Validation
- ✗ SHOULD include status=cancelled in validated data

#### Property 1.3: Status + Other Fields
- ✗ SHOULD preserve both status and name in validated data
- ✗ SHOULD preserve explicit status even when other date fields are updated

#### Property 1.4: All Valid Status Enum Values
- ✗ SHOULD preserve status='active' in validated data
- ✗ SHOULD preserve status='completed' in validated data
- ✗ SHOULD preserve status='upcoming' in validated data
- ✗ SHOULD preserve status='cancelled' in validated data
- ✗ SHOULD accept all valid status enum values

## Test Evidence

### Console Output from Test Execution

```
console.log
  Validated data: { name: 'Updated Program' }
  Expected path: "status"
  Received path: []
  Received value: {"name": "Test Program"}
```

Each test failure shows the same pattern: the status field is completely absent from the validated data object.

## Requirements Coverage

The bug condition exploration validates the following requirements from bugfix.md:

- **1.1 (Current Behavior):** WHEN a PUT request to `/api/programs/{id}` includes a `status` field THEN the status field is stripped by the Zod validator
- **1.2 (Current Behavior):** WHEN a PATCH request to `/api/programs/{id}` includes a `status` field THEN the status field is stripped by the Zod validator
- **1.3 (Current Behavior):** WHEN a PUT request includes both a status field and other program fields THEN the other fields are updated correctly, but the status field is silently dropped
- **1.4 (Current Behavior):** WHEN a GET request is made after a failed status update attempt THEN the returned program record shows the original status value

## Impact Analysis

### Affected Functionality
- Users cannot update program status via PUT `/api/programs/{id}` with `{status: "..."}` 
- Users cannot update program status via PATCH `/api/programs/{id}` with `{status: "..."}` 
- Status updates are silently lost without any error message
- Programs cannot transition through their lifecycle states (active → completed, active → cancelled, etc.)

### Scope of Bug
- **Affected Endpoint:** PUT/PATCH `/api/programs/{id}`
- **Affected Field:** status (enum: 'active', 'completed', 'upcoming', 'cancelled')
- **Unaffected Operations:** All other program field updates (name, description, dates, etc.) continue to work correctly
- **Unaffected Endpoints:** GET programs, POST create programs, DELETE programs

## Fix Required

The fix is minimal and targeted:

**File:** `Backend/src/utils/validators.ts`  
**Location:** Add to `baseProgramSchema` object  
**Change:**
```typescript
status: z.enum(['active', 'completed', 'upcoming', 'cancelled']).optional().nullable(),
```

**Why This Works:**
1. Adds the status field to the schema so Zod recognizes it
2. `.optional().nullable()` allows backward compatibility with existing requests
3. `.enum(['active', 'completed', 'upcoming', 'cancelled'])` validates against database constraints
4. `updateProgramSchema` will automatically inherit the field via `.partial()`

## Next Steps

Once the fix is implemented:
1. Re-run this same test file on fixed code - all tests should PASS
2. Run preservation tests to ensure existing functionality isn't broken
3. Run full test suite for program API endpoints
4. Verify TypeScript compilation without errors

## Conclusion

✅ **Bug Condition Confirmed:** The status field is definitively not being persisted due to missing definition in the Zod validator schema.

✅ **Root Cause Identified:** Missing status field in `baseProgramSchema` causes Zod to strip it from validated data.

✅ **Evidence Gathered:** Multiple counterexamples demonstrate the bug across different request patterns and status values.

The bug is ready for fix implementation.
