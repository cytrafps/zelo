package reserve

import (
	"strings"
	"testing"
)

func TestFor(t *testing.T) {
	if For("way/1") != nil {
		t.Error("parking qui ne se réserve pas : nil attendu")
	}
	b := For("way/87834494") // Gare de Reims Clairmarais P1 (Effia)
	if b == nil || b.Platform != "Onepark" || b.Checked == "" || b.Night == "" {
		t.Fatalf("%+v", b)
	}
	// Lien direct vers la page publique, sans paramètre de suivi.
	for id, b := range table {
		if !strings.HasPrefix(b.URL, "https://") || strings.ContainsAny(b.URL, "?#") {
			t.Errorf("%s : lien %q", id, b.URL)
		}
	}
}
