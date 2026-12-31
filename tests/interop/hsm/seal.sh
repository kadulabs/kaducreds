#!/bin/sh
# seal.sh <name> <label>: put `<name>.key.pem` and its certificate in the module, seal `credential.jsonld` with the
# configuration `<name>.json`, and write the result.
set -eu
library=/usr/lib/softhsm/libsofthsm2.so
quiet() { "$@" >/tmp/log 2>&1 || { cat /tmp/log >&2; exit 9; }; }

quiet softhsm2-util --init-token --free --label "$2" --pin 1234 --so-pin 12345678
quiet softhsm2-util --import "$1.key.pem" --token "$2" --label "$2" --id 01 --pin 1234
openssl x509 -in "$1.pem" -outform der -out /tmp/certificate.der
quiet pkcs11-tool --module "$library" --token-label "$2" --login --pin 1234 \
  --write-object /tmp/certificate.der --type cert --label "$2" --id 01
/app/node_modules/.bin/kaducreds sign credential.jsonld --config "$1.json" --output /tmp/sealed.jsonld >&2
cat /tmp/sealed.jsonld
