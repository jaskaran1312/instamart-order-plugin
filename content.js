// Content script for Gmail table extraction
console.log('Instamart content script loaded');

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('Content script received message:', request);
    
    if (request.action === 'extractTableData') {
        try {
            const data = extractTableData();
            console.log('Extracted data:', data);
            sendResponse({
                success: true,
                items: data.items || [],
                fees: data.fees || {}
            });
        } catch (error) {
            console.error('Error extracting table data:', error);
            sendResponse({
                success: false,
                error: error.message
            });
        }
        return true; // Keep message channel open for async response
    }
    
    // Handle ping messages to check if content script is loaded
    if (request.action === 'ping') {
        sendResponse({ success: true, message: 'Content script is ready' });
        return true;
    }
    
    // Handle reset messages to clear any cached state
    if (request.action === 'reset') {
        console.log('Resetting content script state...');
        sendResponse({ success: true, message: 'Content script reset' });
        return true;
    }
});

function extractTableData() {
    console.log('Auto-detecting Instamart order items and fees...');
    
    // Extract both items and fees from all emails in the thread
    const result = {
        items: [],
        fees: [],
        orders: [] // Array to store individual order data
    };
    
    // Find all email containers in the thread
    const emailContainers = findEmailContainers();
    console.log(`Found ${emailContainers.length} email containers`);
    
    // If no containers found, log more details for debugging
    if (emailContainers.length === 0) {
        console.log('No email containers found, checking page structure...');
        console.log('Document body text length:', document.body.textContent.length);
        console.log('Has Instamart text:', document.body.textContent.includes('Instamart'));
        console.log('Has order text:', document.body.textContent.includes('order'));
        console.log('Has currency symbol:', document.body.textContent.includes('₹'));
    }
    
    // Process each email container separately
    emailContainers.forEach((container, index) => {
        console.log(`Processing email ${index + 1}...`);
        
        const emailData = {
            emailIndex: index + 1,
            items: [],
            fees: {}
        };
        
        // Extract items from this email
        const emailItems = extractInstamartItemsFromContainer(container);
        if (emailItems.length > 0) {
            console.log(`Found ${emailItems.length} items in email ${index + 1}`);
            emailData.items = emailItems;
            result.items = result.items.concat(emailItems);
        }
        
        // Extract fees from this email
        const emailFees = extractFeesFromContainer(container);
        if (Object.keys(emailFees).length > 0) {
            console.log(`Found fees in email ${index + 1}:`, emailFees);
            emailData.fees = emailFees;
            result.fees.push({
                emailIndex: index + 1,
                fees: emailFees
            });
        }
        
        // Only add to orders if this email has data
        if (emailData.items.length > 0 || Object.keys(emailData.fees).length > 0) {
            result.orders.push(emailData);
        }
    });
    
    // Fallback: if no email containers found, try the old method
    if (result.orders.length === 0) {
        console.log('No email containers found, trying fallback method...');
        const instamartItems = extractInstamartItems();
        if (instamartItems.length > 0) {
            console.log(`Fallback found ${instamartItems.length} items`);
            result.items = instamartItems;
        }
        
        const fees = extractFees();
        if (Object.keys(fees).length > 0) {
            console.log(`Fallback found ${Object.keys(fees).length} fees`);
            result.fees = [{ emailIndex: 1, fees: fees }];
        }
        
        // If still no data, try a more aggressive approach
        if (result.items.length === 0 && result.fees.length === 0) {
            console.log('Trying aggressive fallback...');
            const aggressiveItems = extractItemsAggressively();
            if (aggressiveItems.length > 0) {
                result.items = aggressiveItems;
            }
        }
    }

    if (result.items.length === 0 && result.fees.length === 0) {
        throw new Error('No Instamart order data found. Make sure you are viewing an Instamart order email.');
    }

    return result;
}

function findEmailContainers() {
    // Gmail uses different selectors for email containers in a thread
    const selectors = [
        '.ii.gt', // Gmail email body
        '.a3s.aiL', // Gmail email content
        '[role="listitem"]', // Gmail conversation view items
        '.email-content', // Generic email content
        '.message-content' // Generic message content
    ];

    const containers = [];
    
    for (const selector of selectors) {
        const elements = document.querySelectorAll(selector);
        if (elements.length > 0) {
            // Filter out containers that don't have Instamart content
            elements.forEach(element => {
                const text = element.textContent || '';
                if (text.includes('Instamart') || text.includes('order') || text.includes('₹')) {
                    containers.push(element);
                }
            });
            break; // Use the first selector that finds elements
        }
    }
    
    // If no specific containers found, try to find all table containers
    if (containers.length === 0) {
        const allTables = document.querySelectorAll('table');
        const tableContainers = [];
        
        allTables.forEach(table => {
            const text = table.textContent || '';
            if (text.includes('Instamart') || text.includes('order') || text.includes('₹')) {
                // Find the parent container of this table
                let container = table.closest('.ii.gt') || table.closest('.a3s.aiL') || table.closest('[role="listitem"]') || table.parentElement;
                if (container && !tableContainers.includes(container)) {
                    tableContainers.push(container);
                }
            }
        });
        
        containers.push(...tableContainers);
    }
    
    return containers;
}

function findEmailContent() {
    // Gmail uses different selectors for email content
    const selectors = [
        '.ii.gt', // Gmail email body
        '.a3s.aiL', // Gmail email content
        '[role="listitem"] .a3s', // Gmail conversation view
        '.email-content', // Generic email content
        '.message-content' // Generic message content
    ];

    for (const selector of selectors) {
        const element = document.querySelector(selector);
        if (element) {
            return element;
        }
    }

    return null;
}

function parseSelectedText(text) {
    const lines = text.split('\n').filter(line => line.trim());
    const items = [];

    for (const line of lines) {
        const item = parseLine(line);
        if (item) {
            items.push(item);
        }
    }

    return items;
}

function parseTables(tables) {
    const items = [];

    tables.forEach(table => {
        const rows = table.querySelectorAll('tr');
        
        rows.forEach((row, index) => {
            // Skip header row if it looks like a header
            if (index === 0 && isHeaderRow(row)) {
                return;
            }

            const cells = row.querySelectorAll('td, th');
            if (cells.length >= 2) {
                const item = parseTableRow(cells);
                if (item) {
                    items.push(item);
                }
            }
        });
    });

    // Also look for Instamart-specific item patterns
    const instamartItems = extractInstamartItems();
    if (instamartItems.length > 0) {
        return instamartItems;
    }

    return items;
}

function isHeaderRow(row) {
    const text = row.textContent.toLowerCase();
    const headerKeywords = ['item', 'product', 'name', 'quantity', 'qty', 'price', 'amount', 'total'];
    return headerKeywords.some(keyword => text.includes(keyword));
}

function parseTableRow(cells) {
    const cellTexts = Array.from(cells).map(cell => cell.textContent.trim());
    
    if (cellTexts.length < 2) {
        return null;
    }

    // Try different patterns for table data
    const item = {
        name: cellTexts[0] || 'Unknown Item',
        quantity: null,
        price: null,
        rawData: cellTexts
    };

    // Look for quantity in different positions
    for (let i = 1; i < cellTexts.length; i++) {
        const text = cellTexts[i];
        
        // Check if it's a quantity (number)
        if (/^\d+(\.\d+)?$/.test(text)) {
            item.quantity = text;
        }
        // Check if it's a price (contains currency symbols or decimal)
        else if (/[₹$€£¥]?\s*\d+(\.\d{2})?/.test(text)) {
            item.price = text.replace(/[₹$€£¥]/g, '').trim();
        }
    }

    return item;
}

function parseLine(line) {
    // Remove extra whitespace
    line = line.replace(/\s+/g, ' ').trim();
    
    if (!line) {
        return null;
    }

    // Try to parse different formats
    // Format 1: "Item Name - Quantity - Price"
    const dashPattern = /^(.+?)\s*-\s*(\d+(?:\.\d+)?)\s*-\s*([₹$€£¥]?\s*\d+(?:\.\d{2})?)/;
    const dashMatch = line.match(dashPattern);
    if (dashMatch) {
        return {
            name: dashMatch[1].trim(),
            quantity: dashMatch[2],
            price: dashMatch[3].replace(/[₹$€£¥]/g, '').trim(),
            rawData: [line]
        };
    }

    // Format 2: "Item Name Quantity Price" (space separated)
    const spacePattern = /^(.+?)\s+(\d+(?:\.\d+)?)\s+([₹$€£¥]?\s*\d+(?:\.\d{2})?)/;
    const spaceMatch = line.match(spacePattern);
    if (spaceMatch) {
        return {
            name: spaceMatch[1].trim(),
            quantity: spaceMatch[2],
            price: spaceMatch[3].replace(/[₹$€£¥]/g, '').trim(),
            rawData: [line]
        };
    }

    // Format 3: Just item name (no quantity/price detected)
    return {
        name: line,
        quantity: null,
        price: null,
        rawData: [line]
    };
}

// Add visual feedback when content script is active
function addVisualFeedback() {
    const style = document.createElement('style');
    style.textContent = `
        .instamart-highlight {
            background-color: rgba(102, 126, 234, 0.2) !important;
            border: 2px solid #667eea !important;
            border-radius: 4px !important;
        }
    `;
    document.head.appendChild(style);
}

// Initialize visual feedback
addVisualFeedback();

// Function to extract Instamart-specific item format
function extractInstamartItems() {
    const items = [];
    
    // Get all text content from the page
    const pageText = document.body.textContent || document.body.innerText || '';
    console.log('Page text sample:', pageText.substring(0, 500));
    
    // Look for Instamart order item patterns in the entire page
    // Pattern: "1 x Item Name" followed by price in the same line or nearby
    const itemPattern = /(\d+)\s*x\s*([^₹\n]+?)\s*₹(\d+\.?\d*)/g;
    
    let match;
    while ((match = itemPattern.exec(pageText)) !== null) {
        const quantity = match[1];
        const itemName = match[2].trim();
        const price = match[3];
        
        console.log('Found potential item:', { quantity, itemName, price });
        
        // Skip if it's part of order summary (not actual items)
        if (!itemName.toLowerCase().includes('item bill') && 
            !itemName.toLowerCase().includes('handling fee') && 
            !itemName.toLowerCase().includes('delivery partner fee') && 
            !itemName.toLowerCase().includes('grand total') &&
            !itemName.toLowerCase().includes('order summary') &&
            !itemName.toLowerCase().includes('deliver to')) {
            
            console.log('Adding item:', itemName);
            items.push({
                name: itemName,
                quantity: quantity,
                price: price,
                rawData: [quantity, itemName, `₹${price}`]
            });
        } else {
            console.log('Skipping item (summary):', itemName);
        }
    }
    
    // If no items found with regex, try to find table structures with Instamart format
    if (items.length === 0) {
        const tables = document.querySelectorAll('table');
        tables.forEach(table => {
            const rows = table.querySelectorAll('tr');
            rows.forEach(row => {
                const cells = row.querySelectorAll('td');
                if (cells.length >= 2) {
                    const leftCell = cells[0].textContent.trim();
                    const rightCell = cells[1].textContent.trim();
                    
                    // Check if left cell contains quantity and item name
                    const itemMatch = leftCell.match(/(\d+)\s*x\s*(.+)/);
                    // Check if right cell contains price
                    const priceMatch = rightCell.match(/₹(\d+\.?\d*)/);
                    
                    if (itemMatch && priceMatch) {
                        const quantity = itemMatch[1];
                        const itemName = itemMatch[2].trim();
                        const price = priceMatch[1];
                        
                        // Skip order summary items
                        if (!itemName.toLowerCase().includes('item bill') && 
                            !itemName.toLowerCase().includes('handling fee') && 
                            !itemName.toLowerCase().includes('delivery partner fee') && 
                            !itemName.toLowerCase().includes('grand total') &&
                            !itemName.toLowerCase().includes('order summary') &&
                            !itemName.toLowerCase().includes('deliver to')) {
                            
                            items.push({
                                name: itemName,
                                quantity: quantity,
                                price: price,
                                rawData: [leftCell, rightCell]
                            });
                        }
                    }
                }
            });
        });
    }
    
    // If still no items found, try a more aggressive approach
    if (items.length === 0) {
        // Look for any text that contains "x" followed by item names and prices
        const lines = pageText.split('\n');
        for (const line of lines) {
            const trimmedLine = line.trim();
            // Look for patterns like "1 x Item Name ₹Price"
            const aggressivePattern = /(\d+)\s*x\s*([^₹\n]+?)\s*₹(\d+\.?\d*)/;
            const match = trimmedLine.match(aggressivePattern);
            
            if (match) {
                const quantity = match[1];
                const itemName = match[2].trim();
                const price = match[3];
                
                // Skip order summary items
                if (!itemName.toLowerCase().includes('item bill') && 
                    !itemName.toLowerCase().includes('handling fee') && 
                    !itemName.toLowerCase().includes('delivery partner fee') && 
                    !itemName.toLowerCase().includes('grand total') &&
                    !itemName.toLowerCase().includes('order summary') &&
                    !itemName.toLowerCase().includes('deliver to')) {
                    
                    items.push({
                        name: itemName,
                        quantity: quantity,
                        price: price,
                        rawData: [trimmedLine]
                    });
                }
            }
        }
    }
    
    return items;
}

// Function to extract fees from Instamart order
function extractFees() {
    const fees = {};
    
    // Get all text content from the page
    const pageText = document.body.textContent || document.body.innerText || '';
    console.log('Extracting fees from page text...');
    
    // Look for fee patterns
    const feePatterns = {
        'itemBill': /Item Bill\s*₹(\d+\.?\d*)/i,
        'handlingFee': /Handling Fee\s*₹(\d+\.?\d*)/i,
        'deliveryPartnerFee': /Delivery Partner Fee\s*₹(\d+\.?\d*)/i,
        'grandTotal': /Grand Total\s*₹(\d+\.?\d*)/i
    };
    
    // Extract fees using regex patterns
    for (const [feeType, pattern] of Object.entries(feePatterns)) {
        const match = pageText.match(pattern);
        if (match) {
            console.log(`Found fee ${feeType}:`, match[1]);
            fees[feeType] = {
                name: feeType.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()),
                amount: parseFloat(match[1])
            };
        } else {
            console.log(`No match for fee pattern ${feeType}`);
        }
    }
    
    // If no fees found with regex, try to find them in table structures
    if (Object.keys(fees).length === 0) {
        const tables = document.querySelectorAll('table');
        tables.forEach(table => {
            const rows = table.querySelectorAll('tr');
            rows.forEach(row => {
                const cells = row.querySelectorAll('td');
                if (cells.length >= 2) {
                    const leftCell = cells[0].textContent.trim();
                    const rightCell = cells[1].textContent.trim();
                    
                    // Check for fee patterns in table cells
                    const feeMatch = rightCell.match(/₹(\d+\.?\d*)/);
                    if (feeMatch) {
                        const amount = parseFloat(feeMatch[1]);
                        const feeName = leftCell.toLowerCase();
                        
                        if (feeName.includes('item bill')) {
                            fees.itemBill = { name: 'Item Bill', amount: amount };
                        } else if (feeName.includes('handling fee')) {
                            fees.handlingFee = { name: 'Handling Fee', amount: amount };
                        } else if (feeName.includes('delivery partner fee')) {
                            fees.deliveryPartnerFee = { name: 'Delivery Partner Fee', amount: amount };
                        } else if (feeName.includes('grand total')) {
                            fees.grandTotal = { name: 'Grand Total', amount: amount };
                        }
                    }
                }
            });
        });
    }
    
    return fees;
}

// Function to extract Instamart items from a specific container
function extractInstamartItemsFromContainer(container) {
    const items = [];
    
    // Get text content from the specific container
    const containerText = container.textContent || container.innerText || '';
    console.log(`Container text sample:`, containerText.substring(0, 200));
    
    // Look for Instamart order item patterns in this container
    const itemPattern = /(\d+)\s*x\s*([^₹\n]+?)\s*₹(\d+\.?\d*)/g;
    
    let match;
    while ((match = itemPattern.exec(containerText)) !== null) {
        const quantity = match[1];
        const itemName = match[2].trim();
        const price = match[3];
        
        console.log('Found potential item in container:', { quantity, itemName, price });
        
        // Skip if it's part of order summary (not actual items)
        if (!itemName.toLowerCase().includes('item bill') && 
            !itemName.toLowerCase().includes('handling fee') && 
            !itemName.toLowerCase().includes('delivery partner fee') && 
            !itemName.toLowerCase().includes('grand total') &&
            !itemName.toLowerCase().includes('order summary') &&
            !itemName.toLowerCase().includes('deliver to')) {
            
            console.log('Adding item from container:', itemName);
            items.push({
                name: itemName,
                quantity: quantity,
                price: price,
                rawData: [quantity, itemName, `₹${price}`]
            });
        } else {
            console.log('Skipping item (summary) from container:', itemName);
        }
    }
    
    // If no items found with regex, try to find table structures in this container
    if (items.length === 0) {
        const tables = container.querySelectorAll('table');
        tables.forEach(table => {
            const rows = table.querySelectorAll('tr');
            rows.forEach(row => {
                const cells = row.querySelectorAll('td');
                if (cells.length >= 2) {
                    const leftCell = cells[0].textContent.trim();
                    const rightCell = cells[1].textContent.trim();
                    
                    // Check if left cell contains quantity and item name
                    const itemMatch = leftCell.match(/(\d+)\s*x\s*(.+)/);
                    // Check if right cell contains price
                    const priceMatch = rightCell.match(/₹(\d+\.?\d*)/);
                    
                    if (itemMatch && priceMatch) {
                        const quantity = itemMatch[1];
                        const itemName = itemMatch[2].trim();
                        const price = priceMatch[1];
                        
                        // Skip order summary items
                        if (!itemName.toLowerCase().includes('item bill') && 
                            !itemName.toLowerCase().includes('handling fee') && 
                            !itemName.toLowerCase().includes('delivery partner fee') && 
                            !itemName.toLowerCase().includes('grand total') &&
                            !itemName.toLowerCase().includes('order summary') &&
                            !itemName.toLowerCase().includes('deliver to')) {
                            
                            items.push({
                                name: itemName,
                                quantity: quantity,
                                price: price,
                                rawData: [leftCell, rightCell]
                            });
                        }
                    }
                }
            });
        });
    }
    
    return items;
}

// Function to extract fees from a specific container
function extractFeesFromContainer(container) {
    const fees = {};
    
    // Get text content from the specific container
    const containerText = container.textContent || container.innerText || '';
    console.log(`Extracting fees from container...`);
    
    // Look for fee patterns in this container
    const feePatterns = {
        'itemBill': /Item Bill\s*₹(\d+\.?\d*)/i,
        'handlingFee': /Handling Fee\s*₹(\d+\.?\d*)/i,
        'deliveryPartnerFee': /Delivery Partner Fee\s*₹(\d+\.?\d*)/i,
        'grandTotal': /Grand Total\s*₹(\d+\.?\d*)/i
    };
    
    // Extract fees using regex patterns
    for (const [feeType, pattern] of Object.entries(feePatterns)) {
        const match = containerText.match(pattern);
        if (match) {
            console.log(`Found fee ${feeType} in container:`, match[1]);
            fees[feeType] = {
                name: feeType.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase()),
                amount: parseFloat(match[1])
            };
        } else {
            console.log(`No match for fee pattern ${feeType} in container`);
        }
    }
    
    // If no fees found with regex, try to find them in table structures within this container
    if (Object.keys(fees).length === 0) {
        const tables = container.querySelectorAll('table');
        tables.forEach(table => {
            const rows = table.querySelectorAll('tr');
            rows.forEach(row => {
                const cells = row.querySelectorAll('td');
                if (cells.length >= 2) {
                    const leftCell = cells[0].textContent.trim();
                    const rightCell = cells[1].textContent.trim();
                    
                    // Check for fee patterns in table cells
                    const feeMatch = rightCell.match(/₹(\d+\.?\d*)/);
                    if (feeMatch) {
                        const amount = parseFloat(feeMatch[1]);
                        const feeName = leftCell.toLowerCase();
                        
                        if (feeName.includes('item bill')) {
                            fees.itemBill = { name: 'Item Bill', amount: amount };
                        } else if (feeName.includes('handling fee')) {
                            fees.handlingFee = { name: 'Handling Fee', amount: amount };
                        } else if (feeName.includes('delivery partner fee')) {
                            fees.deliveryPartnerFee = { name: 'Delivery Partner Fee', amount: amount };
                        } else if (feeName.includes('grand total')) {
                            fees.grandTotal = { name: 'Grand Total', amount: amount };
                        }
                    }
                }
            });
        });
    }
    
    return fees;
}
