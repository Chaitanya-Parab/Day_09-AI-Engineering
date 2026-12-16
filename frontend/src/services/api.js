import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:8000/api",
  timeout: 120000,
});

export function getErrorMessage(error) {
  return error.response?.data?.detail || error.message || "Something went wrong. Please try again.";
}
