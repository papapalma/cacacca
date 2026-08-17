# Surgical TypeScript Code Formatting Fixer
# Targets specific compression patterns while preserving valid code

param(
    [string]$ApiPath = "$PSScriptRoot\src\app\api",
    [switch]$Preview = $false
)

Write-Host "====== Surgical TypeScript Code Formatting Fixer ======`n" -ForegroundColor Cyan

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
    
    # SURGICAL FIX 1: Split lines containing multiple export declarations
    # Pattern: "export ... { ... } export" - closing one handler, starting next
    # Example: "return ...;}// GET /api/...export const GET = withErrorHandler(async ..."
    
    # Match: }// comment followed by export on same line
    if ($content -match '\}\s*//\s*[A-Z].*?export\s+') {
        # Split at the comment
        $content = $content -replace '(\})\s*(//\s*[A-Z][^\n]*)(\s*export\s+)', "`$1`n`n`$2`n`n`$3"
        $linesFixed++
    }
    
    # Match: };// GET /api/...export const GET
    if ($content -match ';\}\s*//[^\n]*export\s+') {
        $content = $content -replace '(;\})\s*(//[^\n]*)(export\s+)', "`$1`n`n`$2`n`n`$3"
        $linesFixed++
    }
    
    # SURGICAL FIX 2: Fix lines with return statements compressed with export
    # Pattern: "return ...});});export const..."
    if ($content -match 'return\s+[^;]*;\}\);?\}?\)\);?\s*//[^\n]*export' ) {
        # This is complex - need to ensure return closes properly before export
        $content = $content -replace '(return\s+[^;]*;\})(\);?\}\)?)*\s*(//[^\n]*)(export\s+)', "`$1`n`n`$3`n`n`$4"
        $linesFixed++
    }
    
    # SURGICAL FIX 3: Join broken lines that should be together
    # Pattern: broken import statements or decorators
    # Lines starting with just "import" or closing braces should not be followed by hanging keywords
    
    $lines = $content.Split("`n")
    $newLines = @()
    $i = 0
    
    while ($i -lt $lines.Count) {
        $line = $lines[$i]
        
        # Check if this line ends a function but doesn't start a new one
        if ($line -match '^\s*\}\);?\s*$' -and $i + 1 -lt $lines.Count) {
            $nextLine = $lines[$i + 1].Trim()
            # If next line is a comment followed by export, keep them separated
            if ($nextLine -match '^//.*') {
                $newLines += $line
                $newLines += ""  # blank line
            } else {
                $newLines += $line
            }
        }
        # Check for return statements that are incomplete (missing semicolon/brace closure)
        elseif ($line -match 'return\s+.*[^;}\)]$' -and $i + 1 -lt $lines.Count) {
            $nextLine = $lines[$i + 1].Trim()
            # If next line starts with punctuation or closing chars, join them
            if ($nextLine -match '^[;}\)]' -or $nextLine -match '^\);') {
                $newLines += "$line$($nextLine)"
                $i++
            } else {
                $newLines += $line
            }
        }
        # Check for lines with semicolon followed by export  
        elseif ($line -match ';\s*export\s+' -or $line -match '\}\s*export\s+') {
            # Split on export
            $parts = $line -split '(export\s+)'
            $newLines += $parts[0].TrimEnd()
            $newLines += ""
            if ($parts.Count -gt 1) {
                $newLines += ($parts[1] + $(if ($parts.Count -gt 2) { $parts[2] } else { '' })).TrimEnd()
            }
            $linesFixed++
        } else {
            $newLines += $line
        }
        
        $i++
    }
    
    $content = $newLines -join "`n"
    
    # Clean up excessive blank lines
    $content = $content -replace "`n`n`n+", "`n`n"
    
    if ($content -ne $originalContent) {
        Write-Host "Processing: $relativePath" -ForegroundColor Cyan
        Write-Host "  [FIXED] Applied surgical formatting ($linesFixed patterns found)" -ForegroundColor Green
        
        if (-not $Preview) {
            $backupPath = "$($file.FullName).surgical.backup"
            if (-not (Test-Path $backupPath)) {
                Copy-Item -Path $file.FullName -Destination $backupPath -Force
            }
            
            [IO.File]::WriteAllText($file.FullName, $content, [Text.Encoding]::UTF8)
            Write-Host "  Saved corrected file" -ForegroundColor Green
            $filesFixed++
            $totalLinesFixed += $linesFixed
        }
    }
}

Write-Host "`n====== Summary ======`n"
Write-Host "Files processed:        $filesFixed"
Write-Host "Total issues fixed:     $totalLinesFixed"

if (-not $Preview -and $filesFixed -gt 0) {
    Write-Host "Surgical formatting fixes applied successfully!" -ForegroundColor Green
}

Write-Host ""
