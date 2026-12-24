const express = require('express');
const cors = require('cors');
const twilio = require('twilio');

const app = express();
app.use(cors());
app.use(express.json());

// --- CONFIGURATION (Fill this in from your Twilio Console) ---
const accountSid = 'REMOVED'; 
const authToken = 'REMOVED';   
const client = twilio(accountSid, authToken);

const TWILIO_NUMBER = 'REMOVED'; 
const MY_PHONE_NUMBER = 'REMOVED'; 

// --- VOICE DISPATCH ROUTE ---
app.post('/api/dispatch-voice', async (req, res) => {
  const { speechScript } = req.body;
  console.log("☎️  Incoming Voice Dispatch Request...");

  try {
    const call = await client.calls.create({
      // This tells Twilio to read the AI-generated script out loud
      twiml: `<Response><Say voice="alice">${speechScript}</Say></Response>`,
      to: MY_PHONE_NUMBER,
      from: TWILIO_NUMBER
    });
    console.log("✅ Call Initiated! SID:", call.sid);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("❌ Voice Dispatch Error:", err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- SMS DISPATCH ROUTE (Existing WhatsApp Alternative) ---
app.post('/api/dispatch-sms', async (req, res) => {
  const { message } = req.body;
  console.log("💬 Incoming SMS Request...");

  try {
    const msg = await client.messages.create({
      body: message,
      to: MY_PHONE_NUMBER,
      from: TWILIO_NUMBER
    });
    console.log("✅ SMS Sent! SID:", msg.sid);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("❌ SMS Error:", err.message);
    res.status(500).json({ success: false });
  }
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`🚀 Aidmergency Backend running on http://localhost:${PORT}`);
});