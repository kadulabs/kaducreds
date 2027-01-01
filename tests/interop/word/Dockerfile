# LibreOffice, with which many people fill in the documents of Word.
FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214
RUN apt-get update \
  && apt-get install --yes --no-install-recommends libreoffice-writer-nogui \
  && rm -rf /var/lib/apt/lists/*
