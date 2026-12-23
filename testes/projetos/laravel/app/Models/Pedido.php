<?php
namespace App\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
class Pedido extends Model
{
    const ABERTO = 'aberto';
    public string $codigo = '';
    public function itens(): HasMany { return $this->hasMany(Item::class); }
    public function scopeAtivos($q) { return $q->where('status', self::ABERTO); }
    public function total(): float { return 1; }
}
