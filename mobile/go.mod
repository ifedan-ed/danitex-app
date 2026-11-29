// mobile/ is the phone apps (Expo, JavaScript), not Go. This file makes it
// a module of its own so the API's `go vet ./...` and `go test ./...` do not
// walk into its node_modules (a package there ships Go files).
module danitex/mobile

go 1.24
