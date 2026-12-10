import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  timeout: 45000,
});

api.interceptors.request.use((request) => {
  if (!['get', 'head', 'options'].includes(request.method)) {
    request.headers.set('X-EventFlow-Request', '1');
  }
  return request;
});

api.interceptors.response.use((response) => response.config.responseType === 'blob' ? response.data : response.data.data, (error) => {
  if (error.response?.status === 401 && error.config?.url !== '/auth/login') {
    window.dispatchEvent(new Event('eventflow:unauthorized'));
  }
  return Promise.reject(error);
});

export function getError(error) {
  return {
    message: error.response?.data?.message || 'Could not reach EventFlow. Try again in a moment.',
    fields: error.response?.data?.fields || {},
  };
}

export function profileData(values, logo) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  if (logo) data.set('logo', logo);
  return data;
}
