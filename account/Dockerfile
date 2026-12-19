FROM node:22-alpine

WORKDIR /account

RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --legacy-peer-deps

COPY . .
COPY .env.example .env

RUN npm run build

CMD ["npm", "run", "start:prod"]
