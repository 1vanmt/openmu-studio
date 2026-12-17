# OpenMU Studio. Build from the Studio folder: docker build -t openmu-studio Studio
# It runs next to a patched OpenMU on the host network (see docker/docker-compose.yml),
# because OpenMU accepts Studio's calls only from 127.0.0.1.
FROM oven/bun:1.4.2-alpine
WORKDIR /app/Studio
COPY --chown=bun:bun . .
RUN mkdir -p state logs runtime && chown bun:bun state logs runtime
USER bun
VOLUME ["/app/Studio/state", "/app/Studio/logs"]
EXPOSE 8091
CMD ["bun", "run", "console/server.ts"]
