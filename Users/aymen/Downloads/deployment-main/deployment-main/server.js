const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const qrcode = require('qrcode');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3001;

// Production environment check
const isProduction = process.env.NODE_ENV === 'production';

// Aggressive memory monitoring function
function logMemoryUsage() {
  const used = process.memoryUsage();
  const rssMB = Math.round(used.rss / 1024 / 1024);
  const heapMB = Math.round(used.heapUsed / 1024 / 1024);
  
  console.log(`[Memory] RSS: ${rssMB}MB, Heap: ${heapMB}MB, External: ${Math.round(used.external / 1024 / 1024)}MB`);
  
  // EXTREME garbage collection for 512MB limit with session spike protection
  if (isProduction) {
    // Force GC if heap > 25MB (extreme threshold for session spikes)
    if (used.heapUsed > 25 * 1024 * 1024) {
      if (global.gc) {
        global.gc();
        console.log(`[Memory] AGGRESSIVE GC triggered at ${heapMB}MB heap`);
      }
    }
    
    // Emergency GC if RSS > 50MB (extreme conservative for session protection)
    if (used.rss > 50 * 1024 * 1024) {
      if (global.gc) {
        global.gc();
        global.gc(); // Double GC for emergency
        console.log(`[Memory] EMERGENCY GC triggered at ${rssMB}MB RSS`);
      }
    }
    
    // Critical GC if RSS > 100MB (prevent session spike crash)
    if (used.rss > 100 * 1024 * 1024) {
      if (global.gc) {
        global.gc();
        global.gc();
        global.gc(); // Triple GC for critical situation
        console.log(`[Memory] CRITICAL GC triggered at ${rssMB}MB RSS - SESSION SPIKE PROTECTION`);
      }
    }
    
    // Ultra-critical GC if RSS > 200MB (danger zone)
    if (used.rss > 200 * 1024 * 1024) {
      if (global.gc) {
        global.gc();
        global.gc();
        global.gc();
        global.gc(); // Quad GC for ultra-critical
        console.log(`[Memory] ULTRA-CRITICAL GC triggered at ${rssMB}MB RSS - DANGER ZONE`);
      }
    }
    
    // Emergency cleanup if RSS > 300MB (session spike emergency)
    if (used.rss > 300 * 1024 * 1024) {
      if (global.gc) {
        for (let i = 0; i < 8; i++) {
          global.gc(); // 8x GC - session spike emergency
        }
        console.log(`[Memory] SESSION SPIKE EMERGENCY at ${rssMB}MB RSS - 8x GC EXECUTED!`);
      }
    }
    
    // Last resort cleanup if RSS > 400MB (imminent crash)
    if (used.rss > 400 * 1024 * 1024) {
      if (global.gc) {
        for (let i = 0; i < 15; i++) {
          global.gc(); // 15x GC - desperate measure
        }
        console.log(`[Memory] IMMINENT CRASH PREVENTION at ${rssMB}MB RSS - 15x GC EXECUTED!`);
      }
    }
    
    // Final emergency if RSS > 500MB (about to crash)
    if (used.rss > 500 * 1024 * 1024) {
      if (global.gc) {
        for (let i = 0; i < 20; i++) {
          global.gc(); // 20x GC - last resort
        }
        console.log(`[Memory] FINAL EMERGENCY at ${rssMB}MB RSS - 20x GC EXECUTED - CRASH IMMINENT!`);
      }
    }
  }
}

// Monitor memory every 2 seconds in production (extreme frequency for 512MB limit)
if (isProduction) {
  setInterval(logMemoryUsage, 2000);
}

// Middleware
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Increase limit for PDF data
app.use(express.static('public'));

// Create temp directory for PDF files if it doesn't exist
const tempDir = path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
  fs.mkdirSync(tempDir, { recursive: true });
}

// Cleanup function for temp files
function cleanupTempFile(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`[Cleanup] Removed temp file: ${filePath}`);
      
      // Force garbage collection after file cleanup in production
      if (isProduction && global.gc) {
        global.gc();
      }
    }
  } catch (error) {
    console.error(`[Cleanup] Error removing temp file ${filePath}:`, error);
  }
}

// Enhanced cleanup for memory management
function forceCleanup() {
  try {
    // Clean all temp files
    const files = fs.readdirSync(tempDir);
    files.forEach(file => {
      if (file.endsWith('.pdf')) {
        cleanupTempFile(path.join(tempDir, file));
      }
    });
    
    // Force garbage collection
    if (global.gc) {
      global.gc();
      console.log('[Cleanup] Forced cleanup and garbage collection completed');
    }
  } catch (error) {
    console.error('[Cleanup] Error during force cleanup:', error);
  }
}

// Run cleanup every 5 minutes in production
if (isProduction) {
  setInterval(forceCleanup, 5 * 60 * 1000);
}

// WhatsApp client
let client = null;
let isReady = false;
let qrCodeData = null;

// Initialize WhatsApp client with retry logic
function initializeWhatsApp(retryCount = 0) {
  const maxRetries = 3;
  
  console.log(`[WhatsApp] Initializing client (attempt ${retryCount + 1}/${maxRetries + 1})`);
  
  // Ensure auth directory exists and has proper permissions
  const authDir = path.join(__dirname, '.wwebjs_auth');
  if (!fs.existsSync(authDir)) {
    fs.mkdirSync(authDir, { recursive: true });
    console.log('[WhatsApp] Created auth directory:', authDir);
  } else {
    console.log('[WhatsApp] Auth directory exists:', authDir);
    // List contents to debug
    try {
      const contents = fs.readdirSync(authDir);
      console.log('[WhatsApp] Auth directory contents:', contents.length, 'items');
    } catch (error) {
      console.error('[WhatsApp] Error reading auth directory:', error);
    }
  }
  
  client = new Client({
    authStrategy: new LocalAuth({
      clientId: "igarage360-whatsapp",
      dataPath: "./.wwebjs_auth"
    }),
    puppeteer: {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
        '--disable-web-security',
        '--disable-features=VizDisplayCompositor',
        '--disable-extensions',
        '--disable-default-apps',
        '--disable-translate',
        '--disable-sync',
        '--disable-background-networking',
        '--disable-background-sync',
        '--disable-client-side-phishing-detection',
        '--no-default-browser-check',
        '--memory-pressure-off',
        '--disable-backgrounding-occluded-windows',
        '--disable-renderer-backgrounding',
        '--disable-background-timer-throttling',
        '--disable-ipc-flooding-protection',
        // Ultra memory optimization flags for Chromium
        '--max_old_space_size=50',
        '--disable-features=TranslateUI',
        '--disable-features=BlinkGenPropertyTrees',
        '--disable-ipc-flooding-protection',
        '--disable-renderer-accessibility',
        '--disable-speech-api',
        '--disable-file-system',
        '--disable-presentation-api',
        '--disable-permissions-api',
        '--disable-notification-api',
        '--disable-midi-api',
        '--aggressive-cache-discard',
        '--memory-pressure-off',
        // Chromium-specific memory optimizations
        '--disable-component-extensions-with-background-pages',
        '--disable-default-apps',
        '--disable-desktop-notifications',
        '--disable-domain-reliability',
        '--disable-features=AudioServiceOutOfProcess',
        '--disable-features=VizDisplayCompositor',
        '--disable-hang-monitor',
        '--disable-prompt-on-repost',
        '--disable-sync',
        '--no-crash-upload',
        '--no-default-browser-check',
        '--no-first-run',
        '--disable-logging',
        '--disable-gpu-sandbox'
      ],
      executablePath: isProduction ? '/usr/bin/chromium-browser' : undefined,
      defaultViewport: { width: 800, height: 600 }, // Smaller viewport = less memory
      timeout: 300000,
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
      ignoreDefaultArgs: false
    }
  });

  client.on('qr', async (qr) => {
    console.log('[WhatsApp] QR Code received from WhatsApp Web');
    console.log('[WhatsApp] QR Code length:', qr.length);
    
    // Emergency memory cleanup before QR generation
    if (isProduction && global.gc) {
      console.log('[Memory] Pre-QR cleanup...');
      global.gc();
      global.gc();
    }
    
    try {
      qrCodeData = await qrcode.toDataURL(qr);
      console.log('[WhatsApp] QR Code image generated successfully');
      console.log('[WhatsApp] Visit your app URL to scan the QR code');
      
      // Set a timeout to detect stuck authentication
      setTimeout(() => {
        if (!isReady && qrCodeData) {
          console.log('[WhatsApp] ⚠️  QR code has been active for 2 minutes without authentication');
          console.log('[WhatsApp] This might indicate a session storage issue');
        }
      }, 120000); // 2 minutes
      
    } catch (error) {
      console.error('[WhatsApp] Error generating QR code image:', error);
      qrCodeData = qr; // Fallback to raw QR string
    }
  });

  client.on('ready', () => {
    console.log('[WhatsApp] 🚀 Client is ready and fully operational!');
    isReady = true;
    qrCodeData = null;
    
    // Force aggressive garbage collection after ready state
    if (isProduction && global.gc) {
      console.log('[Memory] Forcing GC after ready state...');
      global.gc();
      global.gc(); // Double GC for session finalization
      
      // Log memory after ready cleanup
      const used = process.memoryUsage();
      console.log(`[Memory] Post-ready cleanup - RSS: ${Math.round(used.rss / 1024 / 1024)}MB, Heap: ${Math.round(used.heapUsed / 1024 / 1024)}MB`);
    }
    
    console.log('[WhatsApp] 🎯 Authentication complete - server ready to send messages!');
  });

  // Handle incoming messages for quotation responses (with button support)
  client.on('message', async (message) => {
    try {
      console.log(`[WhatsApp] Received message from ${message.from}: ${message.body}`);
      console.log(`[WhatsApp] Message type: ${message.type}`);
      
      let responseText = '';
      let isButtonResponse = false;
      
      // Handle button responses
      if (message.type === 'buttons_response') {
        const buttonId = message.selectedButtonId;
        console.log(`[WhatsApp] Button clicked: ${buttonId}`);
        
        switch (buttonId) {
          case 'approve_quotation':
            responseText = 'yes';
            isButtonResponse = true;
            break;
          case 'reject_quotation':
            responseText = 'no';
            isButtonResponse = true;
            break;
          default:
            console.log(`[WhatsApp] Unknown button ID: ${buttonId}`);
            return;
        }
        
        console.log(`[WhatsApp] Button response converted to: ${responseText}`);
      } else {
        // Handle regular text messages
        responseText = message.body;
      }
      
      // Check if this is a quotation response (text or button)
      const messageText = responseText.toLowerCase().trim();
      const isYesResponse = messageText === 'yes' || messageText === 'y' || messageText === 'accept' || messageText === 'approve';
      const isNoResponse = messageText === 'no' || messageText === 'n' || messageText === 'reject' || messageText === 'decline';
      
      if (isYesResponse || isNoResponse) {
        // Extract phone number
        const phoneNumber = message.from.replace('@c.us', '');
        
        // Extract quotation ID from the conversation history
        let quotationId = null;
        
        try {
          // Get the chat to access message history
          const chat = await message.getChat();
          const messages = await chat.fetchMessages({ limit: 50 });
          
          // Look for the most recent message from us that contains a quotation reference
          for (const msg of messages.reverse()) {
            if (msg.fromMe && msg.body) {
              // Look for quotation ID pattern in our sent messages
              const quotationIdMatch = msg.body.match(/🆔\s*\*Ref:\s*([a-f0-9-]{36})\*/i);
              if (quotationIdMatch) {
                quotationId = quotationIdMatch[1];
                console.log(`[WhatsApp] Found quotation ID in message history: ${quotationId}`);
                break;
              }
            }
          }
          
          if (!quotationId) {
            console.log(`[WhatsApp] No quotation ID found in message history, will use phone number fallback`);
          }
        } catch (error) {
          console.error('[WhatsApp] Error extracting quotation ID from chat history:', error);
        }
        
        // Call webhook to notify main application
        const webhookUrl = process.env.QUOTATION_WEBHOOK_URL;
        
        if (!webhookUrl) {
          console.log(`[WhatsApp] ⚠️  No webhook URL configured - skipping webhook call`);
          console.log(`[WhatsApp] Set QUOTATION_WEBHOOK_URL environment variable to enable webhook notifications`);
          console.log(`[WhatsApp] Processed quotation response: ${isYesResponse ? 'approved' : 'rejected'} from ${phoneNumber}`);
          return;
        }
        
        console.log(`[WhatsApp] Calling webhook: ${webhookUrl}`);
        console.log(`[WhatsApp] Webhook payload:`, {
          phone: phoneNumber,
          response: isYesResponse ? 'approved' : 'rejected',
          message: isButtonResponse ? `Button: ${responseText}` : message.body,
          timestamp: new Date().toISOString(),
          quotationId: quotationId,
          isButtonResponse: isButtonResponse
        });
        
        try {
          const webhookResult = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              phone: phoneNumber,
              response: isYesResponse ? 'approved' : 'rejected',
              message: isButtonResponse ? `Button: ${responseText}` : message.body,
              timestamp: new Date().toISOString(),
              quotationId: quotationId,
              isButtonResponse: isButtonResponse
            }),
            timeout: 10000 // 10 second timeout
          });
          
          if (webhookResult.ok) {
            console.log(`[WhatsApp] ✅ Webhook call successful: ${webhookResult.status}`);
            
            // Get quotation details from webhook response for confirmation message
            try {
              const webhookResponseData = await webhookResult.json();
              console.log(`[WhatsApp] Webhook response data:`, webhookResponseData);
              
              // Extract quotation details from response
              const quotationNumber = webhookResponseData?.quotation?.quotation_number || 'N/A';
              const garageName = webhookResponseData?.garage?.name || 'iGarage360';
              
              console.log(`[WhatsApp] Using quotation number: ${quotationNumber}, garage: ${garageName}`);
              
              // Send confirmation message back to customer with actual details
              const confirmationMessage = isYesResponse 
                ? `✅ *Quotation Approved!*\n\nThank you for approving quotation *${quotationNumber}*.\n\nWe will proceed with your request and contact you soon with the next steps.\n\n*${garageName} Team*`
                : `❌ *Quotation Rejected*\n\nWe understand that quotation *${quotationNumber}* doesn't meet your requirements.\n\nOur team will review your feedback and may contact you with a revised offer.\n\nThank you for considering our services.\n\n*${garageName} Team*`;
              
              try {
                console.log(`[WhatsApp] Sending confirmation message for ${isYesResponse ? 'approval' : 'rejection'}`);
                await client.sendMessage(message.from, confirmationMessage);
                console.log(`[WhatsApp] ✅ Confirmation message sent successfully`);
              } catch (msgError) {
                console.error(`[WhatsApp] ❌ Failed to send confirmation message:`, msgError);
              }
              
            } catch (responseError) {
              console.error(`[WhatsApp] ❌ Error parsing webhook response:`, responseError);
              
              // Fallback confirmation message if webhook response parsing fails
              const fallbackMessage = isYesResponse 
                ? `✅ *Quotation Approved!*\n\nThank you for approving your quotation.\n\nWe will proceed with your request and contact you soon with the next steps.\n\n*iGarage360 Team*`
                : `❌ *Quotation Rejected*\n\nWe understand that your quotation doesn't meet your requirements.\n\nOur team will review your feedback and may contact you with a revised offer.\n\nThank you for considering our services.\n\n*iGarage360 Team*`;
              
              try {
                console.log(`[WhatsApp] Sending fallback confirmation message`);
                await client.sendMessage(message.from, fallbackMessage);
                console.log(`[WhatsApp] ✅ Fallback confirmation message sent successfully`);
              } catch (msgError) {
                console.error(`[WhatsApp] ❌ Failed to send fallback confirmation message:`, msgError);
              }
            }
            
          } else {
            console.log(`[WhatsApp] ⚠️  Webhook call failed: ${webhookResult.status} - ${webhookResult.statusText}`);
          }
          
          console.log(`[WhatsApp] Processed quotation response: ${isYesResponse ? 'approved' : 'rejected'} from ${phoneNumber}`);
        } catch (error) {
          console.error(`[WhatsApp] ❌ Webhook call error:`, error.message);
          console.log(`[WhatsApp] Processed quotation response: ${isYesResponse ? 'approved' : 'rejected'} from ${phoneNumber} (webhook failed)`);
        }
      }
    } catch (error) {
      console.error('[WhatsApp] Error processing incoming message:', error);
    }
  });

  client.on('authenticated', () => {
    console.log('[WhatsApp] ✅ Client authenticated successfully');
    console.log('[WhatsApp] 💾 Session data saved, waiting for ready state...');
    
    // EXTREME cleanup after authentication (session spike mitigation)
    if (isProduction && global.gc) {
      console.log('[Memory] EXTREME cleanup after authentication...');
      
      // Massive rounds of GC to handle session memory spike
      for (let i = 0; i < 20; i++) {
        global.gc();
      }
      
      // Log memory after cleanup
      const used = process.memoryUsage();
      console.log(`[Memory] Post-auth cleanup - RSS: ${Math.round(used.rss / 1024 / 1024)}MB, Heap: ${Math.round(used.heapUsed / 1024 / 1024)}MB`);
      
      // If still high memory, do emergency cleanup
      if (used.rss > 150 * 1024 * 1024) {
        console.log('[Memory] EMERGENCY: Memory still high after auth, doing additional cleanup...');
        for (let i = 0; i < 15; i++) {
          global.gc();
        }
        
        // Check again
        const used2 = process.memoryUsage();
        console.log(`[Memory] After emergency cleanup - RSS: ${Math.round(used2.rss / 1024 / 1024)}MB, Heap: ${Math.round(used2.heapUsed / 1024 / 1024)}MB`);
      }
    }
  });

  client.on('disconnected', (reason) => {
    console.log(`[WhatsApp] ❌ Client disconnected - Reason: ${reason}`);
    console.log(`[WhatsApp] 🔄 This will trigger a restart...`);
    isReady = false;
    qrCodeData = null;
    
    // Log memory at disconnection
    const used = process.memoryUsage();
    console.log(`[Memory] At disconnection - RSS: ${Math.round(used.rss / 1024 / 1024)}MB, Heap: ${Math.round(used.heapUsed / 1024 / 1024)}MB`);
  });

  // Handle authentication failures
  client.on('auth_failure', (msg) => {
    console.error('[WhatsApp] ❌ Authentication failed:', msg);
    isReady = false;
    
    // Retry initialization after delay
    if (retryCount < maxRetries) {
      console.log(`[WhatsApp] Retrying initialization in 10 seconds...`);
      setTimeout(() => {
        initializeWhatsApp(retryCount + 1);
      }, 10000);
    } else {
      console.error('[WhatsApp] Max retries reached. Please check logs and restart service.');
    }
  });

  // Handle general errors
  client.on('error', (error) => {
    console.error('[WhatsApp] Client error:', error);
    
    // Retry initialization after delay
    if (retryCount < maxRetries) {
      console.log(`[WhatsApp] Retrying initialization in 15 seconds...`);
      setTimeout(() => {
        initializeWhatsApp(retryCount + 1);
      }, 15000);
    } else {
      console.error('[WhatsApp] Max retries reached. Please check logs and restart service.');
    }
  });

  // Add loading event to track progress
  client.on('loading_screen', (percent, message) => {
    console.log(`[WhatsApp] Loading: ${percent}% - ${message}`);
    
    // Emergency cleanup at critical loading points
    if (percent >= 75 && isProduction && global.gc) {
      console.log('[Memory] Pre-auth emergency cleanup...');
      global.gc();
      global.gc();
      global.gc(); // Triple cleanup before authentication
    }
    
    // If loading reaches 100%, we should see authentication soon
    if (percent === 100) {
      console.log('[WhatsApp] 🎯 Loading complete - PREPARING FOR AUTHENTICATION...');
      console.log('[WhatsApp] ⚠️  Memory spike expected during session save...');
      
      // Final emergency cleanup before authentication
      if (isProduction && global.gc) {
        console.log('[Memory] FINAL cleanup before authentication...');
        global.gc();
        global.gc();
        global.gc();
        global.gc(); // Quad cleanup
      }
    }
  });

  // Add change_state event to track connection states
  client.on('change_state', (state) => {
    console.log(`[WhatsApp] State changed to: ${state}`);
  });

  // Add session event debugging
  client.on('remote_session_saved', () => {
    console.log('[WhatsApp] 💾 Remote session saved successfully');
  });

  // Add more detailed auth events
  client.on('code_change', (hasCode) => {
    console.log(`[WhatsApp] 🔄 Code change detected - Has code: ${hasCode}`);
  });

  // Initialize with error handling
  try {
    console.log('[WhatsApp] Starting client initialization...');
    client.initialize();
    console.log('[WhatsApp] Client initialization started successfully');
  } catch (error) {
    console.error('[WhatsApp] Failed to initialize client:', error);
    
    if (retryCount < maxRetries) {
      console.log(`[WhatsApp] Retrying initialization in 20 seconds...`);
      setTimeout(() => {
        initializeWhatsApp(retryCount + 1);
      }, 20000);
    } else {
      console.error('[WhatsApp] Max retries reached. Service may be unstable.');
    }
  }
}

// API Routes

// Serve QR page
app.get('/', async (req, res) => {
  try {
    const statusHtml = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>WhatsApp QR Code - iGarage360</title>
        <style>
            body { font-family: Arial, sans-serif; max-width: 600px; margin: 50px auto; padding: 20px; text-align: center; background-color: #f5f5f5; }
            .container { background: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
            .qr-code { margin: 20px 0; padding: 20px; background: #f9f9f9; border-radius: 8px; }
            .status { padding: 10px; margin: 10px 0; border-radius: 5px; font-weight: bold; }
            .status.ready { background-color: #d4edda; color: #155724; border: 1px solid #c3e6cb; }
            .status.waiting { background-color: #fff3cd; color: #856404; border: 1px solid #ffeaa7; }
            .status.error { background-color: #f8d7da; color: #721c24; border: 1px solid #f5c6cb; }
            .refresh-btn { background: #007bff; color: white; border: none; padding: 10px 20px; border-radius: 5px; cursor: pointer; margin: 10px; }
            .refresh-btn:hover { background: #0056b3; }
        </style>
    </head>
    <body>
        <div class="container">
            <h1>🔗 WhatsApp Web Authentication</h1>
            <p>Scan the QR code below with your WhatsApp mobile app</p>
            
            <div id="status" class="status ${isReady ? 'ready' : 'waiting'}">
                ${isReady ? '✅ WhatsApp is connected and ready!' : '📱 Scan QR code with your WhatsApp mobile app'}
            </div>
            
            <div id="qr-container" class="qr-code">
                ${isReady ? '<p style="color: green;">✅ Authentication successful!</p>' : 
                  qrCodeData ? `<img src="${qrCodeData}" alt="WhatsApp QR Code" style="max-width: 300px;">` : 
                  '<p>⏳ Generating QR code...</p>'}
            </div>
            
            <button class="refresh-btn" onclick="window.location.reload()">Refresh Status</button>
            
            <div style="margin-top: 30px; font-size: 14px; color: #666;">
                <h3>Instructions:</h3>
                <ol style="text-align: left;">
                    <li>Open WhatsApp on your phone</li>
                    <li>Go to Settings → Linked Devices</li>
                    <li>Tap "Link a Device"</li>
                    <li>Scan the QR code above</li>
                </ol>
            </div>
        </div>
        
        <script>
            // Auto-refresh every 5 seconds if not ready
            ${!isReady ? 'setTimeout(() => window.location.reload(), 5000);' : ''}
        </script>
    </body>
    </html>
    `;
    
    res.send(statusHtml);
  } catch (error) {
    console.error('Error serving QR page:', error);
    res.status(500).send('Error loading QR page');
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    whatsapp_ready: isReady,
    has_qr: !!qrCodeData
  });
});

// Get QR code for authentication
app.get('/qr', (req, res) => {
  if (isReady) {
    return res.json({ 
      success: true, 
      message: 'WhatsApp is already authenticated',
      qr: null 
    });
  }

  if (qrCodeData) {
    return res.json({ 
      success: true, 
      qr: qrCodeData 
    });
  }

  res.json({ 
    success: false, 
    message: 'QR code not available yet. Please wait...' 
  });
});

// Send message endpoint with PDF attachment support (optimized for memory)
app.post('/send-message', async (req, res) => {
  try {
    const { phone, message, pdfData, pdfPath, quotation_number } = req.body;
    
    if (!isReady) {
      return res.status(503).json({ 
        success: false, 
        error: 'WhatsApp client not ready. Please scan QR code first.' 
      });
    }

    if (!phone || !message) {
      return res.status(400).json({ 
        success: false, 
        error: 'Phone number and message are required' 
      });
    }

    // Format phone number (remove any non-digits and add country code if needed)
    let formattedPhone = phone.replace(/\D/g, '');
    if (!formattedPhone.startsWith('216')) {
      formattedPhone = '216' + formattedPhone;
    }
    formattedPhone += '@c.us';

    console.log(`[WhatsApp] Sending message to ${formattedPhone}: ${message.substring(0, 50)}...`);
    console.log(`[WhatsApp] PDF data received:`, pdfData ? 'Yes' : 'No');
    if (pdfData) {
      console.log(`[WhatsApp] PDF data length:`, pdfData.length);
    }
    
    let messageId = null;
    
    // Send regular message (buttons removed for memory optimization)
    if (pdfData) {
        // Send with PDF attachment (existing PDF functionality)
        // Clean and process base64 PDF data with memory management
        let cleanBase64 = pdfData;
        cleanBase64 = cleanBase64.replace(/^data:application\/pdf;filename=generated\.pdf;base64,/, '');
        cleanBase64 = cleanBase64.replace(/^data:application\/pdf;base64,/, '');
        cleanBase64 = cleanBase64.replace(/\s/g, '');
        
        console.log(`[WhatsApp] Regular message - Original PDF data length: ${pdfData.length}`);
        console.log(`[WhatsApp] Regular message - Cleaned PDF data length: ${cleanBase64.length}`);
        
        // Force GC before buffer creation
        if (isProduction && global.gc) {
          global.gc();
        }
        
        const pdfBuffer = Buffer.from(cleanBase64, 'base64');
        console.log(`[WhatsApp] Regular message - PDF buffer size: ${pdfBuffer.length} bytes`);
        
        // Clear base64 string from memory immediately
        cleanBase64 = null;
        
        const timestamp = Date.now();
        const safeQuotationNumber = quotation_number ? quotation_number.replace(/[^a-zA-Z0-9_-]/g, '_') : timestamp;
        const tempFileName = `${safeQuotationNumber}.pdf`;
        const tempFilePath = path.join(tempDir, tempFileName);
        
        fs.writeFileSync(tempFilePath, pdfBuffer);
        console.log(`[WhatsApp] Regular message - PDF file written to: ${tempFilePath}`);
        
        const media = MessageMedia.fromFilePath(tempFilePath);
        media.filename = `📄 ${safeQuotationNumber} - Quotation.pdf`;
        
        // Verify file exists and has content
        const fileStats = fs.statSync(tempFilePath);
        console.log(`[WhatsApp] Regular message - PDF file size on disk: ${fileStats.size} bytes`);
        
        const sentMessage = await client.sendMessage(formattedPhone, message, { media });
        messageId = sentMessage.id._serialized;
        
        // Cleanup temp file immediately
        cleanupTempFile(tempFilePath);
        
      } else if (pdfPath) {
        // Handle file path (legacy support)
        console.log(`[WhatsApp] Sending PDF attachment: ${pdfPath}`);
        const media = MessageMedia.fromFilePath(pdfPath);
        const sentMessage = await client.sendMessage(formattedPhone, message, { media });
        messageId = sentMessage.id._serialized;
        
      } else {
        // Send text-only message (existing functionality)
        const sentMessage = await client.sendMessage(formattedPhone, message);
        messageId = sentMessage.id._serialized;
      }
    
    res.json({ 
      success: true, 
      messageId: messageId,
      phone: formattedPhone,
      buttonsEnabled: false, // Buttons removed for memory optimization
      attachmentSent: !!(pdfData || pdfPath)
    });
    
  } catch (error) {
    console.error('[WhatsApp] Error sending message:', error);
    
    // Fallback: try sending basic text message
    try {
      console.log(`[WhatsApp] Attempting fallback to basic message`);
      const fallbackMessage = await client.sendMessage(formattedPhone, message);
      res.json({
        success: true,
        messageId: fallbackMessage.id._serialized,
        phone: formattedPhone,
        buttonsEnabled: false,
        attachmentSent: false,
        warning: 'PDF failed, sent basic message',
        error: error.message
      });
    } catch (fallbackError) {
      res.status(500).json({ 
        success: false, 
        error: `Both enhanced and fallback sending failed: ${error.message}` 
      });
    }
  }
});

// Get client status
app.get('/status', (req, res) => {
  res.json({
    ready: isReady,
    hasQR: !!qrCodeData,
    authenticated: isReady
  });
});

// Restart client
app.post('/restart', async (req, res) => {
  try {
    if (client) {
      await client.destroy();
    }
    isReady = false;
    qrCodeData = null;
    
    setTimeout(() => {
      initializeWhatsApp();
    }, 2000);

    res.json({ success: true, message: 'WhatsApp client restarting...' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Start server
const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`WhatsApp Web Server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
  console.log(`QR Code: http://localhost:${PORT}/qr`);
  
  // Initialize WhatsApp client
  initializeWhatsApp();
});

// Configure server timeouts for Render.com
server.keepAliveTimeout = 120000; // 120 seconds
server.headersTimeout = 120000; // 120 seconds

// Lightweight keep-alive system to prevent Render free tier from spinning down
if (isProduction) {
  const keepAlive = () => {
    const http = require('http');
    const options = {
      hostname: '0.0.0.0',
      port: PORT,
      path: '/health',
      method: 'GET',
      timeout: 5000 // 5 second timeout
    };

    const req = http.request(options, (res) => {
      console.log(`[Keep-Alive] Self-ping successful: ${res.statusCode}`);
      // Force garbage collection after keep-alive ping
      if (global.gc) {
        global.gc();
      }
    });

    req.on('error', (err) => {
      console.log(`[Keep-Alive] Self-ping error: ${err.message}`);
    });

    req.on('timeout', () => {
      console.log('[Keep-Alive] Self-ping timeout');
      req.destroy();
    });

    req.end();
  };

  // Ping every 14 minutes (Render spins down after 15 minutes of inactivity)
  setInterval(keepAlive, 14 * 60 * 1000);
  console.log('[Keep-Alive] Memory-optimized self-ping system started - pinging every 14 minutes');
}


// Graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down WhatsApp Web Server...');
  
  // Clean up all temp files
  try {
    const files = fs.readdirSync(tempDir);
    files.forEach(file => {
      if (file.endsWith('.pdf')) {
        cleanupTempFile(path.join(tempDir, file));
      }
    });
  } catch (error) {
    console.error('[Cleanup] Error during shutdown cleanup:', error);
  }
  
  if (client) {
    await client.destroy();
  }
  process.exit(0);
});
