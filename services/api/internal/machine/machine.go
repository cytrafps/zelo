// Package machine lit l'espace disque et la mémoire de la machine qui porte Zelo. Depuis un conteneur,
// le noyau donne ceux de la machine, pas ceux du conteneur : /proc/meminfo n'est pas cloisonné, et le
// disque d'un overlay est celui qui le porte.
package machine

// Usage : une taille et ce qu'il en reste, en octets.
type Usage struct {
	Total uint64 `json:"total"`
	Free  uint64 `json:"free"`
}
