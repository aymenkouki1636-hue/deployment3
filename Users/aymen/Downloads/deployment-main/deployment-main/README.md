# WhatsApp Web Server for iGarage360

A standalone Node.js server that handles WhatsApp Web automation using whatsapp-web.js.

## Features

- Real WhatsApp message sending (no contact restrictions)
- QR code authentication
- Session persistence
- REST API for message sending
- Health monitoring

## Setup

1. **Install dependencies:**
   ```bash
   cd whatsapp-web-server
   npm install
   ```

2. **Start the server:**
   ```bash
   npm start
   ```

3. **Authenticate WhatsApp:**
   - Visit `http://localhost:3001/qr`
   - Scan QR code with your WhatsApp mobile app
   - Server will show "WhatsApp client is ready!"

## API Endpoints

### GET /health
Check server and WhatsApp status
```json
{
  "status": "ok",
  "whatsapp_ready": true,
  "has_qr": false
}
```

### GET /qr
Get QR code for WhatsApp authentication
```json
{
  "success": true,
  "qr": "data:image/png;base64,..."
}
```

### POST /send-message
Send WhatsApp message
```json
{
  "phone": "+1234567890",
  "message": "Hello from iGarage360!"
}
```

Response:
```json
{
  "success": true,
  "messageId": "message_id_here",
  "to": "1234567890@c.us",
  "message": "Hello from iGarage360!"
}
```

## Deployment Options

### Option 1: Railway (Free Tier)
1. Push to GitHub
2. Connect to Railway
3. Deploy automatically
4. Get public URL

### Option 2: Render (Free Tier)
1. Connect GitHub repo
2. Deploy as web service
3. Use public URL

### Option 3: Local Development
- Run locally during development
- Use ngrok for public URL: `ngrok http 3001`

## Integration with iGarage360

The Supabase Edge Function will call this server:
```javascript
const response = await fetch('YOUR_SERVER_URL/send-message', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ phone, message })
});
```

## Authentication Flow

1. Start server
2. Visit `/qr` endpoint
3. Scan QR with WhatsApp mobile
4. Session saved locally
5. Ready to send messages!

## Production Notes

- Keep server running 24/7 for persistent sessions
- Monitor `/health` endpoint
- Restart if WhatsApp session expires
- Use process manager like PM2 for production
"# ig360-whatsapp-web-server" 
