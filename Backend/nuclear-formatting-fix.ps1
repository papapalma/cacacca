# Nuclear TypeScript Code Formatting Fixer
# Aggressive line-by-line processing to fix all compression patterns

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false
)

Write-Host "====== Nuclear TypeScript Code Formatting Fixer ======`n" -ForegroundColor Red

if (-not (Test-Path $ApiPath)) {
    Write-Host "ERROR: API path not found: $ApiPath" -ForegroundColor Red
    exit 1
}

$files = Get-ChildItem -Path $ApiPath -Filter "*.ts" -Recurse | 
    Where-Object { $_.FullName -notmatch "node_modules" }

Write-Host "Found $($files.Count) TypeScript file(s)`n"

$filesFixed = 0
$totalLinesFixed = 0

foreach ($file in $files) {
    $relativePath = $file.FullName.Substring($ApiPath.Length).TrimStart('\')
    
    $content = [IO.File]::ReadAllText($file.FullName, [Text.Encoding]::UTF8)
    $originalContent = $content
    $linesFixed = 0
    
    # NUCLEAR: Split on any occurrence of "export" keyword that's not properly separated
    # Pattern: "...}export" or "...;export" or "...}// commentexport"
    
    # Step 1: Fix "}export" - closing brace followed directly by export
    if ($content -match '\}export\s+') {
        $content = $content -replace '\}(export\s+(?:async\s+)?(?:function|const))', "`n`n`$1"
        $linesFixed++
    }
    
    # Step 2: Fix ";export" - semicolon followed directly by export
    if ($content -match ';export\s+') {
        $content = $content -replace ';(export\s+(?:async\s+)?(?:function|const))', ";`n`n`$1"
        $linesFixed++
    }
    
    # Step 3: Fix "// comment}export" patterns
    if ($content -match '//[^\n]*\}export') {
        $content = $content -replace '(//[^\n]*)\}(export)', "`$1`n`n`$2"
        $linesFixed++
    }
    
    # Step 4: Fix "// comment followed by export" on same line
    if ($content -match '//[^\n]*export\s+(?:const|async|function)') {
        # This is tricky - the comment might not have a newline
        $content = $content -replace '(//[^\n]*)(export\s+(?:const|async|function))', "`$1`n`n`$2"
        $linesFixed++
    }
    
    # Step 5: Nuclear line-by-line processing
    $lines = $content.Split("`n")
    $newLines = @()
    
    foreach ($i in 0..($lines.Count - 1)) {
        $line = $lines[$i]
        
        # Check for multiple statements compressed on one line
        $statementCount = 0
        $statementCount += [regex]::Matches($line, 'export\s+(?:async\s+)?(?:function|const)').Count
        $statementCount += [regex]::Matches($line, '^\s*if\s*\(').Count
        $statementCount += [regex]::Matches($line, '^\s*const\s+\w+\s*=').Count
        $statementCount += [regex]::Matches($line, 'return\s+').Count
        
        # If more than one statement likely on this line, split it
        if ($statementCount -gt 1 -or ($line.Length -gt 200 -and $line -match 'export\s.*export\s')) {
            # Line is too long or has too many statements
            # Split on major keywords
            $parts = $line -split '(?=export\s+(?:async\s+)?(?:function|const))'
            foreach ($part in $parts) {
                if ($part.Trim()) {
                    $newLines += $part.TrimEnd()
                    if ($part -notmatch 'export\s+.*\{.*\}') {
                        $newLines += ""  # Add blank line after exports without body on same line
                    }
                }
            }
            $linesFixed++
        } else {
            $newLines += $line
        }
    }
    
    # Rejoin lines
    if ($linesFixed -gt 0) {
        $content = $newLines -join "`n"
    }
    
    # Step 6: Clean up excessive blank lines (more than 2 consecutive)
    $content = $content -replace "`n`n`n+", "`n`n"
    
    # Step 7: Normalize spacing around braces
    $content = $content -replace '\{\s+', "{ "
    $content = $content -replace '\s+\}', " }"
    
    if ($content -ne $originalContent) {
        Write-Host "Processing: $relativePath" -ForegroundColor Cyan
        Write-Host "  [FIXED] Applied nuclear formatting ($linesFixed patterns fixed)" -ForegroundColor Green
        
        if (-not $Preview) {
            $backupPath = "$($file.FullName).nuclear.backup"
            if (-not (Test-Path $backupPath)) {
                Copy-Item -Path $file.FullName -Destination $backupPath -Force
                Write-Host "  Backed up to: $(Split-Path -Leaf $backupPath)" -ForegroundColor Gray
            }
            
            [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
            Write-Host "  Saved corrected file" -ForegroundColor Green
            $filesFixed++
            $totalLinesFixed += $linesFixed
        } else {
            Write-Host "  [DRY RUN] Would apply nuclear fixes" -ForegroundColor Yellow
            $filesFixed++
        }
    }
}

Write-Host "`n====== Summary ======`n"
Write-Host "Files processed:        $filesFixed"
Write-Host "Total patterns fixed:   $totalLinesFixed"

if ($Preview) {
    Write-Host "[DRY RUN MODE] No files were actually modified" -ForegroundColor Yellow
} else {
    if ($filesFixed -gt 0) {
        Write-Host "Nuclear formatting fixes applied successfully!" -ForegroundColor Green
    } else {
        Write-Host "All files are properly formatted" -ForegroundColor Yellow
    }
}

Write-Host ""
