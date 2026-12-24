Terminal 1: The Backend (Twilio Bridge)
This terminal handles the communication with Twilio to make real phone calls.

Install dependencies (run this once if you haven't already):
npm install express cors twilio

Start the server:
node server.js
You should see: 🚀 Aidmergency Backend running on http://localhost:3001

Terminal 2: The Frontend (User Interface)
This terminal runs the actual app you see in your browser.

Install dependencies (run this once):
npm install

Start the app:
npm run dev
You should see a URL like http://localhost:5173 (or 3000). Open that in your browser.