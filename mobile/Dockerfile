FROM node:22-alpine

# Install libc6-compat and bash for compatibility
RUN apk add --no-cache libc6-compat bash

WORKDIR /app

# Copy dependency definitions
COPY package.json package-lock.json ./

# Install project dependencies
RUN npm ci

# Copy application source code
COPY . .

# Expose Metro bundler port
EXPOSE 8081

# Configure environment for containerized Expo development
ENV EXPO_DEVTOOLS_LISTEN_ADDRESS=0.0.0.0
ENV PORT=8081

# Start Expo dev server
CMD ["npx", "expo", "start", "--clear"]
