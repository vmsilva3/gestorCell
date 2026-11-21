/**
 * Erro de regra de negócio. `codigo` é estável e pode ser usado pela interface
 * para escolher a mensagem; `message` já vem em português para o lojista.
 */
export class ErroDominio extends Error {
  readonly codigo: string;

  constructor(codigo: string, mensagem: string) {
    super(mensagem);
    this.name = 'ErroDominio';
    this.codigo = codigo;
  }
}
