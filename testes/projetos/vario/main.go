package main
import "fmt"
type Loja struct{ Nome string }
func (l *Loja) Abrir() string { return saudar(l.Nome) }
func saudar(n string) string { return "oi " + n }
func main() { l := &Loja{Nome: "x"}; fmt.Println(l.Abrir()) }
