# Enrollment Flow Test Scenario

## Test Case: Trainee Registration → Admin Approval → Enrollment Verification

### Prerequisites
- Tenant exists (e.g., "LGU Bagong Pamilya")
- Program exists (e.g., "Basic Training Program")
- Local admin user exists

---

## Test Steps

### Step 1: Trainee Registration
**Time**: T+0 min

**Action**: Trainee completes registration form
- Email: `john.doe@example.com`
- First Name: `John`
- Last Name: `Doe`
- Selects Tenant: `LGU Bagong Pamilya`
- Selects Program: `Basic Training Program`
- Creates password: `SecurePass123`

**Expected Database State**:
```sql
-- pending_registrations table
INSERT INTO pending_registrations (
  id, email, first_name, last_name, username, 
  password_hash, program_id, tenant_id, status
) VALUES (
  'reg-123', 'john.doe@example.com', 'John', 'Doe',
  'johndoe', '$2a$10$...hash...', 'prog-456', 'tenant-789', 'pending'
);

-- enrollments table: EMPTY ✓
-- (no enrollment created yet)
```

---

### Step 2: Local Admin Views Pending Registrations
**Time**: T+5 min

**Action**: Admin opens "Pending Registrations" list
- Sees John Doe's registration
- Status: "Pending"
- Program: "Basic Training Program"
- Review status: "Not reviewed"

**Expected Database State**: Same as Step 1

---

### Step 3: Admin Approves Registration (THE FIX)
**Time**: T+10 min

**Action**: Admin clicks "Approve" button on John Doe's registration

**Backend Process** (`approveRegistration()` method):

1. **Create User** ✓
   ```sql
   INSERT INTO users (email, username, password_hash, role)
   VALUES ('john.doe@example.com', 'johndoe', '$2a$10$...', 'trainee')
   RETURNING id; -- user-111
   ```

2. **Create Trainee** ✓
   ```sql
   INSERT INTO trainees (
     tenant_id, first_name, last_name, email, program_id, status
   ) VALUES (
     'tenant-789', 'John', 'Doe', 'john.doe@example.com', 
     'prog-456', 'active'
   ) RETURNING id; -- trainee-222
   ```

3. **Link User to Trainee** ✓
   ```sql
   INSERT INTO trainee_accounts (user_id, trainee_id, tenant_id)
   VALUES ('user-111', 'trainee-222', 'tenant-789');
   ```

4. **Create Tenant Association** ✓
   ```sql
   INSERT INTO users_tenants (user_id, tenant_id, is_primary)
   VALUES ('user-111', 'tenant-789', true);
   ```

5. **CREATE ENROLLMENT** ✓ (NEW FIX - Lines 523-541)
   ```sql
   INSERT INTO enrollments (
     tenant_id, trainee_id, program_id, enrollment_date, status
   ) VALUES (
     'tenant-789', 'trainee-222', 'prog-456', '2026-08-17', 'enrolled'
   ) RETURNING id; -- enroll-333
   
   -- UNIQUE constraint: (trainee_id='trainee-222', program_id='prog-456')
   -- Now enforced by database
   ```

6. **Mark Registration Approved** ✓
   ```sql
   UPDATE pending_registrations
   SET status = 'approved', reviewed_by = 'admin-1', reviewed_at = NOW()
   WHERE id = 'reg-123';
   ```

7. **Send Emails** (non-blocking)
   - Account Approval Confirmation
   - Welcome Email

**Expected Database State After Step 3**:
```sql
-- users table
INSERT INTO users (id, email, username, role, ...)
VALUES ('user-111', 'john.doe@example.com', 'johndoe', 'trainee', ...);

-- trainees table
INSERT INTO trainees (id, tenant_id, email, program_id, status, ...)
VALUES ('trainee-222', 'tenant-789', 'john.doe@example.com', 'prog-456', 'active', ...);

-- trainee_accounts table
INSERT INTO trainee_accounts (user_id, trainee_id, tenant_id)
VALUES ('user-111', 'trainee-222', 'tenant-789');

-- users_tenants table
INSERT INTO users_tenants (user_id, tenant_id, is_primary)
VALUES ('user-111', 'tenant-789', true);

-- enrollments table ← NEWLY CREATED (THIS IS THE FIX)
INSERT INTO enrollments (
  id, tenant_id, trainee_id, program_id, enrollment_date, status
) VALUES (
  'enroll-333', 'tenant-789', 'trainee-222', 'prog-456', '2026-08-17', 'enrolled'
);

-- pending_registrations table
UPDATE pending_registrations
SET status = 'approved', ...
WHERE id = 'reg-123';
```

---

### Step 4: Trainee Logs In
**Time**: T+15 min

**Action**: John Doe logs in to trainee portal
- Email: `john.doe@example.com`
- Password: `SecurePass123`

**Expected Result**: ✅ Login successful
- Sees dashboard
- Can view enrolled programs

---

### Step 5: Trainee Tries to Re-Enroll (BUG VERIFICATION)
**Time**: T+20 min

**Action**: John Doe tries to register for the same "Basic Training Program" again

**Backend Validation** (`checkIncompleteEnrollment()` method):

```sql
-- Check for incomplete enrollments
SELECT COUNT(*) as incomplete_count
FROM enrollments
WHERE trainee_id = 'trainee-222'
  AND tenant_id = 'tenant-789'
  AND status IN ('enrolled', 'active');

-- Result: 1 (found existing enrollment with status='enrolled')
```

**Expected Result**: ❌ Registration BLOCKED
- Error message: "You are already enrolled in this program"
- OR: "Incomplete enrollment exists"
- Trainee cannot submit duplicate registration

**Before Fix** ❌:
- enrollments table was empty
- checkIncompleteEnrollment() returned false
- Trainee could register again (BUG)

**After Fix** ✅:
- enrollments table has entry
- checkIncompleteEnrollment() returns true
- Trainee cannot register (FIXED)

---

### Step 6: Admin Views Trainee Profile
**Time**: T+25 min

**Action**: Admin clicks on "John Doe" in Trainees list

**API Call**: `GET /api/trainees/trainee-222`

**Backend Query** (`getTraineeById()` - traineeService.ts):

```sql
SELECT 
  t.*,
  trainee_accounts(user_id, users(email)),
  enrollments(*)  ← NEW ADDITION (includes all enrollment data)
FROM trainees t
WHERE id = 'trainee-222'
  AND deleted_at IS NULL;
```

**Expected Response**:
```json
{
  "id": "trainee-222",
  "email": "john.doe@example.com",
  "first_name": "John",
  "last_name": "Doe",
  "tenant_id": "tenant-789",
  "program_id": "prog-456",
  "status": "active",
  "trainee_accounts": [
    {
      "user_id": "user-111",
      "users": {
        "email": "john.doe@example.com"
      }
    }
  ],
  "enrollments": [
    {
      "id": "enroll-333",
      "trainee_id": "trainee-222",
      "program_id": "prog-456",
      "enrollment_date": "2026-08-17",
      "status": "enrolled",
      "created_at": "2026-08-17T10:15:00Z"
    }
  ]
}
```

**Admin UI Display**:
```
┌─────────────────────────────────────┐
│ Trainee: John Doe                   │
├─────────────────────────────────────┤
│ Email: john.doe@example.com         │
│ Status: Active                      │
│ Tenant: LGU Bagong Pamilya         │
├─────────────────────────────────────┤
│ Enrolled Programs:                  │
│ ✓ Basic Training Program            │
│   - Enrollment Date: Aug 17, 2026   │
│   - Status: Enrolled                │
│   - Progress: --                    │
└─────────────────────────────────────┘
```

**Expected Result**: ✅ Admin sees enrollment
- Before Fix ❌: No enrollment displayed
- After Fix ✅: Enrollment visible with all details

---

## Database Validation Queries

Run these queries to verify the fix is working:

### Query 1: Verify Enrollment Created
```sql
SELECT * FROM enrollments
WHERE trainee_id = 'trainee-222'
  AND program_id = 'prog-456';

-- Expected: 1 row
-- Columns: id, tenant_id, trainee_id, program_id, 
--          enrollment_date='2026-08-17', status='enrolled'
```

### Query 2: Verify UNIQUE Constraint Exists
```sql
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name = 'enrollments'
  AND constraint_type = 'UNIQUE';

-- Expected result includes:
-- constraint_name: enrollments_trainee_id_program_id_key
-- (the UNIQUE(trainee_id, program_id) constraint)
```

### Query 3: Test Duplicate Prevention
```sql
-- Try to insert duplicate (should fail)
INSERT INTO enrollments (
  tenant_id, trainee_id, program_id, enrollment_date, status
) VALUES (
  'tenant-789', 'trainee-222', 'prog-456', '2026-08-17', 'enrolled'
);

-- Expected: ERROR
-- unique violation "enrollments_trainee_id_program_id_key"
-- Key (trainee_id, program_id)=(trainee-222, prog-456) already exists.
```

### Query 4: Verify Trainee Retrieval Includes Enrollments
```sql
SELECT t.*, 
       json_agg(json_build_object(
         'id', e.id, 
         'program_id', e.program_id, 
         'status', e.status
       )) as enrollments
FROM trainees t
LEFT JOIN enrollments e ON t.id = e.trainee_id
WHERE t.id = 'trainee-222'
GROUP BY t.id;

-- Expected: trainee record WITH enrollments array populated
```

---

## Success Criteria

✅ **All criteria met after fix**:
1. Enrollment record created in DB when admin approves registration
2. Enrollment has correct status ('enrolled')
3. Enrollment has correct dates and IDs
4. Trainee cannot re-register (UNIQUE constraint + logic)
5. Admin sees enrolled programs in trainee view
6. Build completes without errors
7. No TypeScript compilation errors

❌ **Problems that would indicate the fix didn't work**:
- Enrollment record NOT created after admin approval
- enrollments table remains empty
- Trainee can re-register for same program
- Admin doesn't see enrolled program
- Database constraint violated error on first approval

---

Last Updated: August 17, 2026
