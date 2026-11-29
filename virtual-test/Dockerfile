# Build dependencies may use the network; execution must use --network none.
FROM node:22-bookworm
WORKDIR /app
ENV DEBIAN_FRONTEND=noninteractive PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates python3 cmake g++ make ffmpeg espeak-ng poppler-utils \
    && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN corepack pnpm install --frozen-lockfile && corepack pnpm exec playwright install --with-deps chromium
COPY src ./src
COPY assets ./assets
COPY scripts ./scripts
COPY config ./config
COPY tests ./tests
COPY tsconfig.json vite.config.ts vitest.config.ts playwright.config.ts ./
COPY virtual-test ./virtual-test
ARG WHISPER_MODEL_VARIANT=tiny
RUN python3 virtual-test/provision-whisper.py "$WHISPER_MODEL_VARIANT" \
    && mkdir -p /opt/virtual-whisper/bin /opt/virtual-whisper/source \
    && tar -xzf /opt/virtual-whisper/whisper.cpp-4979e04.tar.gz -C /opt/virtual-whisper/source --strip-components=1 --no-same-owner \
    && bash scripts/build-whisper.sh /opt/virtual-whisper/source /opt/virtual-whisper/bin \
    && mv "/opt/virtual-whisper/ggml-${WHISPER_MODEL_VARIANT}.bin" /opt/virtual-whisper/model.bin \
    && rm -rf /opt/virtual-whisper/source /opt/virtual-whisper/whisper.cpp-4979e04.tar.gz
ENV FFMPEG_BIN=/usr/bin/ffmpeg WHISPER_BIN=/opt/virtual-whisper/bin/whisper-cli WHISPER_MODEL=/opt/virtual-whisper/model.bin
ENV IMAGE_PROVIDER=mock ASR_PROVIDER=local CLOUD_ENABLED=false ALLOW_PAID_APIS=false PRINT_ENABLED=false AUTO_PRINT=false HISTORY_ENABLED=false
ENTRYPOINT ["bash", "/app/virtual-test/run-container.sh"]
