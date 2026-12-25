# LEO frontend

Next.js app for the LEO workspace.

```bash
npm install
cp .env.example .env.local
npm run dev
```

`NEXT_PUBLIC_API_URL` must point at the FastAPI server, for example `http://localhost:8000`. Do not put JWT secrets or storage credentials in this app.
