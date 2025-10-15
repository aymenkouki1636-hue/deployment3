FROM node:18-alpine

# Install minimal Chromium dependencies (much lighter than Chrome)
RUN apk add --no-cache \
    chromium \
    nss \
    freetype \
    freetype-dev \
    harfbuzz \
    ca-certificates \
    ttf-freefont \
    dumb-init \
    && rm -rf /var/cache/apk/*

# Set Chromium path (lighter than Chrome)
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

# Copy app code
COPY . .

# Create directories
RUN mkdir -p temp .wwebjs_auth

# Set extreme memory limits for 512MB containers (session spike protection)
ENV NODE_OPTIONS="--max-old-space-size=100 --max-semi-space-size=4"

EXPOSE 10000

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]
CMD ["npm", "start"]
