package machine

import (
	"strings"
	"testing"
)

func TestParseMemory(t *testing.T) {
	u, err := parseMemory(strings.NewReader("MemTotal:       10240000 kB\nMemFree:          204800 kB\nMemAvailable:    2048000 kB\nHugePages_Total:       0\n"))
	if err != nil || u.Total != 10240000<<10 || u.Free != 2048000<<10 {
		t.Fatalf("%+v, %v", u, err)
	}
	if _, err := parseMemory(strings.NewReader("MemTotal: 1 kB\n")); err == nil {
		t.Fatal("mémoire libre inconnue : attendu une erreur")
	}
}

func TestRealMachine(t *testing.T) {
	for name, read := range map[string]func() (Usage, error){"disque": func() (Usage, error) { return Disk("/") }, "mémoire": Memory} {
		if u, err := read(); err != nil || u.Total == 0 || u.Free > u.Total {
			t.Errorf("%s : %+v, %v", name, u, err)
		}
	}
}
