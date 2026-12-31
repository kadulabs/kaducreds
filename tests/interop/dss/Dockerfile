# The library of the European Commission for signatures (DSS), the one that the official issuer uses.
FROM maven:3.9-eclipse-temurin-21@sha256:99e61abcff91a9b1333463bd8451fb18495d6eba9250ac66a338b518f8278320 AS build
WORKDIR /build
COPY pom.xml .
COPY src src
RUN mvn --batch-mode --quiet package dependency:copy-dependencies -DincludeScope=runtime

FROM eclipse-temurin:21-jre@sha256:29a28010cbba870b62ada5c495c258393aef8476c9ba886059de4901024bbd6b
COPY --from=build /build/target/dependency /app
COPY --from=build /build/target/dss.jar /app
ENTRYPOINT ["java", "-cp", "/app/*", "kaducreds.Dss"]
