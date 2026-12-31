export function ajustarTela(editor, editar) {
    const tela = editor.get('canvas');
    const { width, height } = tela.getSize();
    if (!width || !height) return;
    const formas = editor.get('elementRegistry').getAll().filter(x => x.parent && !x.labelTarget);
    if (formas.length === 1 && formas[0].type === 'bpmn:StartEvent') {
        const evento = formas[0];
        // Reserva à direita o espaço do atalho ligado ao início.
        tela.viewbox({
            x: evento.x + evento.width / 2 - width / 2 + (editar ? 110 : 0),
            y: evento.y + evento.height / 2 - height / 2, width, height
        });
    } else if(formas.length) {
        const { inner } = tela.viewbox(false);
        // Mantém as extremidades do fluxo afastadas da paleta e do zoom.
        const margemX = editar ? 80 : 12;
        const margemY = 58;
        const ideal = Math.min(1,
            Math.max(width * .6, width - 2 * margemX) / inner.width,
            Math.max(height * .6, height - 2 * margemY) / inner.height);
        const escala=Math.max(.5,ideal)
        const inicio=formas.find(x=>x.type==='bpmn:StartEvent')
        const x=inicio?.x??inner.x, y=inicio?.y??inner.y
        tela.viewbox({
            x: ideal<.5?Math.max(inner.x-margemX/escala,x-width/4/escala):inner.x + (inner.width - width / escala) / 2,
            y: ideal<.5?y-height/2/escala:inner.y + (inner.height - height / escala) / 2,
            width: width / escala, height: height / escala
        });
    }
}
