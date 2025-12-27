// API configuration
// In development: uses proxy or localhost:3001
// In production: uses VITE_API_BASE_URL environment variable
const getApiBaseUrl = () => {
  // If explicitly set, use it
  if (import.meta.env.VITE_API_BASE_URL) {
    return import.meta.env.VITE_API_BASE_URL;
  }
  
  // In development, use localhost (proxy will handle it)
  if (import.meta.env.DEV) {
    return 'http://localhost:3001';
  }
  
  // In production without env var, this will fail - user must set VITE_API_BASE_URL
  console.warn('VITE_API_BASE_URL not set! Please configure your backend API URL.');
  return ''; // Will cause errors if not set - intentional
};

export const apiConfig = {
  baseURL: getApiBaseUrl(),
  timeout: 30000,
};

export default apiConfig;

