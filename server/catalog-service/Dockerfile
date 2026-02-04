FROM node:20-alpine

WORKDIR /app
COPY package.json package-lock.json ./
COPY . .
RUN npm ci
ENV DATABASE_URL="postgresql://postgres:postgres@localhost:5432/postgres"
RUN npx prisma generate --schema catalog-service/prisma/schema.prisma
RUN npx nx run catalog-service:build

CMD ["sh", "-c", "npx prisma db push --schema catalog-service/prisma/schema.prisma && node dist/catalog-service/main.js"]
