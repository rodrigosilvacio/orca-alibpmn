// Só propagar parâmetros da lista, inclusive no retorno pela barra lateral.
export function filtros() {
    const origem = new URLSearchParams(location.search);
    const params = new URLSearchParams();
    for (const nome of ['autor', 'busca', 'area', 'dono', 'agrupar', 'bloco', 'filtro']) {
        if (origem.get(nome)) params.set(nome, origem.get(nome));
    }
    return params;
}
export function atualizarFiltro(nome, valor) {
    const params = filtros();
    if (valor) params.set(nome, valor);
    else params.delete(nome);
    history.replaceState(history.state, '', params.size ? '/?' + params : '/');
}
