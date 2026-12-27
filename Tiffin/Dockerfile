FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --chown=node:node . . 
RUN npm ci && npx prisma generate --schema backend/prisma/schema.prisma
RUN chown -R node:node /app
USER node
CMD ["npm","start","-w","backend"]
