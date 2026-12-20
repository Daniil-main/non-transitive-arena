# Non-Transitive Arena

Single-player non-transitive Rock/Paper/Scissors game with customizable odd move sets (`N = 3..51`), provably fair `HMAC-SHA256` rounds, localized random move names via `Bogus`, hybrid `i18next` + Gemini UI translation (including RTL layout switching), and a Gemini-powered rule & strategy assistant isolated from round secrets.

## Tech Stack
- **Backend:** .NET 11.0 (`net11.0`), ASP.NET Core Web API, `Bogus 35.6.5`, xUnit
- **Frontend:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, `@dnd-kit`, `motion`, `i18next`, `lucide-react`
- **Container:** Multi-stage `Dockerfile` (`node:24-alpine` + `mcr.microsoft.com/dotnet/sdk:11.0` / `aspnet:11.0`)

## Quick Start (Local Development)

### 1. Backend API
```bash
dotnet restore NonTransitiveGame.sln
dotnet test NonTransitiveGame.sln
dotnet run --project src/Server/Server.csproj
```
API starts on `http://localhost:5100` (OpenAPI spec in Development: `http://localhost:5100/openapi/v1.json`).

### 2. Frontend (Vite Dev Server)
```bash
cd src/Client
npm install
npm run dev
```
Open `http://localhost:5173`. Requests to `/api/*` are proxied to `http://localhost:5100`.

### 3. Production Client Build
```bash
cd src/Client
npm run build
```

## Optional: Configure Gemini API Key
Core gameplay, rules visualization, `Bogus` name generation, and built-in `en`/`ru` locales work without a key. To enable the AI Rule Assistant and dynamic UI translation into any BCP-47 language, configure `Gemini:ApiKey`:

- **Local dev (`dotnet user-secrets`):**
  ```bash
  dotnet user-secrets --project src/Server/Server.csproj set "Gemini:ApiKey" "YOUR_API_KEY"
  ```
- **Environment variable / Docker:**
  ```bash
  export Gemini__ApiKey="YOUR_API_KEY"
  ```

## Docker Build & Run
```bash
docker build -t non-transitive-arena .
docker run --rm -p 8080:8080 -e Gemini__ApiKey="YOUR_API_KEY" non-transitive-arena
```
Open `http://localhost:8080`.

## API Endpoints
- `GET /api/config/default` — default moves, validation limits, feature flags, base languages
- `POST /api/config/random-names` — unique random move names via `Bogus` (respects `Accept-Language`)
- `POST /api/game/start` — validates odd move set (`3..51`), seals computer choice, returns `roundId` + `hmac`
- `POST /api/game/play` — resolves round, reveals `secretKey` and `message`
- `GET /api/i18n/translations/{lang}` — built-in `en`/`ru` or cached Gemini UI translation (`X-Translation-Source`, `X-Language-Rtl`, `X-Language-Normalized`)
- `POST /api/assistant/ask` — grounded rule/strategy Q&A (full summary for small `N`, deterministic tool calling for `N >= 21`)

## HMAC-SHA256 Fairness Protocol
Before the player moves, the server generates a 32-byte CSPRNG secret formatted as a 64-character lowercase hex string and computes `HMAC-SHA256`:
- **Key:** 64-char lowercase hex string encoded as **UTF-8 text bytes**
- **Message:** exact UTF-8 computer move name (e.g., `Paper`)
- **Reference vector:**
  - Key: `000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f`
  - Message: `Paper`
  - Expected HMAC: `d18945c6417194dfc67a4cac8e6d7d887c07bd2397588fc509aee3369ca7cc52`

The UI includes one-click local verification via the browser Web Crypto API (`crypto.subtle`).

## Keyboard Shortcuts
- `1`–`9`: select move `#1`–`#9` when a round is ready
- `Enter`: start the next round after reveal
- `Escape`: close active modals, drawers, or language menu
