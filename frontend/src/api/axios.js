import axios from 'axios';

// Single shared Axios instance - baseURL is set once here so every
// component just calls api.get('/tickets') instead of the full URL.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
});

// Request interceptor: runs before EVERY outgoing request.
// It reads the JWT from localStorage and attaches it as a Bearer token,
// so we never have to manually add the header in each component.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: if the server ever says the token is invalid/expired
// (401), we clear local storage and bounce to the login page automatically.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      // BASE_URL keeps the redirect correct on GitHub Pages (/it-support-desk/#/login)
      window.location.href = `${import.meta.env.BASE_URL}#/login`;
    }
    return Promise.reject(error);
  }
);

export default api;
