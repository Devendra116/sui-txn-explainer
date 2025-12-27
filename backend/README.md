# Backend Service

Independent Express.js API server for Sui Transaction Explainer.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your values
   ```

3. Start the server:
   ```bash
   npm start
   # or for development
   npm run dev
   ```

## Environment Variables

- `GEMINI_API_KEY` - Your Google Gemini API key (required)
- `SUI_RPC_URL` - Sui RPC endpoint (default: https://fullnode.mainnet.sui.io)
- `PORT` - Server port (default: 3001)
- `FRONTEND_URL` - Frontend URL for CORS (production)
- `CORS_ORIGIN` - Alternative CORS origin setting

## API Endpoints

- `GET /api/health` - Health check
- `GET /api/random-txn` - Get random transaction from current block
- `POST /api/explain` - Explain a transaction (rate limited: 1/min)

## Deployment

See [../DEPLOYMENT.md](../DEPLOYMENT.md) for deployment instructions.

