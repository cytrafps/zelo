package httpapi

import (
	"compress/gzip"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

// minGzip : en dessous, l'en-tête et la fin gzip (environ 20 octets) mangent le gain. Une
// réponse plus courte part telle quelle (erreurs, petits objets).
const minGzip = 1024

var gzips = sync.Pool{New: func() any { w, _ := gzip.NewWriterLevel(nil, gzip.DefaultCompression); return w }}

// compress : gzip des réponses JSON et texte quand le client l'accepte. L'app n'a rien à faire :
// OkHttp (Android) et NSURLSession (iOS) demandent gzip et décompressent d'eux-mêmes. Le flux
// temps réel (passage en WebSocket) et les requêtes HEAD ne passent pas par là.
func compress(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodHead || r.Header.Get("Upgrade") != "" || !acceptsGzip(r.Header.Get("Accept-Encoding")) {
			next.ServeHTTP(w, r)
			return
		}
		w.Header().Add("Vary", "Accept-Encoding")
		g := &gzipWriter{ResponseWriter: w}
		defer g.close()
		next.ServeHTTP(g, r)
	})
}

// acceptsGzip : « gzip » figure dans Accept-Encoding sans q=0.
func acceptsGzip(h string) bool {
	for _, part := range strings.Split(h, ",") {
		name, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		if strings.EqualFold(strings.TrimSpace(name), "gzip") {
			if v, ok := strings.CutPrefix(strings.TrimSpace(params), "q="); ok {
				q, err := strconv.ParseFloat(v, 64)
				return err == nil && q > 0
			}
			return true
		}
	}
	return false
}

// gzipWriter garde le début de la réponse jusqu'à minGzip octets, puis décide : compressée si
// c'est du JSON ou du texte assez long, telle quelle sinon.
type gzipWriter struct {
	http.ResponseWriter
	status int
	buf    []byte
	gz     *gzip.Writer
	raw    bool
}

func (g *gzipWriter) WriteHeader(code int) {
	if g.status == 0 {
		g.status = code
	}
}

func (g *gzipWriter) Write(p []byte) (int, error) {
	if g.status == 0 {
		g.status = http.StatusOK
	}
	switch {
	case g.gz != nil:
		return g.gz.Write(p)
	case g.raw:
		return g.ResponseWriter.Write(p)
	case !compressible(g.Header(), g.status):
		g.raw = true
		g.ResponseWriter.WriteHeader(g.status)
		return g.ResponseWriter.Write(p)
	}
	g.buf = append(g.buf, p...)
	if len(g.buf) >= minGzip {
		h := g.Header()
		h.Set("Content-Encoding", "gzip")
		h.Del("Content-Length")
		g.ResponseWriter.WriteHeader(g.status)
		g.gz = gzips.Get().(*gzip.Writer)
		g.gz.Reset(g.ResponseWriter)
		if _, err := g.gz.Write(g.buf); err != nil {
			return 0, err
		}
		g.buf = nil
	}
	return len(p), nil
}

// close termine le flux gzip, ou envoie telle quelle une réponse restée sous minGzip.
func (g *gzipWriter) close() {
	if g.gz != nil {
		g.gz.Close()
		gzips.Put(g.gz)
		return
	}
	if g.raw || g.status == 0 {
		return
	}
	g.ResponseWriter.WriteHeader(g.status)
	if len(g.buf) > 0 {
		g.ResponseWriter.Write(g.buf)
	}
}

func compressible(h http.Header, status int) bool {
	if status < 200 || status == http.StatusNoContent || status == http.StatusNotModified || h.Get("Content-Encoding") != "" {
		return false
	}
	ct := h.Get("Content-Type")
	return strings.HasPrefix(ct, "application/json") || strings.HasPrefix(ct, "text/")
}
