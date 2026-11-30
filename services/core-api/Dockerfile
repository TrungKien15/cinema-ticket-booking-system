FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY services/core-api ./services/core-api

RUN npm ci --workspace=@cinema/core-api --workspace=@cinema/shared

EXPOSE 4001
CMD ["npm", "run", "dev", "--workspace=@cinema/core-api"]
