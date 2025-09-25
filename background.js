import { WEBHOOK_URL } from './constants.js';

// Background script for webhook communication
console.log('Instamart background script loaded');


// Function to load credentials
async function loadCredentials() {
    try {
        const result = await chrome.storage.sync.get(['webhookCredentials']);
        if (result.webhookCredentials) {
            console.log('Credentials loaded from storage');
            return result.webhookCredentials;
        }
    } catch (error) {
        console.log('No stored credentials found');
    }
    
    throw new Error('Webhook credentials not found. Please set up your credentials in the extension popup.');
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'sendToWebhook') {
        sendToWebhook(request.webhookUrl, request.payload)
            .then(response => {
                sendResponse({ success: true, response: response });
            })
            .catch(error => {
                console.error('Webhook error:', error);
                sendResponse({ 
                    success: false, 
                    error: error.message || 'Failed to send data to webhook'
                });
            });
        return true; // Keep message channel open for async response
    }
    
    // Handle credentials check
    if (request.action === 'checkCredentials') {
        loadCredentials()
            .then(credentials => {
                sendResponse({ success: true, hasCredentials: true });
            })
            .catch(error => {
                sendResponse({ success: false, hasCredentials: false, error: error.message });
            });
        return true;
    }
});

async function sendToWebhook(webhookUrl, payload) {
    try {
        console.log('Sending to webhook:', webhookUrl);
        console.log('Payload:', payload);

        // Load credentials
        const credentials = await loadCredentials();
        
        // Create basic auth header
        const username = credentials.username;
        const password = credentials.password;
        const authString = btoa(`${username}:${password}`);

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'Instamart-Browser-Plugin/1.0',
                'Authorization': `Basic ${authString}`
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const responseData = await response.text();
        console.log('Webhook response:', responseData);

        return {
            status: response.status,
            statusText: response.statusText,
            data: responseData
        };
    } catch (error) {
        console.error('Webhook request failed:', error);
        
        // Provide more specific error messages
        if (error.name === 'TypeError' && error.message.includes('fetch')) {
            throw new Error('Network error: Unable to reach the webhook URL. Please check the URL and your internet connection.');
        } else if (error.message.includes('CORS')) {
            throw new Error('CORS error: The webhook server needs to allow requests from browser extensions.');
        } else {
            throw error;
        }
    }
}

// Handle extension installation
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        console.log('Instamart extension installed');
        
        // Set default settings
        chrome.storage.sync.set({
            webhookUrl: '',
            lastUsed: new Date().toISOString()
        });
    }
});

// Handle extension startup
chrome.runtime.onStartup.addListener(() => {
    console.log('Instamart extension started');
});
