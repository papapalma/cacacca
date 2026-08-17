# TypeScript Code Formatting Fixer

This PowerShell script detects and fixes improper spacing between function exports in Next.js API route files (`src/app/api/**/*.ts`).

## What It Does

The script scans all TypeScript files in `Backend/src/app/api` and detects three main formatting patterns:

1. **OPTIONS function not separated from next export**
   - Pattern: `function OPTIONS(...) { return ... }export const ...`
   - Fix: Adds proper newlines to separate the functions

2. **Closing brace followed by comment and export without spacing**
   - Pattern: `} // comment\nexport`
   - Fix: Adds proper spacing between the statements

3. **Multiple exports not properly separated**
   - Pattern: Adjacent export statements without blank line separation
   - Fix: Ensures double newlines between exports

## Features

- ✅ Safely backs up all modified files with `.backup` extension
- ✅ Dry-run mode to preview changes before applying them
- ✅ Detailed reporting of files scanned and issues found
- ✅ Color-coded output for easy readability
- ✅ Compatible with older PowerShell versions (no `-Raw` parameter dependency)

## Usage

### Navigate to Backend Directory

```powershell
cd Backend
```

### Preview Changes (Recommended First Step)

Run the script in dry-run mode to see what would be changed:

```powershell
.\fix-ts-formatting.ps1 -Preview
```

This will:
- Scan all TypeScript files
- Report all issues found
- Show which files would be fixed
- **NOT modify any files**

### Apply Fixes

Once you've reviewed the preview output and are ready to apply fixes:

```powershell
.\fix-ts-formatting.ps1
```

This will:
- Create `.backup` copies of all modified files
- Apply formatting corrections
- Output a summary of changes made

### Custom API Path

If you want to target a different API directory:

```powershell
.\fix-ts-formatting.ps1 -ApiPath "path\to\custom\api" -Preview
```

## Script Output

Example output in preview mode:

```
====== TypeScript Code Formatting Fixer ======

Found 138 TypeScript file(s)

Processing: activity-logs\route.ts
  [ISSUE] OPTIONS function not separated from next export
  [DRY RUN] Would apply fixes
Processing: activity-logs\stats\route.ts
  OK - No formatting issues
...
====== Summary ======

Files scanned:          138
Files with issues:      29
Files fixed:            0
Total issues found:     85
[DRY RUN MODE] No files were actually modified
Run without -Preview flag to apply fixes
```

## Recovery

If you need to revert changes, backup files are created with the `.backup` extension:

```powershell
# Restore a single file
Copy-Item "src\app\api\activity-logs\route.ts.backup" -Destination "src\app\api\activity-logs\route.ts" -Force

# Restore all backups (be careful with this)
Get-ChildItem -Filter "*.backup" -Recurse | ForEach-Object {
    Copy-Item $_.FullName -Destination ($_.FullName -replace '\.backup$', '') -Force
}
```

## Examples

### Example 1: Activity Logs Route

**Before:**
```typescript
export async function OPTIONS(request: NextRequest) {
  return handleOptionsRequest(request);
}// GET /api/activity-logs - Get activity logs
export const GET = withErrorHandler(async (request: NextRequest) => {
  ...
});
```

**After:**
```typescript
export async function OPTIONS(request: NextRequest) {
  return handleOptionsRequest(request);
}

// GET /api/activity-logs - Get activity logs
export const GET = withErrorHandler(async (request: NextRequest) => {
  ...
});
```

## Patterns Detected

### Pattern 1: Direct Export Following
```regex
function\s+OPTIONS\s*\([^)]*\)\s*\{[^}]*return[^}]*\}\s*(?://[^\n]*)?\s*export
```

### Pattern 2: Brace-Comment-Export
```regex
\}\s*//[^\n]*\nexport
```

### Pattern 3: Multiple Exports
Checks for proper blank line separation between consecutive export statements.

## Notes

- The script uses UTF-8 encoding for all file operations
- File backups are never overwritten; timestamps are added if needed
- Issues are counted but fixes are only applied when patterns are actually detected
- The script is safe to run multiple times - it won't apply duplicate fixes

## Troubleshooting

### "API path not found"
Ensure you're running the script from the `Backend` directory or adjust the path:
```powershell
.\fix-ts-formatting.ps1 -ApiPath "C:\full\path\to\src\app\api" -Preview
```

### PowerShell Execution Policy
If you get an execution policy error:
```powershell
Set-ExecutionPolicy -ExecutionPolicy Bypass -Scope Process
.\fix-ts-formatting.ps1 -Preview
```

### Files Not Being Modified
- Run with `-Preview` flag first to verify issues are detected
- Check file permissions if you have read-only files
- Ensure the Backend directory has write access

## Questions or Issues?

The script provides detailed output for each file processed. Check the output carefully:
- `[ISSUE]` = Problem detected
- `[DRY RUN] Would apply fixes` = Changes will be made when run without `-Preview`
- `No changes needed` = File had issues but no actual changes to make
- `OK - No formatting issues` = File is properly formatted
