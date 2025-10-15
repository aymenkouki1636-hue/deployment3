// WhatsApp Interactive Buttons Enhancement
// Adds YES/NO buttons to quotation messages while maintaining backward compatibility

const { Client, MessageMedia, Buttons } = require('whatsapp-web.js');

/**
 * Enhanced send message function with interactive buttons support
 * Maintains full backward compatibility with existing text-only messages
 */
async function sendMessageWithButtons(client, chatId, message, pdfData = null, enableButtons = false) {
  try {
    console.log(`[WhatsApp Buttons] Sending message to ${chatId}`);
    console.log(`[WhatsApp Buttons] Buttons enabled: ${enableButtons}`);
    console.log(`[WhatsApp Buttons] PDF data available: ${pdfData ? 'Yes' : 'No'}`);

    let messageId;

    // Check if this is a quotation message that should have buttons
    const isQuotationMessage = message.includes('*Total:') && 
                              message.includes('Reply "YES"') && 
                              enableButtons;

    if (isQuotationMessage) {
      console.log(`[WhatsApp Buttons] Creating interactive buttons for quotation`);
      
      // Create interactive buttons
      const buttons = new Buttons(message, [
        { id: 'approve_quotation', body: '✅ YES - Approve' },
        { id: 'reject_quotation', body: '❌ NO - Reject' }
      ], 'Quotation Response', 'Please choose your response:');

      if (pdfData) {
        // Send PDF first, then buttons message
        console.log(`[WhatsApp Buttons] Sending PDF attachment first`);
        
        const pdfBuffer = Buffer.from(pdfData, 'base64');
        const timestamp = Date.now();
        const tempFileName = `quotation_${timestamp}.pdf`;
        const tempFilePath = path.join(__dirname, 'temp', tempFileName);
        
        // Ensure temp directory exists
        const tempDir = path.dirname(tempFilePath);
        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(tempDir, { recursive: true });
        }
        
        fs.writeFileSync(tempFilePath, pdfBuffer);
        const media = MessageMedia.fromFilePath(tempFilePath);
        media.filename = `Quotation_${timestamp}.pdf`;
        
        // Send PDF
        await client.sendMessage(chatId, media);
        
        // Send buttons message
        const buttonsMessage = await client.sendMessage(chatId, buttons);
        messageId = buttonsMessage.id._serialized;
        
        // Cleanup temp file
        setTimeout(() => {
          try {
            if (fs.existsSync(tempFilePath)) {
              fs.unlinkSync(tempFilePath);
            }
          } catch (error) {
            console.error(`[WhatsApp Buttons] Error cleaning up temp file:`, error);
          }
        }, 5000);
        
      } else {
        // Send buttons message only
        const buttonsMessage = await client.sendMessage(chatId, buttons);
        messageId = buttonsMessage.id._serialized;
      }
      
      console.log(`[WhatsApp Buttons] Interactive message sent with ID: ${messageId}`);
      
    } else {
      // Fallback to regular message sending (existing functionality)
      console.log(`[WhatsApp Buttons] Sending regular message (no buttons)`);
      
      if (pdfData) {
        // Send with PDF attachment (existing PDF functionality)
        const pdfBuffer = Buffer.from(pdfData, 'base64');
        const timestamp = Date.now();
        const tempFileName = `document_${timestamp}.pdf`;
        const tempFilePath = path.join(__dirname, 'temp', tempFileName);
        
        const tempDir = path.dirname(tempFilePath);
        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(tempDir, { recursive: true });
        }
        
        fs.writeFileSync(tempFilePath, pdfBuffer);
        const media = MessageMedia.fromFilePath(tempFilePath);
        media.filename = `Document_${timestamp}.pdf`;
        
        const sentMessage = await client.sendMessage(chatId, message, { media });
        messageId = sentMessage.id._serialized;
        
        setTimeout(() => {
          try {
            if (fs.existsSync(tempFilePath)) {
              fs.unlinkSync(tempFilePath);
            }
          } catch (error) {
            console.error(`[WhatsApp Buttons] Error cleaning up temp file:`, error);
          }
        }, 5000);
        
      } else {
        // Send text-only message (existing functionality)
        const sentMessage = await client.sendMessage(chatId, message);
        messageId = sentMessage.id._serialized;
      }
    }

    return {
      success: true,
      messageId: messageId,
      buttonsEnabled: isQuotationMessage,
      attachmentSent: !!pdfData
    };

  } catch (error) {
    console.error(`[WhatsApp Buttons] Error sending message:`, error);
    
    // Fallback: try sending basic text message
    try {
      console.log(`[WhatsApp Buttons] Attempting fallback to basic message`);
      const fallbackMessage = await client.sendMessage(chatId, message);
      return {
        success: true,
        messageId: fallbackMessage.id._serialized,
        buttonsEnabled: false,
        attachmentSent: false,
        warning: 'Buttons/PDF failed, sent basic message',
        error: error.message
      };
    } catch (fallbackError) {
      throw new Error(`Both enhanced and fallback sending failed: ${error.message}`);
    }
  }
}

/**
 * Handle button responses
 * Processes interactive button clicks and converts them to text responses
 */
function handleButtonResponse(client, message) {
  try {
    console.log(`[WhatsApp Buttons] Button response received:`, message);
    
    // Check if this is a button response
    if (message.type === 'buttons_response') {
      const buttonId = message.selectedButtonId;
      const phoneNumber = message.from.replace('@c.us', '');
      
      console.log(`[WhatsApp Buttons] Button clicked: ${buttonId} from ${phoneNumber}`);
      
      let responseText = '';
      
      // Convert button response to text equivalent
      switch (buttonId) {
        case 'approve_quotation':
          responseText = 'YES';
          break;
        case 'reject_quotation':
          responseText = 'NO';
          break;
        default:
          console.log(`[WhatsApp Buttons] Unknown button ID: ${buttonId}`);
          return;
      }
      
      // Create a synthetic message object that matches text message format
      const syntheticMessage = {
        from: message.from,
        body: responseText,
        type: 'chat',
        timestamp: message.timestamp,
        isButtonResponse: true,
        originalButtonId: buttonId
      };
      
      console.log(`[WhatsApp Buttons] Converting button response to text: "${responseText}"`);
      
      // Process this as if it were a regular text message
      // This ensures existing quotation response logic works unchanged
      return syntheticMessage;
    }
    
    return null; // Not a button response
    
  } catch (error) {
    console.error(`[WhatsApp Buttons] Error handling button response:`, error);
    return null;
  }
}

/**
 * Enhanced message handler that processes both text and button responses
 */
function setupEnhancedMessageHandler(client, originalMessageHandler) {
  client.on('message', async (message) => {
    try {
      // First, check if this is a button response
      const buttonResponse = handleButtonResponse(client, message);
      
      if (buttonResponse) {
        // Process button response as text message
        console.log(`[WhatsApp Buttons] Processing button response as text message`);
        await originalMessageHandler(buttonResponse);
      } else {
        // Process regular message
        await originalMessageHandler(message);
      }
      
    } catch (error) {
      console.error(`[WhatsApp Buttons] Error in enhanced message handler:`, error);
      // Still try to process with original handler
      try {
        await originalMessageHandler(message);
      } catch (fallbackError) {
        console.error(`[WhatsApp Buttons] Fallback handler also failed:`, fallbackError);
      }
    }
  });
}

module.exports = {
  sendMessageWithButtons,
  handleButtonResponse,
  setupEnhancedMessageHandler
};

console.log('[WhatsApp Buttons] Interactive buttons enhancement loaded');
