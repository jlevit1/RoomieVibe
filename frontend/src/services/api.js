import axios from 'axios';
import { lang } from '../i18n';

// Set VITE_API_URL when building for a deployed backend, e.g. https://roomievibe-api.onrender.com/api
export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8080/api').replace(/\/+$/, '');

const api = axios.create({
  baseURL: API_URL,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  // the backend answers error messages in this language
  config.headers['Accept-Language'] = lang;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      // A stale/expired token 401s on every subsequent authenticated action (favorite,
      // post listing, chat, ...) with no visible feedback otherwise - the click just
      // looks like it did nothing. Force back to login so the user knows to sign in
      // again, instead of silently failing forever until they refresh manually.
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
