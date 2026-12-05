package main

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestEndpoint(t *testing.T) {
	for _, raw := range []string{"http://example.com", "https://a.com/path", "https://a.com?x=1", "https://u:p@a.com", "ftp://localhost"} {
		if _, e := endpoint(raw); e == nil {
			t.Errorf("accepted %s", raw)
		}
	}
	for _, raw := range []string{"https://example.com", "http://localhost:3000", "http://127.0.0.1:3000"} {
		if _, e := endpoint(raw); e != nil {
			t.Error(e)
		}
	}
}
func TestChildEnv(t *testing.T) {
	env, e := childEnv([]string{"FOO=old", "ENVVAULT_TOKEN=private", "PATH=/usr/bin"}, []secret{{"FOO", "new"}, {"BAR", "line\n2"}})
	if e != nil {
		t.Fatal(e)
	}
	got := strings.Join(env, "|")
	if strings.Contains(got, "private") || strings.Contains(got, "old") || !strings.Contains(got, "FOO=new") || !strings.Contains(got, "BAR=line\n2") {
		t.Fatal("bad environment")
	}
	for _, s := range [][]secret{{{"ENVVAULT_TOKEN", "a"}}, {{"BAD-NAME", "a"}}, {{"X", "1"}, {"X", "2"}}, {{"X", "\x00"}}} {
		if _, e := childEnv(nil, s); e == nil {
			t.Error("invalid variables accepted")
		}
	}
}
func TestFetch(t *testing.T) {
	token := strings.Repeat("a", 64)
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/cli/secrets" || r.Header.Get("Authorization") != "Bearer "+token {
			t.Error("bad request")
		}
		w.Write([]byte(`{"secrets":[{"name":"A","value":"b"}]}`))
	}))
	defer s.Close()
	v, e := fetchSecrets(context.Background(), s.URL, token)
	if e != nil || len(v) != 1 || v[0].Value != "b" {
		t.Fatal("fetch failed", e)
	}
}
func TestRedirectRejected(t *testing.T) {
	called := false
	target := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { called = true }))
	defer target.Close()
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, target.URL, 302) }))
	defer s.Close()
	if _, e := fetchSecrets(context.Background(), s.URL, strings.Repeat("a", 64)); e == nil || called {
		t.Fatal("followed redirect")
	}
}
