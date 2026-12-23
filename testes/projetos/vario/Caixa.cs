namespace X;
public class Caixa {
  public async Task<int> Fechar(int a) { return Abrir(a); }
  private int Abrir(int a) => a;
}
