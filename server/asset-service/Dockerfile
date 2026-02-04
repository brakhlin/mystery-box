FROM node:20-alpine

WORKDIR /app
COPY package.json package-lock.json ./
COPY . .
RUN npm ci
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/postgres"
RUN npx prisma generate --schema asset-service/prisma/schema.prisma
RUN npx nx run asset-service:build

CMD ["sh", "-c", "npx prisma db push --schema asset-service/prisma/schema.prisma && node dist/asset-service/main.js"]
