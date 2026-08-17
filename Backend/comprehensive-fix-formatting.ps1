# Comprehensive TypeScript Code Formatting Fixer
# Handles heavily compressed code with multiple statements on single lines

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false
)

Write-Host "====== Comprehensive TypeScript Code Formatting Fixer ======`n" -ForegroundColor Green

# Validate path
if (-not (Test-Path $ApiPath)) {
    Write-Host "ERROR: API path not found: $ApiPath" -ForegroundColor Red
    exit 1
}

# Get all TypeScript files
$files = Get-ChildItem -Path $ApiPath -Filter "*.ts" -Recurse | 
    Where-Object { $_.FullName -notmatch "node_modules" }

Write-Host "Found $($files.Count) TypeScript file(s)`n"

$filesFixed = 0

foreach ($file in $files) {
    $relativePath = $file.FullName.Substring($ApiPath.Length).TrimStart('\')
    
    $content = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    $originalContent = $content
    $hasIssues = $false
    
    # Pattern 1: "const ... = ...}export" - missing newline before export
    if ($content -match 'const\s+\w+\s*=\s*[^}]*\}export') {
        $hasIssues = $true
        # Add newline before export
        $content = $content -replace '(\})(export\s+)', "`$1`n`n`$2"
    }
    
    # Pattern 2: Multiple statements on same line like "  }  const"
    if ($content -match '\}\s+const\s+\w+') {
        $hasIssues = $true
        $content = $content -replace '(\})\s+(const\s+)', "`$1`n`n`$2"
    }
    
    # Pattern 3: "schema = ...;export" - schema definition followed by export
    if ($content -match 'Schema\s*=\s*[^;]+;export') {
        $hasIssues = $true
        $content = $content -replace '(Schema\s*=\s*[^;]+;)\s*(?=export)', "`$1`n`n"
    }
    
    # Pattern 4: "  }  if" - closing brace followed by if statement
    if ($content -match '\}\s+if\s+\(') {
        $hasIssues = $true
        $content = $content -replace '(\})\s+(if\s+\()', "`$1`n  `$2"
    }
    
    # Pattern 5: "return ...;  }" - return followed by closing brace without proper newline
    if ($content -match 'return[^;]+;\s+\}' -and $content -notmatch 'return[^;]+;\n\s*\}') {
        $hasIssues = $true
        $content = $content -replace '(return[^;]+;)\s+(\})', "`$1`n`$2"
    }
    
    # Pattern 6: "  const ... = ..." followed by "if" or "const" on same line
    if ($content -match 'const\s+\w+[^;]*;  (?:if|const|return|await)') {
        $hasIssues = $true
        $content = $content -replace '(const\s+\w+[^;]*;)\s+(if|const|return|await)', "`$1`n  `$2"
    }
    
    # Pattern 7: "z.object({...});const" - schema definition immediately followed by const
    if ($content -match '\.object\s*\([^)]*\);const') {
        $hasIssues = $true
        $content = $content -replace '(\.object\s*\([^)]*\);)\s*(const)', "`$1`n`n`$2"
    }
    
    # Pattern 8: Comments directly followed by "export" like "// commentexport"
    if ($content -match '//(.*?)\n(?!)\s*export' -or $content -match '//.*export') {
        $hasIssues = $true
        # Ensure newline after comment before export
        $content = $content -replace '(//[^\n]*)\n(\s*)export', "`$1`n`n`$2export"
    }
    
    # Pattern 9: "});" followed directly by export or const
    if ($content -match '\}\);(?:export|const)') {
        $hasIssues = $true
        $content = $content -replace '(\}\);)\s*(?=export|const)', "`$1`n`n"
    }
    
    # Pattern 10: Normalize excessive spacing (more than 2 consecutive spaces)
    $content = $content -replace '  {3,}', '  '
    
    # Pattern 11: Fix "  {" spacing issues within function bodies
    $content = $content -replace '\{  ([a-z])', "{ `$1"
    
    if ($hasIssues -and $content -ne $originalContent) {
        Write-Host "Processing: $relativePath" -ForegroundColor Cyan
        Write-Host "  [FIXED] Applied comprehensive formatting" -ForegroundColor Green
        
        if (-not $Preview) {
            $backupPath = "$($file.FullName).backup"
            if (-not (Test-Path $backupPath)) {
                Copy-Item -Path $file.FullName -Destination $backupPath -Force
                Write-Host "  Backed up to: $(Split-Path -Leaf $backupPath)" -ForegroundColor Gray
            }
            
            [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
            Write-Host "  Saved corrected file" -ForegroundColor Green
            $filesFixed++
        } else {
            Write-Host "  [DRY RUN] Would apply comprehensive fixes" -ForegroundColor Yellow
            $filesFixed++
        }
    }
}

Write-Host "`n====== Summary ======`n"
Write-Host "Files processed:        $filesFixed"

if ($Preview) {
    Write-Host "[DRY RUN MODE] No files were actually modified" -ForegroundColor Yellow
    Write-Host "Run without -Preview flag to apply fixes" -ForegroundColor Yellow
} else {
    if ($filesFixed -gt 0) {
        Write-Host "Comprehensive formatting fixes applied successfully" -ForegroundColor Green
    } else {
        Write-Host "No files needed formatting fixes" -ForegroundColor Yellow
    }
}

Write-Host ""
