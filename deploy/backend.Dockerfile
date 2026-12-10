FROM python:3.11-slim
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/chufarm/ ./chufarm/
ENV APP_ENV=production PYTHONDONTWRITEBYTECODE=1 PYTHONUTF8=1
USER 10001
EXPOSE 3001
CMD ["sh", "-c", "python -m chufarm init && exec python -m uvicorn chufarm.main:create_app --factory --host 0.0.0.0 --port 3001 --proxy-headers --forwarded-allow-ips='*'"]
