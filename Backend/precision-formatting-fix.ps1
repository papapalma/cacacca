# Precision TypeScript Code Formatting Fixer
# Restores properly from backups and applies targeted fixes

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false
)

Write-Host "====== Precision TypeScript Code Formatting Fixer ======`n" -ForegroundColor Green

if (-not (Test-Path $ApiPath)) {
    Write-Host "ERROR: API path not found: $ApiPath" -ForegroundColor Red
    exit 1
}

# First, restore all from backups
$backups = Get-ChildItem -Path $ApiPath -Filter "*.nuclear.backup" -Recurse
Write-Host "Restoring from $($backups.Count) backup files..."

foreach ($backup in $backups) {
    $original = $backup.FullName -replace '\.nuclear\.backup$', ''
    Copy-Item -Path $backup.FullName -Destination $original -Force | Out-Null
}

Write-Host "Restored all files from backups`n"

# Now process with targeted fixes
$files = Get-ChildItem -Path $ApiPath -Filter "*.ts" -Recurse | 
    Where-Object { $_.FullName -notmatch "node_modules" }

Write-Host "Processing $($files.Count) TypeScript file(s) with precision fixes`n"

$filesFixed = 0
$totalFixesApplied = 0

foreach ($file in $files) {
    $relativePath = $file.FullName.Substring($ApiPath.Length).TrimStart('\')
    
    $content = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    $originalContent = $content
    $fixCount = 0
    
    # FIX 1: Comment directly followed by export keyword (no newline)
    # Pattern: "// commentexport async function"
    # Replace with: "// comment\n\nexport async function"
    $beforeCount = ($content | Select-String -Pattern '//[^\n]*export\s+(?:async\s+)?(?:function|const)' -AllMatches).Matches.Count
    if ($beforeCount -gt 0) {
        $content = $content -replace '(//[^\n]*?)(export\s+(?:async\s+)?(?:function|const))', "`$1`n`n`$2"
        $fixCount += $beforeCount
    }
    
    # FIX 2: Closing brace+semicolon directly followed by comment then export
    # Pattern: ";}// GET /api/...export const"
    # Replace with: "};\n\n// GET /api/...\n\nexport const"
    $beforeCount = ($content | Select-String -Pattern '\};\s*//[^\n]*?export\s+' -AllMatches).Matches.Count
    if ($beforeCount -gt 0) {
        $content = $content -replace '(\};)\s*(//[^\n]*?)(export\s+)', "`$1`n`n`$2`n`n`$3"
        $fixCount += $beforeCount
    }
    
    # FIX 3: Closing brace directly followed by comment then export
    # Pattern: "}// comment...export const"
    $beforeCount = ($content | Select-String -Pattern '\}\s*//[^\n]*?export\s+' -AllMatches).Matches.Count
    if ($beforeCount -gt 0) {
        $content = $content -replace '(\})\s*(//[^\n]*?)(export\s+)', "`$1`n`n`$2`n`n`$3"
        $fixCount += $beforeCount
    }
    
    # FIX 4: Line with return statement that ends without proper closing, followed by more code
    # Pattern: "return ...}); followed by another function on same/next line
    # We need to look for lines that look like: "return ...});});export"
    $beforeCount = ($content | Select-String -Pattern 'return\s+\w+[^;]*;\}\);?\s*\}?\)?;?\s*//\s*[A-Z]' -AllMatches).Matches.Count
    if ($beforeCount -gt 0) {
        $content = $content -replace '(return\s+\w+[^;]*;\}\);?\}?\)?;?)\s*(//\s*[A-Z][^\n]*)', "`$1`n`n`$2"
        $fixCount += $beforeCount
    }
    
    # FIX 5: Multiple closing parentheses/braces on single line before export
    # Pattern: "...}));});export const"
    $beforeCount = ($content | Select-String -Pattern '\}\);\}?\)\);?\s*export\s+' -AllMatches).Matches.Count
    if ($beforeCount -gt 0) {
        $content = $content -replace '(\}\);\}?\)\);?)\s*(export\s+)', "`$1`n`n`$2"
        $fixCount += $beforeCount
    }
    
    # FIX 6: Return with result object followed directly by function close and new export
    # Pattern where return has many properties: "return {...});export"
    $beforeCount = ($content | Select-String -Pattern 'return\s+\{[^}]+\}\);?\s*export\s+' -AllMatches).Matches.Count
    if ($beforeCount -gt 0) {
        $content = $content -replace '(return\s+\{[^}]+\}\);?)\s*(export\s+)', "`$1`n`n`$2"
        $fixCount += $beforeCount
    }
    
    # FIX 7: Normalize spacing - ensure proper spacing around braces
    # But be careful to preserve string content
    # Just ensure closing braces that are followed by closing parens are on separate lines
    $content = $content -replace '(\})(\)\s*;?\s*export)', "`$1`n`n`$2"
    
    # Final cleanup: remove any triple+ newlines
    $content = $content -replace "`n`n`n+", "`n`n"
    
    if ($content -ne $originalContent) {
        Write-Host "✓ $relativePath - $fixCount issue(s) fixed" -ForegroundColor Green
        
        if (-not $Preview) {
            [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
            $filesFixed++
            $totalFixesApplied += $fixCount
        } else {
            Write-Host "  [DRY RUN] Would apply $fixCount fix(es)" -ForegroundColor Yellow
            $filesFixed++
        }
    }
}

Write-Host "`n====== Summary ======`n"
Write-Host "Files modified:         $filesFixed"
Write-Host "Total issues fixed:     $totalFixesApplied"

if (-not $Preview) {
    Write-Host "`n✓ Precision formatting fixes applied successfully!" -ForegroundColor Green
}

Write-Host ""
