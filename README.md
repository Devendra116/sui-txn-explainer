# Sui Transaction Explainer

A user-friendly web application that takes a Sui transaction digest and explains in plain language what happened — which objects were created, transferred, or mutated, and how much gas was used.

## Features

- 🔍 **Transaction Analysis**: Paste a transaction digest or Sui Explorer URL
- 📝 **Plain Language Explanations**: Powered by Google Gemini AI
- 📊 **Visual Flow**: See sender → recipient relationships
- 💰 **Gas Tracking**: View gas costs in SUI
- 📦 **Object Changes**: Track created, transferred, and mutated objects
- 🎯 **Move Calls**: See which Move packages were called

## Prerequisites

- Node.js 18+ and npm
- A Google Gemini API key

## Setup

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```

2. **Configure environment variables:**
   
   Create a `.env` file in the `backend` directory:
   ```bash
   cd backend
   cp .env.example .env
   ```
   
   Edit `.env` and add your Gemini API key:
   ```
   GEMINI_API_KEY=your_gemini_api_key_here
   SUI_RPC_URL=https://fullnode.mainnet.sui.io
   PORT=3001
   ```

3. **Start the development servers:**
   ```bash
   npm run dev
   ```

   This will start:
   - Backend server on `http://localhost:3001`
   - Frontend dev server on `http://localhost:3000`

4. **Open your browser:**
   Navigate to `http://localhost:3000`

## Production Deployment

The backend and frontend are designed to be deployed as **independent services**.

### Backend Production
```bash
cd backend
npm install --production
npm start
```

### Frontend Production
```bash
cd frontend
npm install
npm run build
# Serve the 'dist' folder with any static hosting service
```

For detailed deployment instructions, see [DEPLOYMENT.md](./DEPLOYMENT.md).

## Usage

1. Paste a Sui transaction digest (e.g., `0x1234...`) or a Sui Explorer URL
2. Click "Explain Transaction"
3. View the human-readable explanation, gas costs, object changes, and transaction flow

## Example Transaction Digests

You can test with any valid Sui transaction digest from [Sui Explorer](https://suiexplorer.com).

## Project Structure

```
sui-txn-explainer/
├── backend/               # Independent backend service
│   ├── server.js          # Express API server
│   ├── package.json
│   └── .env.example       # Environment variables template
├── frontend/              # Independent frontend service
│   ├── src/
│   │   ├── App.jsx        # Main React component
│   │   ├── App.css        # Styles
│   │   ├── config.js      # API configuration
│   │   ├── main.jsx       # React entry point
│   │   └── index.css      # Global styles
│   ├── index.html
│   ├── vite.config.js
│   ├── package.json
│   └── .env.example       # Frontend environment variables
├── package.json           # Root package.json with scripts
├── README.md
└── DEPLOYMENT.md          # Deployment guide for separate services
```

## Deployment

The backend and frontend are designed to be deployed as **independent services** to different platforms.

- **Backend**: Deploy to Railway, Render, Heroku, DigitalOcean, or any Node.js hosting
- **Frontend**: Deploy to Vercel, Netlify, Cloudflare Pages, or any static hosting

See [DEPLOYMENT.md](./DEPLOYMENT.md) for detailed deployment instructions.

## API Endpoints

### POST `/api/explain`
Explains a Sui transaction.

**Request:**
```json
{
  "digest": "0x1234..."
}
```

**Response:**
```json
{
  "digest": "0x1234...",
  "explanation": {
    "summary": "Brief summary",
    "details": "Detailed explanation",
    "gasUsed": "0.015 SUI",
    "status": "success"
  },
  "flow": {
    "sender": "0x...",
    "recipients": ["0x..."],
    "transfers": [...]
  }
}
```

## Technologies Used

- **Frontend**: React, Vite
- **Backend**: Node.js, Express
- **AI**: Google Gemini API
- **Blockchain**: Sui RPC API

## License

MIT

