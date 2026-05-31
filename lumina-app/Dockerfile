FROM node:22-alpine

WORKDIR /app

# Instalar dependências para bcrypt e outros módulos nativos
RUN apk add --no-cache python3 make g++

COPY package*.json ./
RUN npm ci --only=production

COPY . .

# Criar diretório de uploads
RUN mkdir -p public/uploads

EXPOSE 3000

CMD ["node", "src/server.js"]
