import { WEBHOOK_URL } from './constants.js';

document.addEventListener('DOMContentLoaded', function() {
    const orderDateInput = document.getElementById('orderDate');
    const extractBtn = document.getElementById('extractBtn');
    const sendBtn = document.getElementById('sendBtn');
    const statusDiv = document.getElementById('status');
    const itemCountDiv = document.getElementById('itemCount');
    const itemsPreviewDiv = document.getElementById('itemsPreview');
    
    // Credential elements
    const credentialsSection = document.getElementById('credentialsSection');
    const webhookUsernameInput = document.getElementById('webhookUsername');
    const webhookPasswordInput = document.getElementById('webhookPassword');
    const saveCredentialsBtn = document.getElementById('saveCredentialsBtn');

    let extractedData = {
        items: [],
        fees: [],
        orders: []
    };
    

    // Check if credentials are stored
    checkStoredCredentials();

    // Set default date to today
    const today = new Date().toISOString().split('T')[0];
    orderDateInput.value = today;
    
    // Set up credential management
    setupCredentialManagement();

    // Extract items from Gmail
    extractBtn.addEventListener('click', async function() {
        if (!orderDateInput.value) {
            showStatus('Please enter an order date', 'error');
            return;
        }

        try {
            showStatus('Extracting items from Gmail...', 'info');
            extractBtn.disabled = true;

            // Get the active tab
            const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
            
            if (!tab.url.includes('mail.google.com')) {
                showStatus('Please navigate to Gmail first', 'error');
                extractBtn.disabled = false;
                return;
            }

            // First, try to inject the content script if it's not already there
            try {
                await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    files: ['content.js']
                });
                console.log('Content script injected successfully');
            } catch (injectError) {
                console.log('Content script already injected or injection failed:', injectError);
            }

            // Wait a moment for the script to initialize
            await new Promise(resolve => setTimeout(resolve, 100));

            // First, ping the content script to make sure it's ready
            let response;
            try {
                response = await chrome.tabs.sendMessage(tab.id, {
                    action: 'ping'
                });
                console.log('Content script ping response:', response);
            } catch (pingError) {
                console.error('Content script ping failed:', pingError);
                showStatus('Content script not ready. Please refresh the Gmail page and try again.', 'error');
                extractBtn.disabled = false;
                return;
            }

            // Reset any cached state
            try {
                await chrome.tabs.sendMessage(tab.id, {
                    action: 'reset'
                });
                console.log('Content script reset successful');
            } catch (resetError) {
                console.log('Content script reset failed:', resetError);
            }

            // Send message to content script to extract table data
            response = await chrome.tabs.sendMessage(tab.id, {
                action: 'extractTableData'
            });

            if (response && response.success) {
                extractedData = response;
                displayItems(extractedData);
                const itemCount = extractedData.items ? extractedData.items.length : 0;
                const feeCount = extractedData.fees ? extractedData.fees.length : 0;
                const orderCount = extractedData.orders ? extractedData.orders.length : 0;
                showStatus(`Successfully extracted ${itemCount} items, ${feeCount} fee sets from ${orderCount} orders`, 'success');
                sendBtn.disabled = false;
            } else {
                showStatus(response?.error || 'Failed to extract items. Please make sure you are viewing an Instamart order email.', 'error');
            }
        } catch (error) {
            console.error('Error extracting items:', error);
            showStatus('Error extracting items. Make sure you are on Gmail and have selected a table.', 'error');
        } finally {
            extractBtn.disabled = false;
        }
    });

    // Send items to webhook
    sendBtn.addEventListener('click', async function() {
        if (!extractedData.items || extractedData.items.length === 0) {
            showStatus('No items to send. Please extract items first.', 'error');
            return;
        }

        if (!orderDateInput.value) {
            showStatus('Please enter an order date', 'error');
            return;
        }
        
        // Check if credentials are available
        try {
            const result = await chrome.storage.sync.get(['webhookCredentials']);
            if (!result.webhookCredentials) {
                showStatus('Please set up your webhook credentials first', 'error');
                credentialsSection.style.display = 'block';
                return;
            }
        } catch (error) {
            showStatus('Failed to check credentials', 'error');
            return;
        }

        try {
            showStatus('Sending data to webhook...', 'info');
            sendBtn.disabled = true;

            const payload = {
                orderDate: orderDateInput.value,
                items: extractedData.items,
                fees: extractedData.fees,
                timestamp: new Date().toISOString(),
                source: 'instamart-browser-plugin'
            };

            // Send to background script for webhook call
            const response = await chrome.runtime.sendMessage({
                action: 'sendToWebhook',
                webhookUrl: WEBHOOK_URL,
                payload: payload
            });

            if (response.success) {
                showStatus('Data sent to webhook successfully!', 'success');
                // Clear extracted data after successful send
                extractedData = { items: [], fees: [], orders: [] };
                displayItems(extractedData);
                sendBtn.disabled = true;
            } else {
                showStatus(`Failed to send data: ${response.error}`, 'error');
            }
        } catch (error) {
            console.error('Error sending to webhook:', error);
            showStatus('Error sending data to webhook', 'error');
        } finally {
            sendBtn.disabled = false;
        }
    });

    function showStatus(message, type) {
        statusDiv.textContent = message;
        statusDiv.className = `status-message ${type}`;
        
        // Auto-hide success messages after 3 seconds
        if (type === 'success') {
            setTimeout(() => {
                statusDiv.className = 'status-message';
            }, 3000);
        }
    }
    
    async function checkStoredCredentials() {
        try {
            const result = await chrome.storage.sync.get(['webhookCredentials']);
            if (result.webhookCredentials) {
                console.log('Credentials found in storage');
                // Hide credentials section if credentials are stored
                credentialsSection.style.display = 'none';
            } else {
                console.log('No credentials found, showing setup');
                // Show credentials section if no credentials are stored
                credentialsSection.style.display = 'block';
                showStatus('Please enter your webhook credentials to get started', 'info');
            }
        } catch (error) {
            console.error('Failed to check stored credentials:', error);
            credentialsSection.style.display = 'block';
        }
    }
    
    function setupCredentialManagement() {
        // Save credentials button
        saveCredentialsBtn.addEventListener('click', async function() {
            const username = webhookUsernameInput.value.trim();
            const password = webhookPasswordInput.value.trim();
            
            if (!username || !password) {
                showStatus('Please enter both username and password', 'error');
                return;
            }
            
            try {
                const credentials = {
                    username: username,
                    password: password
                };
                
                await chrome.storage.sync.set({ webhookCredentials: credentials });
                console.log('Credentials saved successfully');
                
                // Hide credentials section
                credentialsSection.style.display = 'none';
                
                // Clear input fields
                webhookUsernameInput.value = '';
                webhookPasswordInput.value = '';
                
                showStatus('Credentials saved successfully!', 'success');
            } catch (error) {
                console.error('Failed to save credentials:', error);
                showStatus('Failed to save credentials', 'error');
            }
        });
    }

    function displayItems(data) {
        const items = data.items || [];
        const fees = data.fees || [];
        const orders = data.orders || [];
        
        if (items.length === 0 && fees.length === 0) {
            itemsPreviewDiv.innerHTML = '<div style="color: #6c757d; text-align: center; padding: 20px;">No data extracted yet</div>';
            itemCountDiv.textContent = '';
            return;
        }

        const itemCount = items.length;
        const feeCount = fees.length;
        const orderCount = orders.length;
        itemCountDiv.textContent = `${itemCount} items, ${feeCount} fee sets from ${orderCount} orders`;
        
        let html = '';
        
        // Display items (all items combined)
        if (items.length > 0) {
            html += '<div style="margin-bottom: 15px;"><strong>All Items:</strong></div>';
            html += items.map(item => {
                return `
                    <div class="item-row">
                        <span class="item-name">${item.name || 'Unknown Item'}</span>
                        <span class="item-details">
                            ${item.quantity ? `Qty: ${item.quantity}` : ''}
                            ${item.price ? ` | ₹${item.price}` : ''}
                        </span>
                    </div>
                `;
            }).join('');
        }
        
        // Display fees by email/order
        if (fees.length > 0) {
            html += '<div style="margin: 15px 0 10px 0; padding-top: 10px; border-top: 1px solid #e9ecef;"><strong>Fees by Order:</strong></div>';
            
            fees.forEach((feeSet, index) => {
                html += `<div style="margin-bottom: 10px;"><strong>Order ${feeSet.emailIndex}:</strong></div>`;
                html += Object.values(feeSet.fees).map(fee => {
                    return `
                        <div class="item-row" style="margin-left: 15px;">
                            <span class="item-name">${fee.name}</span>
                            <span class="item-details">₹${fee.amount}</span>
                        </div>
                    `;
                }).join('');
            });
        }

        itemsPreviewDiv.innerHTML = html;
    }

    // Initialize display
    displayItems({ items: [], fees: [], orders: [] });
});
