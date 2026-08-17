const fs = require('fs');
const path = require('path');

function removeBOM(filePath) {
    let content = fs.readFileSync(filePath, 'utf-8');
    const original = content;
    
    // Remove BOM if present
    if (content.charCodeAt(0) === 0xFEFF) {
        content = content.slice(1);
    }
    
    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf-8');
        return true;
    }
    return false;
}

function walkDir(dir) {
    const files = fs.readdirSync(dir);
    let filesFixed = 0;
    
    for (const file of files) {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        
        if (stat.isDirectory()) {
            if (!filePath.includes('node_modules')) {
                filesFixed += walkDir(filePath);
            }
        } else if (file.endsWith('.ts') && !file.includes('backup')) {
            if (removeBOM(filePath)) {
                console.log(`✓ Removed BOM: ${filePath.replace(process.cwd() + path.sep, '')}`);
                filesFixed++;
            }
        }
    }
    
    return filesFixed;
}

const srcPath = path.join(__dirname, 'src');
console.log('Removing UTF-8 BOM from TypeScript files...\n');

const fixed = walkDir(srcPath);

console.log(`\n✓ Fixed ${fixed} files with BOM`);
