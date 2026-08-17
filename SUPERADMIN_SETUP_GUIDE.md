# Super Admin Account Setup Guide

## Quick Start

A SQL seed file has been created to automatically generate a default Super Admin account with the password `Admin123`.

### Files Created
1. **`Backend/migrations/014-seed-superadmin.sql`** — The migration script
2. **`Backend/migrations/SEED_SUPERADMIN_README.md`** — Detailed documentation

---

## Credentials

```
Email:    admin@system.local
Username: superadmin
Password: Admin123
```

---

## Setup Instructions

### Step 1: Run the Migration

Choose one method:

#### Method A: Supabase SQL Editor (Easiest)
1. Open your Supabase project
2. Go to **SQL Editor** → **New Query**
3. Open `Backend/migrations/014-seed-superadmin.sql`
4. Copy-paste the contents into the editor
5. Click **Run**

#### Method B: Command Line
```bash
cd Backend
psql -U postgres -d your_database -h your_host -f migrations/014-seed-superadmin.sql
```

#### Method C: Docker
```bash
docker exec your_container psql -U postgres -d your_database -f migrations/014-seed-superadmin.sql
```

### Step 2: Verify Account Creation

Run this query to confirm:

```sql
SELECT id, email, username, role, created_at 
FROM users 
WHERE email = 'admin@system.local';
```

You should see one row with role `super_admin`.

### Step 3: Login

Use the credentials to login:

```bash
curl -X POST http://localhost:3003/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@system.local",
    "password": "Admin123"
  }'
```

Or login via the frontend at `http://localhost:3000/login`.

---

## ⚠️ Important Security Notes

### Before Production Deployment:

1. **Change the password immediately** ✅
   - Login with `admin@system.local` / `Admin123`
   - Navigate to Profile/Settings
   - Change password to something strong and unique

2. **Create your own permanent admin account** ✅
   - Use strong password (18+ characters, mixed case, numbers, symbols)
   - Example: `S3cur3P@ssw0rd!2024`
   - Store in secure vault (1Password, AWS Secrets Manager, etc.)

3. **Delete or disable the default account** ✅
   ```sql
   DELETE FROM users WHERE email = 'admin@system.local';
   -- OR soft-disable:
   UPDATE users SET role = 'disabled' WHERE email = 'admin@system.local';
   ```

4. **Never commit this password to git** ✅

5. **Use environment variables in production** ✅
   ```bash
   # .env.local (git-ignored)
   ADMIN_EMAIL=your_real_admin@company.com
   ADMIN_PASSWORD=<generated_strong_password>
   ```

---

## Technical Details

### Password Hash
The seed file uses bcryptjs (cost factor: 10) to hash the password:

```
Password: Admin123
Hash: $2a$10$LiahozsSKtukMjIxhWKoVOpSjj2g.8iUgTPidylY5aQlLE7dByK0q
```

This hash is verified when comparing login attempts in `Backend/src/lib/auth.ts`.

### Database Idempotency
The migration is safe to run multiple times:
- Checks if `admin@system.local` already exists
- If yes: skips insertion and outputs a notice
- If no: creates the account

---

## Testing the Account

### Test 1: Direct Database Query
```sql
-- Should return 1 row
SELECT COUNT(*) FROM users WHERE role = 'super_admin' AND email = 'admin@system.local';
```

### Test 2: Login via API
```bash
curl -X POST http://localhost:3003/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@system.local",
    "password": "Admin123"
  }' | jq '.'
```

Expected response includes JWT token and user details.

### Test 3: Verify Permissions
```bash
# Get JWT token from login response, then:
curl -X GET http://localhost:3003/api/admin/users \
  -H "Authorization: Bearer <JWT_TOKEN>"
```

Should return all users (super admin has full access).

---

## Customizing the Seed

To use a different password, you need to regenerate the hash:

### Generate New Hash
```javascript
// Node.js
const bcrypt = require('bcryptjs');
const password = 'MyCustomPassword123!';
const hash = bcrypt.hashSync(password, 10);
console.log('Hash:', hash);
```

### Update the SQL File
Replace this line in `014-seed-superadmin.sql`:
```sql
'$2a$10$LiahozsSKtukMjIxhWKoVOpSjj2g.8iUgTPidylY5aQlLE7dByK0q',
```

With your new hash, and run the migration.

---

## Removing the Default Account

When ready to retire this default account:

### Safe Delete (Recommended)
```sql
-- Disable the account instead of deleting
UPDATE users 
SET role = 'disabled' 
WHERE email = 'admin@system.local';
```

### Hard Delete (If Safe)
```sql
-- Only if no foreign key dependencies exist
DELETE FROM users 
WHERE email = 'admin@system.local';
```

---

## Troubleshooting

### Error: "Account already exists"
The migration detected an existing account. This is safe — the migration will skip creation.

**To reset:**
```sql
DELETE FROM users WHERE email = 'admin@system.local';
-- Then re-run the migration
```

### Error: "Permission denied"
You don't have sufficient database privileges.

**Solution:** Use Supabase SQL Editor or ask your DBA to run the migration.

### Can't login with these credentials
Check the hash was correctly inserted:

```sql
SELECT id, email, password_hash, role 
FROM users 
WHERE email = 'admin@system.local';
```

Verify hash with:
```javascript
const bcrypt = require('bcryptjs');
const valid = bcrypt.compareSync('Admin123', 
  '$2a$10$LiahozsSKtukMjIxhWKoVOpSjj2g.8iUgTPidylY5aQlLE7dByK0q'
);
console.log(valid); // should be true
```

---

## Related Documentation

- **Full migration docs:** `Backend/migrations/SEED_SUPERADMIN_README.md`
- **Auth implementation:** `Backend/src/lib/auth.ts`
- **Database schema:** `Backend/migrations/full_schema.sql`
- **API auth routes:** `Backend/src/app/api/auth/`

---

## Checklist

Before going to production:

- [ ] Migration executed successfully
- [ ] Super admin account verified in database
- [ ] Login tested with provided credentials
- [ ] New permanent admin account created
- [ ] New admin password stored in secrets manager
- [ ] Default account password changed OR account deleted
- [ ] No credentials committed to git
- [ ] Environment variables configured for production
- [ ] Database backups in place
- [ ] Access logs monitored

---

**Created:** August 16, 2026  
**Status:** ✅ Ready for Use
