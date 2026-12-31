# A security module made of software (SoftHSM), and the package installed as anybody would do it.
FROM node:26-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214
RUN apt-get update \
  && apt-get install --yes --no-install-recommends g++ make opensc openssl python3 softhsm2 \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ARG PKCS11JS
RUN npm install --no-fund --no-audit "pkcs11js@${PKCS11JS}"
COPY --from=package kaducreds.tgz .
RUN npm install --no-fund --no-audit ./kaducreds.tgz
COPY seal.sh /usr/local/bin/
ENTRYPOINT ["seal.sh"]
