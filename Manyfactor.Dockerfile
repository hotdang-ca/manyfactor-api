# James Perih james@fourandahalfgiraffes.ca, 3 Aug 2019
FROM node:latest

WORKDIR /app

VOLUME /tmp

COPY package.json /app
RUN npm install
COPY . /app

RUN npm run ts:build
CMD node .

EXPOSE 3001
