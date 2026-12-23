public class Pedido {
  private int total;
  public int calcular(int a) { return a + somarTaxa(a); }
  static int somarTaxa(int a) { return a; }
}
