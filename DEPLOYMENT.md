# Deployment Guide

This guide explains how to deploy the backend and frontend as separate independent services.

## Architecture

- **Backend**: Express.js API server (port 3001 by default)
- **Frontend**: React + Vite application (port 3000 by default)

Both services can be deployed independently to different platforms.

## Backend Deployment

### Environment Variables

Create a `.env` file in the `backend` directory:

```bash
GEMINI_API_KEY=your_gemini_api_key_here
SUI_RPC_URL=https://fullnode.mainnet.sui.io
PORT=3001

# CORS Configuration - Set to your frontend URL
FRONTEND_URL=https://your-frontend-domain.com
# OR use CORS_ORIGIN for multiple origins
CORS_ORIGIN=https://your-frontend-domain.com,https://www.your-frontend-domain.com
```

### Deployment Options

#### Option 1: Railway
1. Connect your GitHub repository
2. Set root directory to `backend`
3. Add environment variables
4. Deploy

#### Option 2: Render
1. Create a new Web Service
2. Set root directory to `backend`
3. Build command: `npm install`
4. Start command: `npm start`
5. Add environment variables

#### Option 3: Heroku
1. Create a new app
2. Set buildpack to Node.js
3. Add environment variables in Settings
4. Deploy from `backend` directory

#### Option 4: DigitalOcean App Platform
1. Create new app
2. Select `backend` directory
3. Configure environment variables
4. Deploy

#### Option 5: VPS (Ubuntu/Debian)
```bash
cd backend
npm install --production
# Use PM2 or systemd to run: npm start
```

### Backend URL
After deployment, note your backend URL (e.g., `https://api.yourdomain.com`)

## Frontend Deployment

### Environment Variables

Create a `.env` file in the `frontend` directory:

```bash
# Set this to your deployed backend URL
VITE_API_BASE_URL=https://api.yourdomain.com
```

**Important**: Vite requires the `VITE_` prefix for environment variables to be exposed to the client.

### Build for Production

```bash
cd frontend
npm install
npm run build
```

This creates a `dist` folder with production-ready static files.

### Deployment Options

#### Option 1: Vercel
1. Connect your GitHub repository
2. Set root directory to `frontend`
3. Build command: `npm run build`
4. Output directory: `dist`
5. Add environment variable: `VITE_API_BASE_URL`

#### Option 2: Netlify
1. Connect your GitHub repository
2. Set base directory to `frontend`
3. Build command: `npm run build`
4. Publish directory: `dist`
5. Add environment variable: `VITE_API_BASE_URL`

#### Option 3: Cloudflare Pages
1. Connect your GitHub repository
2. Set root directory to `frontend`
3. Build command: `npm run build`
4. Output directory: `dist`
5. Add environment variable: `VITE_API_BASE_URL`

#### Option 4: GitHub Pages
1. Build the frontend: `npm run build`
2. Deploy `dist` folder to GitHub Pages
3. Set `VITE_API_BASE_URL` in GitHub Actions or build script

#### Option 5: Static Hosting (S3, CloudFront, etc.)
1. Build: `npm run build`
2. Upload `dist` folder contents to your static host
3. Ensure environment variable is set during build

### Frontend URL
After deployment, note your frontend URL (e.g., `https://yourdomain.com`)

## Post-Deployment Configuration

### Update Backend CORS

After deploying the frontend, update your backend's `.env`:

```bash
FRONTEND_URL=https://your-frontend-domain.com
```

Or restart your backend service with the new environment variable.

## Local Development

For local development, you can still run both services together:

```bash
# From root directory
npm run dev
```

Or separately:

```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

The frontend will automatically use `http://localhost:3001` for the API if `VITE_API_BASE_URL` is not set.

## Testing Deployment

1. **Test Backend**: 
   ```bash
   curl https://your-backend-url/api/health
   ```
   Should return: `{"status":"ok"}`

2. **Test Frontend**: 
   - Visit your frontend URL
   - Try explaining a transaction
   - Check browser console for any CORS errors

## Troubleshooting

### CORS Errors
- Ensure `FRONTEND_URL` in backend matches your frontend domain exactly
- Check that backend allows credentials if needed
- Verify no trailing slashes in URLs

### API Connection Errors
- Verify `VITE_API_BASE_URL` is set correctly in frontend
- Check that backend is accessible from frontend domain
- Ensure backend is running and healthy

### Environment Variables Not Working
- Vite requires `VITE_` prefix for frontend env vars
- Rebuild frontend after changing environment variables
- Check that `.env` files are in correct directories

## Security Notes

- **Never commit `.env` files** to version control
- Use environment variables in your deployment platform
- For production, set specific CORS origins (not `*`)
- Consider adding authentication if needed
- Rate limiting is already implemented (1 request/minute)

