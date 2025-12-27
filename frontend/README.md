# Frontend Service

Independent React + Vite frontend for Sui Transaction Explainer.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env
   # Edit .env with your backend API URL
   ```

3. Start development server:
   ```bash
   npm run dev
   ```

4. Build for production:
   ```bash
   npm run build
   ```

## Environment Variables

- `VITE_API_BASE_URL` - Backend API URL (default: http://localhost:3001 for dev)

**Note**: Vite requires the `VITE_` prefix for environment variables to be exposed to the client.

## Deployment

See [../DEPLOYMENT.md](../DEPLOYMENT.md) for deployment instructions.

