import { API_URL } from "./client";

export const apiConfig = {
  baseUrl: API_URL,
  version: "/api",
};

export function isRemoteApiConfigured(): boolean {
  return true;
}

export const integrationPoints = {
  auth: "POST /api/auth/login",
  google: "GET /api/auth/google",
  libraries: "GET /api/libraries",
  entries: "GET /api/thoughts",
  upload: "POST /api/documents",
  search: "GET /api/thoughts?q=",
  aiChat: "POST /api/conversations",
  speech: "Speech-to-text is not connected yet",
  telegram: "Telegram is not connected yet",
} as const;
