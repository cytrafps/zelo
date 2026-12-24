//go:build !linux

package machine

import "errors"

var errOther = errors.New("disque et mémoire : seulement sous Linux")

func Disk(string) (Usage, error) { return Usage{}, errOther }
func Memory() (Usage, error)     { return Usage{}, errOther }
