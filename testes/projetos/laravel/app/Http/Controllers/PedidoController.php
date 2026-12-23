<?php

namespace App\Http\Controllers;

use App\Models\Pedido;
use App\Services\Caixa;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class PedidoController extends Controller
{
    public function __construct(private Caixa $caixa) {}

    public function index(Request $request)
    {
        $lista = Pedido::where('a', 1)->orderBy('id')->get();
        $um = Pedido::find(1);
        $um->itens();
        $this->caixa->fechar($um)->total();
        $this->caixa->pedido()->total();
        $novo = new Pedido();
        $novo->codigo = Pedido::ABERTO;
        Pedido::ativos();
        Cache::remember('x', 1, fn () => 2);
        $nome = $request->input('nome');
        $x = \App\Services\soma(1, 2);
        collect([1])->map(function (Pedido $z) { return $z->total(); });
        return view('pedidos.lista', ['v' => config('app.name'), 'r' => route('pedidos.index')]);
    }
}
