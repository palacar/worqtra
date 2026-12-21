FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build
ENV PORT=43123
ENV TZ=America/Chicago
ENV UPLOADS_DIR=/app/storage/uploads
EXPOSE 43123
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
