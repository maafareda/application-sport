FROM node:24-alpine AS web
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM maven:3.9.16-eclipse-temurin-25 AS build
WORKDIR /workspace/server
COPY server/pom.xml .
COPY server/.mvn .mvn
COPY server/mvnw server/mvnw.cmd ./
RUN chmod +x ./mvnw && ./mvnw -B -ntp dependency:go-offline
COPY server/src src
COPY --from=web /web/dist/web/browser /workspace/web/dist/web/browser
RUN ./mvnw -B -ntp -DskipTests package

FROM eclipse-temurin:25-jre-alpine
WORKDIR /app
RUN apk add --no-cache tzdata
ENV TZ=Africa/Casablanca
COPY --from=build /workspace/server/target/gym-supply-server-0.1.0-SNAPSHOT.jar /app/server.jar
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/server.jar"]
