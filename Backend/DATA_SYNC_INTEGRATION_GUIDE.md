# Data Sync Integration Guide

## Overview

The `DataSyncService` provides utility functions to progressively clean up stale `trainees.program_id` values that can cause false-positive enrollment conflicts. This guide explains how and where to integrate the sync function into your application.

## Quick Start

```typescript
import { dataSyncService } from '@/services/dataSync';

// Sync a single trainee after enrollment operations
const result = await dataSyncService.syncTraineeProgramId(traineeId, tenantId);

if (result.updated) {
  console.log(`Updated trainee program_id: ${result.oldProgramId} → ${result.newProgramId}`);
}
```

## Integration Points

### 1. After Creating New Enrollments

**File**: `Backend/src/services/enrollmentService.ts` (or wherever enrollments are created)

**When**: After successfully creating a new enrollment record

**Why**: Ensures the trainee's `program_id` is updated to reflect the new enrollment

**Example**:
```typescript
async createEnrollment(enrollmentData: CreateEnrollmentInput): Promise<Enrollment> {
  // Create the enrollment
  const enrollment = await db.create<Enrollment>('enrollments', enrollmentData);
  
  // Sync the trainee's program_id to keep data consistent
  await dataSyncService.syncTraineeProgramId(enrollment.trainee_id, enrollmentData.tenant_id);
  
  return enrollment;
}
```

### 2. After Updating Enrollment Status (Complete/Drop/Fail)

**File**: Where enrollment status is updated (typically in an update/enrollment handler)

**When**: After marking an enrollment as 'completed', 'dropped', or 'failed'

**Why**: Clears stale `program_id` if all enrollments become terminal, or updates it to point to a remaining active enrollment

**Example**:
```typescript
async updateEnrollmentStatus(enrollmentId: string, newStatus: string): Promise<Enrollment> {
  const enrollment = await db.findById<Enrollment>('enrollments', enrollmentId);
  
  // Update the enrollment status
  const updated = await db.update<Enrollment>('enrollments', enrollmentId, {
    status: newStatus,
  });
  
  // Sync to clean up stale program_id
  if (enrollment) {
    await dataSyncService.syncTraineeProgramId(enrollment.trainee_id, enrollment.tenant_id);
  }
  
  return updated;
}
```

### 3. Optional: Periodic Background Sync Job

**File**: Create a new route or scheduled job handler

**When**: Run periodically (e.g., nightly via a cron job or scheduled task)

**Why**: Proactively clean up any stale data that may have accumulated

**Example - API Endpoint**:
```typescript
// Backend/src/app/api/admin/data-sync/route.ts
import { dataSyncService } from '@/services/dataSync';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { tenantId, dryRun = false } = await request.json();
    
    const result = await dataSyncService.syncAllTraineeProgramIds(tenantId, {
      dryRun,
      onProgress: (current, total) => {
        console.log(`Progress: ${current}/${total}`);
      },
    });
    
    return NextResponse.json(result, { status: 200 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message },
      { status: 500 }
    );
  }
}
```

**Example - CLI Command** (if using a CLI tool):
```typescript
// Example for Node CLI or scheduled task runner
import { dataSyncService } from '@/services/dataSync';

async function syncAllTenants() {
  const tenants = await getTenants(); // Get all tenant IDs
  
  for (const tenant of tenants) {
    console.log(`Syncing tenant: ${tenant.id}`);
    const result = await dataSyncService.syncAllTraineeProgramIds(tenant.id);
    console.log(`  Synced: ${result.synced}, Skipped: ${result.skipped}, Errors: ${result.errors.length}`);
  }
}
```

## API Reference

### `syncTraineeProgramId(traineeId: string, tenantId: string)`

Synchronizes a single trainee's `program_id` based on the enrollments table state.

**Parameters**:
- `traineeId` (string): The ID of the trainee to sync
- `tenantId` (string): The tenant ID for scoping and validation

**Returns**:
```typescript
{
  updated: boolean;           // Whether any update was made
  oldProgramId: string | null; // Previous program_id value
  newProgramId: string | null; // New program_id value
  incompleteEnrollmentCount: number; // Number of incomplete enrollments found
}
```

**Throws**:
- `DatabaseError`: If database operations fail

**Example**:
```typescript
const result = await dataSyncService.syncTraineeProgramId('trainee-123', 'tenant-456');
// result = {
//   updated: true,
//   oldProgramId: 'prog-1',
//   newProgramId: 'prog-2',
//   incompleteEnrollmentCount: 1
// }
```

---

### `syncAllTraineeProgramIds(tenantId: string, options?: {...})`

Bulk synchronize `program_id` values for all trainees in a tenant.

**Parameters**:
- `tenantId` (string): The tenant ID to process
- `options` (optional):
  - `dryRun` (boolean): If true, simulate the sync without making changes (default: false)
  - `batchSize` (number): Number of trainees to process in each batch (default: 50)
  - `onProgress` (callback): Function called with (current, total) for progress reporting

**Returns**:
```typescript
{
  totalTrainees: number;
  synced: number;           // Number of trainees updated
  skipped: number;          // Number of trainees not updated (already in sync)
  errors: Array<{           // Individual errors encountered
    traineeId: string;
    error: string;
  }>;
}
```

**Throws**:
- `DatabaseError`: If critical database operation fails

**Example**:
```typescript
const result = await dataSyncService.syncAllTraineeProgramIds('tenant-456', {
  dryRun: true,
  onProgress: (current, total) => {
    console.log(`Progress: ${current}/${total}`);
  },
});
// result = {
//   totalTrainees: 150,
//   synced: 0,
//   skipped: 150,
//   errors: []
// }
```

## Implementation Considerations

### 1. Performance

- Individual sync is O(n) where n is the number of enrollments for a trainee (typically 0-3)
- Bulk sync processes trainees in batches to avoid memory pressure
- Database queries use `count: 'exact'` for accurate count without fetching all data

### 2. Error Handling

- Individual trainee failures in bulk sync don't stop processing
- All errors are collected and returned in the result
- Critical errors (like database connection failure) throw immediately

### 3. Multi-Tenant Safety

- All queries include `tenant_id` filters to prevent cross-tenant data leakage
- Each sync operation is scoped to a single trainee+tenant combination

### 4. Idempotency

- Sync operations are idempotent - running multiple times is safe
- Program ID is only updated if it differs from current value
- No side effects if data is already in sync

## Monitoring and Logging

The `DataSyncService` includes comprehensive logging with the `[DataSync]` prefix. Monitor logs for:

- **INFO**: `Successfully synced trainee program_id` - Successful sync
- **INFO**: `Program ID already in sync` - No change needed
- **INFO**: `Trainee not found` - Trainee doesn't exist (no update needed)
- **INFO**: `[DRY RUN] Would sync trainee` - Dry run mode showing what would happen
- **ERROR**: `Error querying incomplete enrollments` - Database query failure
- **ERROR**: `Error updating trainee program_id` - Update failure
- **ERROR**: `Error syncing individual trainee` - Failure during bulk sync

## Common Scenarios

### Scenario 1: After Completing an Enrollment
```typescript
// When admin marks enrollment as 'completed' via admin panel
async handleCompleteEnrollment(enrollmentId: string, tenantId: string) {
  const enrollment = await db.findById('enrollments', enrollmentId);
  
  // Update status to completed
  await db.update('enrollments', enrollmentId, { status: 'completed' });
  
  // Sync trainee - will set program_id to null if no other incomplete enrollments
  await dataSyncService.syncTraineeProgramId(enrollment.trainee_id, tenantId);
  
  // Notify trainee via WebSocket/email
  await notifyEnrollmentComplete(enrollment.trainee_id, tenantId);
}
```

### Scenario 2: Handling Registration with Sync
```typescript
// In registration service, after creating new enrollment
async submitRegistration(data: TraineeRegistrationInput, tenantId: string) {
  // Check if trainee can register
  const enrollment = await checkIncompleteEnrollment(data.email, tenantId);
  if (enrollment.hasIncompleteEnrollment) {
    throw new ConflictError('Already enrolled in an incomplete program');
  }
  
  // Create new enrollment
  const newEnrollment = await db.create('enrollments', {
    trainee_id: enrollment.trainee_id,
    program_id: data.program_id,
    tenant_id: tenantId,
    status: 'enrolled',
  });
  
  // Sync trainee - updates program_id to new program
  await dataSyncService.syncTraineeProgramId(enrollment.trainee_id, tenantId);
  
  return newEnrollment;
}
```

### Scenario 3: Nightly Cleanup Job
```typescript
// Run every night to clean up accumulated stale data
async function nightly_cleanupStaleProgramIds() {
  const tenants = await getAllTenants();
  
  for (const tenant of tenants) {
    const result = await dataSyncService.syncAllTraineeProgramIds(tenant.id);
    
    console.log(`[NightlyCleanup] Tenant ${tenant.id}:`, {
      synced: result.synced,
      skipped: result.skipped,
      errors: result.errors.length,
    });
    
    if (result.errors.length > 0) {
      // Log errors for investigation
      console.error(`[NightlyCleanup] Errors for tenant ${tenant.id}:`, result.errors);
    }
  }
}
```

## Benefits and Trade-offs

### Benefits
✓ Prevents false-positive enrollment conflicts from stale `trainees.program_id` values
✓ Improves data integrity between denormalized tables
✓ Maintains consistency without requiring database migrations
✓ Works alongside the bugfix (not required for correctness, but improves resilience)
✓ Idempotent - safe to call multiple times
✓ Minimal performance impact (O(1) to O(n) where n ≈ 0-3)

### Trade-offs
- Adds database queries for each enrollment operation
- Requires monitoring of sync errors
- Bulk sync can be slow for very large trainee counts (100k+)

## Deployment Checklist

- [ ] Import `dataSyncService` in relevant service files
- [ ] Add sync calls after enrollment creation (if desired)
- [ ] Add sync calls after enrollment status updates (if desired)
- [ ] Create periodic sync job or admin API endpoint (if desired)
- [ ] Monitor logs for `[DataSync]` entries
- [ ] Test sync operations in staging environment
- [ ] Optionally run bulk sync on first deployment to clean up existing stale data
- [ ] Document in team wiki/runbook

## Optional: One-Time Cleanup After Deployment

To clean up all stale `program_id` values accumulated before this fix:

```typescript
// Run once after deploying the bugfix
import { dataSyncService } from '@/services/dataSync';

async function cleanupAllStaleData() {
  const tenants = await getAllTenants();
  
  for (const tenant of tenants) {
    console.log(`Starting cleanup for tenant: ${tenant.id}`);
    
    const result = await dataSyncService.syncAllTraineeProgramIds(tenant.id, {
      batchSize: 100,
      onProgress: (current, total) => {
        process.stdout.write(`\rProgress: ${current}/${total}`);
      },
    });
    
    console.log(`\nCleanup complete for tenant ${tenant.id}:`, result);
  }
}

// Run this function once, then remove
cleanupAllStaleData();
```

---

## Questions?

For questions or issues with the data sync service:
1. Check the error logs for `[DataSync]` entries
2. Review the inline code documentation in `dataSync.ts`
3. Check test cases in `dataSync.test.ts` for usage examples
4. Open an issue if encountering unexpected errors
