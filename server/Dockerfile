FROM maven:3.9.16-eclipse-temurin-25 AS build
WORKDIR /workspace
COPY pom.xml .
COPY .mvn .mvn
COPY mvnw mvnw
COPY mvnw.cmd mvnw.cmd
RUN chmod +x ./mvnw && ./mvnw -B -ntp dependency:go-offline
COPY src src
RUN ./mvnw -B -ntp -DskipTests package

FROM eclipse-temurin:25-jre-alpine
WORKDIR /app
RUN apk add --no-cache tzdata
ENV TZ=Africa/Casablanca
COPY --from=build /workspace/target/gym-supply-server-0.1.0-SNAPSHOT.jar /app/server.jar
EXPOSE 8080
ENTRYPOINT ["java","-jar","/app/server.jar"]
