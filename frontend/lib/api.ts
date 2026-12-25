export const apiConfig = {
  baseUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
  version: "/api",
};

export function isRemoteApiConfigured(): boolean {
  return apiConfig.baseUrl.length > 0;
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
