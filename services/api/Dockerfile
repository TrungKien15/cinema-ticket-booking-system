FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY services/api ./services/api

RUN npm ci --workspace=@cinema/api --workspace=@cinema/shared

EXPOSE 4001
CMD ["npm", "run", "start", "--workspace=@cinema/api"]
