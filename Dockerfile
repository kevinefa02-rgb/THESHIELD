FROM node:22-alpine

WORKDIR /app

# Dépendances (couche mise en cache tant que package.json ne change pas)
COPY package*.json ./
RUN npm install --omit=dev

# Code de l'application
COPY . .

# Dossier de stockage par défaut (peut être remplacé par un volume monté)
ENV UPLOAD_DIR=/data/uploads
ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.js"]
