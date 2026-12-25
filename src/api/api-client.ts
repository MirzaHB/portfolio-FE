import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL
  || 'https://bagelb0y-c6gfhyfsheebdzdm.canadacentral-01.azurewebsites.net/api';

// Create API client without auth interceptor - auth will be handled manually
const apiClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// The API's host sometimes drops a connection before answering. Reads are safe to
// repeat, so try them again before showing an error. Only when no response came
// back at all: a real error status, or a timeout, goes straight through.
const MAX_READ_RETRIES = 2;

apiClient.interceptors.response.use(undefined, async (error) => {
  const config = error.config as (InternalAxiosRequestConfig & { retries?: number }) | undefined;
  const retries = config?.retries ?? 0;
  if (config?.method !== 'get' || error.code !== 'ERR_NETWORK' || retries >= MAX_READ_RETRIES) {
    return Promise.reject(error);
  }
  config.retries = retries + 1;
  await new Promise(resolve => setTimeout(resolve, 500 * config.retries!));
  return apiClient(config);
});

// Create a function to create authenticated requests
export const createAuthenticatedRequest = (token: string) => {
  return axios.create({
    baseURL: API_BASE_URL,
    timeout: 30000,
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  });
};

// Add response interceptor to handle errors
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    console.error('API Error:', error.response?.data || error.message);

    // Handle 403 Forbidden responses from OID-based authorization
    if (error.response?.status === 403) {
      const errorText = await error.response.text?.() || error.response.data;
      if (errorText === "Admin access required") {
        console.error('Admin privileges required for this action');
        error.message = "Admin privileges required for this action";
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient
