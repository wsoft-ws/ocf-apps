# syntax=docker/dockerfile:1

FROM golang:1.27.3-alpine AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /mantle .

FROM gcr.io/distroless/static-debian12
USER 1000:1000
COPY --from=build /mantle /mantle
EXPOSE 80
ENTRYPOINT ["/mantle"]
