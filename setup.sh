#!/bin/bash

# Setup script for Instamart Browser Plugin

echo "🚀 Setting up Instamart Browser Plugin..."

# Check if env.js already exists
if [ -f "env.js" ]; then
    echo "⚠️  env.js already exists. Skipping creation."
else
    echo "📝 Creating env.js from template..."
    cp env.js.template env.js
    echo "✅ env.js created successfully!"
    echo "🔧 Please edit env.js and add your actual webhook credentials."
fi

echo ""
echo "📋 Next steps:"
echo "1. Edit env.js with your webhook URL and credentials"
echo "2. Open Chrome and go to chrome://extensions/"
echo "3. Enable 'Developer mode'"
echo "4. Click 'Load unpacked' and select this folder"
echo ""
echo "🎉 Setup complete!"
