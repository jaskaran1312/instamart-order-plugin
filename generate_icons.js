const fs = require('fs');
const { createCanvas } = require('canvas');

function createIcon(size) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    
    // Background
    ctx.fillStyle = '#667eea';
    ctx.fillRect(0, 0, size, size);
    
    // Simple cart icon
    ctx.fillStyle = 'white';
    ctx.font = `${size * 0.6}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🛒', size/2, size/2);
    
    return canvas.toBuffer('image/png');
}

// Generate icons
fs.writeFileSync('icon16.png', createIcon(16));
fs.writeFileSync('icon48.png', createIcon(48));
fs.writeFileSync('icon128.png', createIcon(128));

console.log('Icons created successfully!');
