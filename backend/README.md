# WorkSync Backend

Node.js + Express + MongoDB + Socket.IO.

```
npm install
copy .env.example .env     # then fill values
npm run dev
```

Health check: GET http://localhost:5000/health

Endpoints are defined in `routes/`, currently 501 stubs for all modules except health.
Specs: see `../docs/05-api-specification.md`.
