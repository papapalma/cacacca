const fs = require('fs');
const path = require('path');

function fixFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf-8');
    const original = content;
    
    // FIX 1: Comment directly followed by export keyword (no newline)
    // Pattern: "// commentexport async function" => "// comment\n\nexport async function"
    content = content.replace(/(\/\/[^\n]*?)(export\s+(?:async\s+)?(?:function|const))/g, '$1\n\n$2');
    
    // FIX 2: }; or } followed by comment then export on same line
    content = content.replace(/(\}\);?)\s*(\/\/[^\n]+?)(export\s+)/g, '$1\n\n$2\n\n$3');
    
    // FIX 3: return statement with } followed by export
    content = content.replace(/(return\s+[^;]*;\})\s*(export\s+)/g, '$1\n\n$2');
    
    // FIX 4: Multiple closing braces }) followed by export
    content = content.replace(/(\}\);\}?\);?)\s*(export\s+)/g, '$1\n\n$2');
    
    // Cleanup: Remove triple+ newlines
    content = content.replace(/\n\n\n+/g, '\n\n');
    
    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf-8');
        return true;
    }
    return false;
}

function walkDir(dir) {
    const files = fs.readdirSync(dir);
    let processed = 0;
    
    for (const file of files) {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        
        if (stat.isDirectory()) {
            if (!filePath.includes('node_modules')) {
                processed += walkDir(filePath);
            }
        } else if (file.endsWith('.ts') && !file.includes('node_modules')) {
            if (fixFile(filePath)) {
                console.log(`✓ Fixed: ${filePath.replace(process.cwd() + '\\', '')}`);
                processed++;
            }
        }
    }
    
    return processed;
}

const apiPath = path.join(__dirname, 'src', 'app', 'api');
console.log('Restoring from backups...');

// Restore from backups
const { execSync } = require('child_process');
try {
    execSync(`cd "${__dirname}" && Get-ChildItem -Path "src\\app\\api" -Filter "*.nuclear.backup" -Recurse | ForEach-Object { Copy-Item -Path $_.FullName -Destination ($_.FullName -replace '\\.nuclear\\.backup$', '') -Force }`, { shell: 'powershell.exe' });
} catch (e) {
    // Fallback: try manually
    function restoreBackups(dir) {
        const files = fs.readdirSync(dir);
        for (const file of files) {
            const filePath = path.join(dir, file);
            const stat = fs.statSync(filePath);
            if (stat.isDirectory()) {
                restoreBackups(filePath);
            } else if (file.endsWith('.nuclear.backup')) {
                const originalPath = filePath.replace('.nuclear.backup', '');
                fs.copyFileSync(filePath, originalPath);
                console.log(`Restored: ${file.replace('.nuclear.backup', '')}`);
            }
        }
    }
    restoreBackups(apiPath);
}

console.log('\nApplying formatting fixes...\n');
const fixed = walkDir(apiPath);

console.log(`\n✓ Fixed ${fixed} files`);
