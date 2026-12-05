# Stage 1: Build Spring Boot Fat JAR
FROM maven:3.10.2-eclipse-temurin-25 AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
COPY *.html _redirects ./
COPY js ./js
RUN mvn -B clean package -DskipTests

# Stage 2: Lightweight Java 25 Runtime
FROM eclipse-temurin:25-jre-alpine
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar
EXPOSE 8080
ENV JAVA_OPTS="-XX:+UseZGC -XX:MaxRAMPercentage=75.0"
ENTRYPOINT ["sh", "-c", "java $JAVA_OPTS -jar app.jar"]
