FROM node:24-bookworm-slim AS web
WORKDIR /frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ENV VITE_API_URL=/api/v1
RUN npm run build

FROM ghcr.io/astral-sh/uv:0.11.21 AS uv
FROM python:3.12-slim
WORKDIR /app/backend
COPY --from=uv /uv /usr/local/bin/uv
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-cache
COPY --chown=10001:10001 backend/ ./
COPY --from=web /frontend/dist /app/web
RUN mkdir -p /data/uploads && chown -R 10001:10001 /data && ln -s /data/uploads uploads
ENV STORAGE_BACKEND=sqlite STORAGE_PATH=/data/coursekind.db DEBUG=false \
    PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PATH=/app/backend/.venv/bin:$PATH
USER 10001:10001
EXPOSE 8000
HEALTHCHECK --interval=20s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health',timeout=3).close()"
CMD ["sh","-ec","python -m starter && exec uvicorn hosted:create_app --factory --host 0.0.0.0 --port 8000 --workers 1 --no-proxy-headers --no-access-log"]
