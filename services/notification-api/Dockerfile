FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY services/notification-api ./services/notification-api

RUN npm ci --workspace=@cinema/notification-api --workspace=@cinema/shared

EXPOSE 4003
CMD ["npm", "run", "start", "--workspace=@cinema/notification-api"]
