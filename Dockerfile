# --- Stage 1: build React (Vite + TypeScript) ---
FROM node:24-alpine AS client-build
WORKDIR /src

COPY src/Client/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install; fi

COPY src/Client/ ./
RUN npm run build

# --- Stage 2: build and publish ASP.NET Core (.NET 11.0) ---
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS server-build
WORKDIR /src

COPY src/Server/Server.csproj src/Server/
RUN dotnet restore src/Server/Server.csproj

# Single source of truth for base locales (linked by Server.csproj)
COPY src/Client/src/i18n/locales/ src/Client/src/i18n/locales/
COPY src/Server/ src/Server/

RUN dotnet publish src/Server/Server.csproj -c Release -o /app/publish --no-restore

# --- Stage 3: minimal runtime image ---
FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS final
WORKDIR /app

COPY --from=server-build /app/publish ./
COPY --from=client-build /src/dist ./wwwroot

ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

USER $APP_UID
ENTRYPOINT ["dotnet", "Server.dll"]
