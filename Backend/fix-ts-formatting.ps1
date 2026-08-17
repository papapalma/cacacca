
# TypeScript Code Formatting Fixer
# Fixes improper spacing between function exports in Next.js API routes

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false
)

Write-Host "`n====== TypeScript Code Formatting Fixer ======`n"

# Validate path
if (-not (Test-Path $ApiPath)) {
    Write-Host "ERROR: API path not found: $ApiPath" -ForegroundColor Red
    exit 1
}

# Get all TypeScript files
$files = Get-ChildItem -Path $ApiPath -Filter "*.ts" -Recurse | 
    Where-Object { $_.FullName -notmatch "node_modules" }

if ($files.Count -eq 0) {
    Write-Host "No TypeScript files found in $ApiPath"
    exit 0
}

Write-Host "Found $($files.Count) TypeScript file(s)`n"

$filesProcessed = 0
$filesFixed = 0
$issuesFound = 0

foreach ($file in $files) {
    $relativePath = $file.FullName.Substring($ApiPath.Length).TrimStart('\')
    Write-Host "Processing: $relativePath" -ForegroundColor Cyan
    
    $content = [IO.File]::ReadAllText($file.FullName)
    $originalContent = $content
    $fileIssues = 0
    
    # Check for OPTIONS function followed directly by export
    if ($content -match 'function\s+OPTIONS\s*\([^)]*\)\s*\{[^}]*return[^}]*\}\s*(?://[^\n]*)?\s*export') {
        Write-Host "  [ISSUE] OPTIONS function not separated from next export" -ForegroundColor Yellow
        $fileIssues++
        $content = $content -replace '(function\s+OPTIONS\s*\([^)]*\)\s*\{[^}]*\})\s*(?=export)', "`$1`n`n"
    }
    
    # Check for closing brace + comment + export without spacing
    if ($content -match '\}\s*//[^\n]*\nexport' -and $content -notmatch '\}\s*\n\s*\n') {
        Write-Host "  [ISSUE] Closing brace followed by comment and export" -ForegroundColor Yellow
        $fileIssues++
        $content = $content -replace '(\})\s*(//[^\n]*)\n(?=export)', "`$1`n`n`$2`n"
    }
    
    # Check for multiple exports without proper spacing
    $exportCount = ([regex]::Matches($content, 'export\s+(?:const|async\s+function)')).Count
    if ($exportCount -gt 1) {
        $testPattern = [regex]::Matches($content, '(?<=\})[\s\n]*(?=export)')
        foreach ($match in $testPattern) {
            if ($match.Value -notmatch '\n\s*\n') {
                Write-Host "  [ISSUE] Multiple exports not properly separated" -ForegroundColor Yellow
                $fileIssues++
                break
            }
        }
    }
    
    if ($fileIssues -gt 0) {
        $issuesFound += $fileIssues
        
        # Check if changes were actually made
        if ($content -ne $originalContent) {
            if ($Preview) {
                Write-Host "  [DRY RUN] Would apply fixes" -ForegroundColor Green
            } else {
                # Backup file
                $backupPath = "$($file.FullName).backup"
                Copy-Item -Path $file.FullName -Destination $backupPath
                Write-Host "  Backed up to: $(Split-Path -Leaf $backupPath)" -ForegroundColor Gray
                
                # Write corrected file
                [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
                Write-Host "  Applied fixes and saved" -ForegroundColor Green
                $filesFixed++
            }
        } else {
            Write-Host "  No changes needed" -ForegroundColor Gray
        }
    } else {
        Write-Host "  OK - No formatting issues" -ForegroundColor Green
    }
    
    $filesProcessed++
}

Write-Host "`n====== Summary ======`n"
Write-Host "Files scanned:          $filesProcessed"
Write-Host "Files with issues:      $(if ($issuesFound -gt 0) { [Math]::Ceiling($issuesFound / 3) } else { 0 })"
Write-Host "Files fixed:            $filesFixed"
Write-Host "Total issues found:     $issuesFound"

if ($Preview) {
    Write-Host "`n[DRY RUN MODE] No files were actually modified" -ForegroundColor Yellow
    Write-Host "Run without -Preview flag to apply fixes" -ForegroundColor Yellow
}

Write-Host "`n"
