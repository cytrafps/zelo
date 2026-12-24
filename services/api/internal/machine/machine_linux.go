package machine

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"
	"syscall"
)

// Disk donne le disque qui porte path ; Free est ce qu'un programme ordinaire peut encore écrire.
func Disk(path string) (Usage, error) {
	var s syscall.Statfs_t
	if err := syscall.Statfs(path, &s); err != nil {
		return Usage{}, err
	}
	size := uint64(s.Bsize)
	return Usage{Total: s.Blocks * size, Free: s.Bavail * size}, nil
}

func Memory() (Usage, error) {
	f, err := os.Open("/proc/meminfo")
	if err != nil {
		return Usage{}, err
	}
	defer f.Close()
	return parseMemory(f)
}

// parseMemory lit MemTotal et MemAvailable : ce qu'un programme peut encore prendre sans échange,
// cache compris, et non MemFree, toujours presque nul sur une machine qui tourne.
func parseMemory(r io.Reader) (Usage, error) {
	var u Usage
	for s := bufio.NewScanner(r); s.Scan(); {
		var name string
		var kb uint64
		if n, _ := fmt.Sscanf(s.Text(), "%s %d kB", &name, &kb); n != 2 {
			continue
		}
		switch name {
		case "MemTotal:":
			u.Total = kb << 10
		case "MemAvailable:":
			u.Free = kb << 10
		}
	}
	if u.Total == 0 || u.Free == 0 {
		return Usage{}, errors.New("/proc/meminfo : MemTotal ou MemAvailable absent")
	}
	return u, nil
}
