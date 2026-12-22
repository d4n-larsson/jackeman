# syntax=docker/dockerfile:1
# jackeman's pages (client/static) served by nginx, as a non-root user on port 8080. The scripts and style go
# under a version, the start of the hash of their contents, so browsers keep them for a year and a deploy
# that changes them changes their addresses.
#   docker build -f client/Dockerfile -t jackeman-client .
FROM nginxinc/nginx-unprivileged:1-alpine
USER root
COPY client/static/ /srv/static/
COPY client/default.conf.template /etc/nginx/templates/
RUN v=$(cat /srv/static/js/*.js /srv/static/app.css | sha256sum | cut -c1-12) && \
    sed -i "s#/static/#/static/$v/#g" /srv/static/index.html && \
    sed -i "s#@VERSION@#$v#g" /etc/nginx/templates/default.conf.template
USER nginx
