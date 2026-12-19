FROM node:22-alpine

WORKDIR /transaction

COPY package*.json ./
RUN npm ci --legacy-peer-deps

COPY . .
COPY .env.example .env

RUN npm run build

CMD ["npm", "run", "start:prod"]
