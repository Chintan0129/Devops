# Build Stage
FROM node:20-alpine AS build

WORKDIR /usr/src/app

# Copy package files
COPY package*.json ./

# Install only production dependencies
RUN npm install --omit=dev

# Production Stage
FROM node:20-alpine

# Install dumb-init to handle PID 1 responsibilities
RUN apk add --no-cache dumb-init curl

# Set environment variables
ENV NODE_ENV=production
ENV PORT=3000

# Create a non-root user and group
# node user is automatically created in the node alpine image
WORKDIR /usr/src/app

# Change ownership of the directory to the node user
RUN chown node:node /usr/src/app

# Switch to the non-root user
USER node

# Copy production dependencies from build stage
COPY --chown=node:node --from=build /usr/src/app/node_modules ./node_modules

# Copy application source code
COPY --chown=node:node . .

# Expose the application port
EXPOSE 3000

# Add a healthcheck instruction
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD curl -f http://localhost:3000/health || exit 1

# Start the application using dumb-init
CMD ["dumb-init", "node", "server.js"]
