FROM node:22-alpine AS builder
WORKDIR /app
COPY Website/package*.json ./
RUN rm -f package-lock.json && npm install
COPY Website/ .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/nginx.conf
EXPOSE 80 443
