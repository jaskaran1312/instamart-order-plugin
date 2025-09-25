# Instamart Browser Plugin

A Chrome extension that allows you to extract grocery order items from Gmail emails and send them to a webhook URL with the order date.

## Features

- 📅 **Date Input**: Enter the order date for your grocery order
- 📧 **Gmail Integration**: Extract items from Gmail email tables
- 🔗 **Webhook Support**: Send extracted data to your webhook URL
- 👀 **Preview**: See extracted items before sending
- 💾 **Persistent Settings**: Remembers your webhook URL

## Installation

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" in the top right
4. Click "Load unpacked" and select the extension folder
5. The extension icon should appear in your browser toolbar

## Setup

The extension requires webhook credentials to be set up:

1. **First Time Setup**: Click the extension icon
2. **Enter Credentials**: You'll see a credentials section where you can enter:
   - Username: Your webhook username
   - Password: Your webhook password
3. **Save**: Click "Save Credentials" to store them securely in your browser
4. **Ready to Use**: The credentials section will hide and you can start using the extension

**Note:** Credentials are stored securely in your browser's local storage and are not shared or transmitted anywhere except to your webhook endpoint.

## Usage

1. **Navigate to Gmail**: Open Gmail and find your grocery order email
2. **Select Table Data**: Either:
   - Select the items table in the email, OR
   - Just open the email (the extension will try to find tables automatically
3. **Open Extension**: Click the Instamart icon in your browser toolbar
4. **Enter Details**:
   - Set the order date (defaults to today)
   - Enter your webhook URL
5. **Extract Items**: Click "Extract Items from Gmail"
6. **Review**: Check the extracted items in the preview
7. **Send**: Click "Send to Webhook" to process the data

## Webhook Payload Format

The extension sends data to your webhook in the following JSON format:

```json
{
  "orderDate": "2024-01-15",
  "items": [
    {
      "name": "Bananas",
      "quantity": "2",
      "price": "50.00",
      "rawData": ["Bananas", "2", "50.00"]
    },
    {
      "name": "Milk",
      "quantity": "1",
      "price": "60.00",
      "rawData": ["Milk", "1", "60.00"]
    }
  ],
  "timestamp": "2024-01-15T10:30:00.000Z",
  "source": "instamart-browser-plugin"
}
```

## Supported Table Formats

The extension can extract data from various table formats:

- **Standard HTML tables** in Gmail emails
- **Selected text** containing item lists
- **Space-separated** format: "Item Name Quantity Price"
- **Dash-separated** format: "Item Name - Quantity - Price"

## Permissions

- `activeTab`: To interact with the current Gmail tab
- `storage`: To save your webhook URL
- `scripting`: To inject content scripts
- `https://mail.google.com/*`: To access Gmail
- `https://*/*`: To send data to webhook URLs

## Troubleshooting

### "No table data found" Error
- Make sure you're on a Gmail email page
- Try selecting the table content manually
- Ensure the email contains a table with item data

### Webhook Connection Issues
- Verify your webhook URL is correct
- Check that your webhook server accepts POST requests
- Ensure CORS is properly configured on your webhook server

### Items Not Extracting Properly
- The extension works best with structured table data
- Try selecting just the table content in Gmail
- Check that the table has at least 2 columns (item name and quantity/price)

## Development

To modify the extension:

1. Make changes to the source files
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Test your changes

## File Structure

```
├── manifest.json          # Extension configuration
├── popup.html            # Extension popup interface
├── popup.css             # Popup styling
├── popup.js              # Popup functionality
├── content.js            # Gmail table extraction
├── background.js         # Webhook communication
└── README.md            # This file
```

## License

This project is open source and available under the MIT License.
