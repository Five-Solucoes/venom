<?php
namespace App\Services;
use App\Models\{Pedido, User};
abstract class Base { protected function registrar(string $x): void {} }
class Caixa extends Base
{
    public function __construct(private Pedido $pedido, protected ?User $dono = null) {}
    public function fechar(Pedido $p, int $n = 1): self { $this->registrar('a'); return $this; }
    public function total(): int { return 2; } // total() em comentário
    public function pedido(): Pedido { return $this->pedido; }
}
function soma($a, $b) { return $a + $b; }
