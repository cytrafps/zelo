package departement

import "testing"

func TestAt(t *testing.T) {
	cases := []struct {
		name     string
		lat, lon float64
		want     string
	}{
		{"Reims, cathédrale", 49.2536, 4.0341, "51"},
		{"Laon", 49.5641, 3.6199, "02"},
		{"Charleville-Mézières", 49.7621, 4.7262, "08"},
		{"Paris, Notre-Dame", 48.8530, 2.3499, "75"},
		{"Ajaccio", 41.9192, 8.7386, "2A"},
		{"Bastia", 42.6977, 9.4508, "2B"},
		{"Marseille", 43.2965, 5.3698, "13"},
		{"Brest", 48.3904, -4.4861, "29"},
		{"Strasbourg", 48.5734, 7.7521, "67"},
		{"Marseille, Vieux-Port", 43.2951, 5.3740, "13"},
		{"Valréas, enclave du Vaucluse dans la Drôme", 44.3836, 4.9906, "84"},
		{"Pointe-à-Pitre", 16.2411, -61.5331, "971"},
		{"Fort-de-France", 14.6037, -61.0731, "972"},
		{"Cayenne", 4.9372, -52.3260, "973"},
		{"Saint-Denis de La Réunion", -20.8789, 55.4481, "974"},
		{"Mamoudzou", -12.7806, 45.2278, "976"},
		{"Bruxelles", 50.8503, 4.3517, ""},
		{"Manche, au large", 50.0, -1.0, ""},
	}
	for _, c := range cases {
		if got := At(c.lat, c.lon); got != c.want {
			t.Errorf("%s : %q, veut %q", c.name, got, c.want)
		}
	}
}

func BenchmarkAt(b *testing.B) {
	for b.Loop() {
		At(49.2536, 4.0341)
	}
}
