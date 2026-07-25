ARG CV_BUILD_TIMESTAMP
ARG CV_BUILD_COMMIT
ARG CV_BUILD_SOURCE="Docker image build"
ARG CV_BUILD_URL

FROM node:24-alpine AS builder

ARG CV_BUILD_TIMESTAMP
ARG CV_BUILD_COMMIT
ARG CV_BUILD_SOURCE
ARG CV_BUILD_URL

WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY .cv-source ./cv-source
COPY scripts ./scripts
COPY website ./website

ENV CV_SOURCE_DIR=/app/cv-source
ENV CV_BUILD_TIMESTAMP=$CV_BUILD_TIMESTAMP
ENV CV_BUILD_COMMIT=$CV_BUILD_COMMIT
ENV CV_BUILD_SOURCE=$CV_BUILD_SOURCE
ENV CV_BUILD_URL=$CV_BUILD_URL

RUN npm run build:website

FROM nginx:1.27-alpine

ARG CV_BUILD_TIMESTAMP
ARG CV_BUILD_COMMIT

LABEL org.opencontainers.image.title="Andre Clerigo CV website"
LABEL org.opencontainers.image.created=$CV_BUILD_TIMESTAMP
LABEL org.opencontainers.image.revision=$CV_BUILD_COMMIT

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/website/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
