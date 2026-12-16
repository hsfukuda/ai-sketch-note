#!/bin/sh
# Gancho do certbot (deploy hook): copia o certificado renovado para onde o serviço lê
# e reinicia o serviço. Instalado em /etc/letsencrypt/renewal-hooks/deploy/.
set -eu
DOMINIO="${SKETCH_DOMINIO:-SEU-DOMINIO}"
install -d -m 750 -o root -g sketchnote /etc/sketchnote/tls
install -m 640 -o root -g sketchnote "/etc/letsencrypt/live/$DOMINIO/fullchain.pem" /etc/sketchnote/tls/fullchain.pem
install -m 640 -o root -g sketchnote "/etc/letsencrypt/live/$DOMINIO/privkey.pem" /etc/sketchnote/tls/privkey.pem
systemctl try-restart sketchnote
