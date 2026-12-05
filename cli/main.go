package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"os/signal"
	"regexp"
	"runtime"
	"strings"
	"time"
)

const version = "4.0.0"
const maxResponse = 12 * 1024 * 1024

var tokenPattern = regexp.MustCompile(`^[a-f0-9]{64}$`)
var namePattern = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]{0,127}$`)

type secret struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}
type payload struct {
	Secrets []secret `json:"secrets"`
}

func endpoint(raw string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || u.RawQuery != "" || u.ForceQuery || u.Fragment != "" || (u.Path != "" && u.Path != "/") {
		return "", errors.New("ENVVAULT_URL must be an HTTP(S) origin")
	}
	host := u.Hostname()
	if u.Scheme != "https" && !(u.Scheme == "http" && (host == "localhost" || host == "127.0.0.1" || host == "::1")) {
		return "", errors.New("HTTPS required outside loopback")
	}
	return strings.TrimRight(u.String(), "/") + "/api/cli/secrets", nil
}
func fetchSecrets(ctx context.Context, base, token string) ([]secret, error) {
	target, err := endpoint(base)
	if err != nil {
		return nil, err
	}
	if !tokenPattern.MatchString(token) {
		return nil, errors.New("ENVVAULT_TOKEN must be a 64-character service token")
	}
	client := &http.Client{Timeout: 30 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, errors.New("could not create request")
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Accept", "application/json")
	res, err := client.Do(req)
	if err != nil {
		return nil, errors.New("could not contact EnvVault")
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("EnvVault returned HTTP %d", res.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, maxResponse+1))
	if err != nil || len(data) > maxResponse {
		return nil, errors.New("invalid or oversized response")
	}
	var p payload
	if json.Unmarshal(data, &p) != nil || p.Secrets == nil || len(p.Secrets) > 500 {
		return nil, errors.New("invalid secret response")
	}
	return p.Secrets, nil
}
func envKey(s string) string {
	if runtime.GOOS == "windows" {
		return strings.ToUpper(s)
	}
	return s
}
func childEnv(base []string, secrets []secret) ([]string, error) {
	values := map[string]string{}
	order := []string{}
	for _, s := range secrets {
		if !namePattern.MatchString(s.Name) || strings.ContainsRune(s.Value, 0) {
			return nil, errors.New("invalid environment variable")
		}
		if strings.EqualFold(s.Name, "ENVVAULT_TOKEN") {
			return nil, errors.New("ENVVAULT_TOKEN is reserved")
		}
		k := envKey(s.Name)
		if _, ok := values[k]; ok {
			return nil, errors.New("duplicate variable names")
		}
		values[k] = s.Name + "=" + s.Value
		order = append(order, k)
	}
	result := []string{}
	for _, item := range base {
		n, _, ok := strings.Cut(item, "=")
		if !ok || strings.EqualFold(n, "ENVVAULT_TOKEN") {
			continue
		}
		if _, exists := values[envKey(n)]; !exists {
			result = append(result, item)
		}
	}
	for _, k := range order {
		result = append(result, values[k])
	}
	return result, nil
}
func run(args []string) int {
	if len(args) == 1 && (args[0] == "--version" || args[0] == "version") {
		fmt.Println(version)
		return 0
	}
	if len(args) == 1 && (args[0] == "--help" || args[0] == "help") {
		fmt.Println("envvault run -- <command> [args...]\nSet ENVVAULT_URL and ENVVAULT_TOKEN. Secrets are injected only into the child environment.")
		return 0
	}
	if len(args) < 3 || args[0] != "run" || args[1] != "--" {
		fmt.Fprintln(os.Stderr, "Usage: envvault run -- <command> [args...]")
		return 2
	}
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	secrets, err := fetchSecrets(ctx, os.Getenv("ENVVAULT_URL"), os.Getenv("ENVVAULT_TOKEN"))
	if err != nil {
		fmt.Fprintln(os.Stderr, "envvault:", err)
		return 1
	}
	environment, err := childEnv(os.Environ(), secrets)
	if err != nil {
		fmt.Fprintln(os.Stderr, "envvault:", err)
		return 1
	}
	cmd := exec.CommandContext(ctx, args[2], args[3:]...)
	cmd.Env = environment
	cmd.Stdin = os.Stdin
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if err = cmd.Run(); err != nil {
		var exit *exec.ExitError
		if errors.As(err, &exit) {
			if exit.ExitCode() < 0 {
				return 1
			}
			return exit.ExitCode()
		}
		fmt.Fprintln(os.Stderr, "envvault: could not start child process")
		return 1
	}
	return 0
}
func main() { os.Exit(run(os.Args[1:])) }
