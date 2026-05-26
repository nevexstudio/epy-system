FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache python3 py3-pip py3-pandas py3-openpyxl

COPY package*.json ./
RUN npm install --only=production

COPY . .

EXPOSE 4000

CMD ["node", "src/index.js"]
