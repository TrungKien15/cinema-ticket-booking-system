FROM node:22-alpine AS build
WORKDIR /app

ARG VITE_API_URL=/api/v1
ARG VITE_CORE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_CORE_API_URL=$VITE_CORE_API_URL

COPY package.json package-lock.json ./
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

RUN npm ci --workspace=web --workspace=@cinema/shared
RUN npm run build --workspace=web

FROM nginx:alpine AS runner
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
