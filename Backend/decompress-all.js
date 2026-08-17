const fs = require('fs');
const path = require('path');

function decompressFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf-8');
    const original = content;
    let modified = false;
    
    // FIX 1: Comment directly followed by const/let/var/return/if on same line
    // Pattern: "// comment  const x = ..." => "// comment\n\nconst x = ..."
    if (content.match(/\/\/[^\n]*\s\s+(const|let|var|return|if|export|await|{\s|\}\s)/)) {
        content = content.replace(/([^\n]\/\/[^\n]*)\s+(const\s+)/g, '$1\n\nconst ');
        content = content.replace(/([^\n]\/\/[^\n]*)\s+(let\s+)/g, '$1\n\nlet ');
        content = content.replace(/([^\n]\/\/[^\n]*)\s+(var\s+)/g, '$1\n\nvar ');
        content = content.replace(/([^\n]\/\/[^\n]*)\s+(return\s+)/g, '$1\n\nreturn ');
        content = content.replace(/([^\n]\/\/[^\n]*)\s+(if\s+)/g, '$1\n\nif ');
        content = content.replace(/([^\n]\/\/[^\n]*)\s+(export\s+)/g, '$1\n\nexport ');
        content = content.replace(/([^\n]\/\/[^\n]*)\s+(await\s+)/g, '$1\n\nawait ');
        modified = true;
    }
    
    // FIX 2: Multiple statements separated by just semicolon and spaces on same line (highly compressed)
    // Only target clearly problematic patterns like: "} const x = ..."  
    if (content.match(/\}\s{2,}const\s+/)) {
        content = content.replace(/(\})\s+(const\s+)/g, '$1\n\nconst ');
        modified = true;
    }
    if (content.match(/\}\s{2,}let\s+/)) {
        content = content.replace(/(\})\s+(let\s+)/g, '$1\n\nlet ');
        modified = true;
    }
    if (content.match(/\}\s{2,}if\s+/)) {
        content = content.replace(/(\})\s+(if\s+)/g, '$1\n\nif ');
        modified = true;
    }
    
    // FIX 3: Clean up any triple+ newlines created
    content = content.replace(/\n\n\n+/g, '\n\n');
    
    if (content !== original) {
        fs.writeFileSync(filePath, content, 'utf-8');
        return true;
    }
    return false;
}

function walkDir(dir) {
    const files = fs.readdirSync(dir);
    let count = 0;
    
    for (const file of files) {
        const filePath = path.join(dir, file);
        const stat = fs.statSync(filePath);
        
        if (stat.isDirectory()) {
            if (!filePath.includes('node_modules')) {
                count += walkDir(filePath);
            }
        } else if (file.endsWith('.ts') && !file.includes('backup') && !file.includes('test')) {
            if (decompressFile(filePath)) {
                console.log(`Fixed: ${filePath.replace(process.cwd() + path.sep, '')}`);
                count++;
            }
        }
    }
    
    return count;
}

const srcPath = path.join(__dirname, 'src');
console.log('Final decompression pass...\n');

const fixed = walkDir(srcPath);

console.log(`\n✓ Decompressed ${fixed} files`);
