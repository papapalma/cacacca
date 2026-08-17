# Aggressive TypeScript Code Formatting Fixer
# Fixes compressed code that has multiple statements per line

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false
)

Write-Host "`n====== Aggressive TypeScript Code Formatting Fixer ======`n" -ForegroundColor Green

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
    
    $content = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    $originalContent = $content
    $fileHasIssues = $false
    
    # Pattern: "  if (...) {    return ...  }  const" - multiple spaces + immediate const
    # This indicates compressed code
    if ($content -match '\{  \w+\s') {
        Write-Host "Processing: $relativePath" -ForegroundColor Cyan
        $fileHasIssues = $true
        
        # Fix pattern 1: "  }export" -> "}\n\nexport"
        $content = $content -replace '\}(export\s+(?:const|async))', "}`n`n`$1"
        
        # Fix pattern 2: "  ;  if" -> ";\n  if"
        $content = $content -replace '(;)\s+(if\s+\()', "`$1`n  `$2"
        
        # Fix pattern 3: "  return ...;  }" -> "  return ...;\n}"
        $content = $content -replace '(return\s+[^;]+;)\s+(\})', "`$1`n`$2"
        
        # Fix pattern 4: "  }\s+//" -> "}\n\n//"
        $content = $content -replace '(\})\s+(//[^\n]*)', "`$1`n`n`$2"
        
        # Fix pattern 5: Replace excessive spacing with proper indentation
        $content = $content -replace '  {2,}', '  '
        
        if ($content -ne $originalContent) {
            Write-Host "  [FIXED] Reformatted compressed code" -ForegroundColor Green
            
            if (-not $Preview) {
                $backupPath = "$($file.FullName).backup"
                if (-not (Test-Path $backupPath)) {
                    Copy-Item -Path $file.FullName -Destination $backupPath
                    Write-Host "  Backed up to: $(Split-Path -Leaf $backupPath)" -ForegroundColor Gray
                }
                
                [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
                Write-Host "  Saved corrected file" -ForegroundColor Green
                $filesFixed++
            } else {
                Write-Host "  [DRY RUN] Would apply fixes" -ForegroundColor Yellow
            }
            $issuesFound++
        }
    }
    
    $filesProcessed++
}

Write-Host "`n====== Summary ======`n"
Write-Host "Files scanned:          $filesProcessed"
Write-Host "Files with issues:      $issuesFound"
Write-Host "Files fixed:            $filesFixed"

if ($Preview) {
    Write-Host "[DRY RUN MODE] No files were actually modified" -ForegroundColor Yellow
    Write-Host "Run without -Preview flag to apply fixes" -ForegroundColor Yellow
} else {
    Write-Host "Formatting fixes applied successfully" -ForegroundColor Green
}

Write-Host ""
