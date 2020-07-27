# James Perih james@fourandahalfgiraffes.ca, 3 Aug 2019
FROM node:12.18.2

WORKDIR /app

VOLUME /tmp

COPY package.json /app
RUN npm install
COPY . /app

RUN npm run ts:build

ENV HOSTNAME=beta.manyfactor.io
ENV DEBUG=express:*

CMD node .

EXPOSE 3001
