FROM node:22-alpine AS base
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY services/payment-api ./services/payment-api

RUN npm ci --workspace=@cinema/payment-api --workspace=@cinema/shared

EXPOSE 4002
CMD ["npm", "run", "start", "--workspace=@cinema/payment-api"]
