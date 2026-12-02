FROM node:22-alpine
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
COPY --chown=node:node assets ./assets
COPY --chown=node:node online ./online
COPY --chown=node:node prototype ./prototype
COPY --chown=node:node vendor ./vendor
COPY --chown=node:node tools ./tools
COPY --chown=node:node docs ./docs
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
ENV PORT=8080 \
    DATA_DIR=/app/data \
    NODE_ENV=production \
    TRUST_PROXY=1
EXPOSE 8080
VOLUME ["/app/data"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "online/server.mjs"]
