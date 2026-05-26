import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
  baseURL: API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' }
});

let currentPortfolio = null;

export function setPortfolioInterceptor(slug) {
  currentPortfolio = slug || null;
}

// Request: attach token + portfolio
api.interceptors.request.use(config => {
  const token = localStorage.getItem('epi_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;

  if (currentPortfolio) {
    config.params = { portfolio: currentPortfolio, ...config.params };
  }

  return config;
});

// Response: handle 401
api.interceptors.response.use(
  res => res,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('epi_token');
      localStorage.removeItem('epi_user');
      localStorage.removeItem('epi_portfolio');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
