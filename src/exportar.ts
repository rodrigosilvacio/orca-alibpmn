export async function exportar(editor, nome: string, formato: string, rotulo = '') {
    let dados;
    if (formato === 'svg') {
        const { svg } = await editor.saveSVG();
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
        const root = doc.documentElement;
        if (root.localName !== 'svg' || doc.querySelector('script,foreignObject,image,animate,set,iframe,style'))
            throw Error();
        for (const el of doc.querySelectorAll('*'))
            for (const a of el.attributes) {
                if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !a.value.startsWith('#')) || /url\(\s*[^#]/i.test(a.value))
                    el.removeAttribute(a.name);
            }
        root.style.backgroundColor = getComputedStyle(document.querySelector('.editor')!).backgroundColor;
        dados = new XMLSerializer().serializeToString(root);
    }
    else
        dados = (await editor.saveXML({ format: true })).xml;
    if (rotulo) {
        const doc = new DOMParser().parseFromString(dados, 'application/xml');
        const root = doc.documentElement;
        if (formato === 'svg') {
            const titulo = doc.createElementNS(root.namespaceURI, 'title');
            titulo.textContent = rotulo;
            root.prepend(titulo);
        } else root.setAttribute('exporter', 'Ali · ' + rotulo);
        dados = new XMLSerializer().serializeToString(doc);
        nome = rotulo + '-' + nome;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([dados], { type: formato === 'svg' ? 'image/svg+xml' : 'application/xml' }));
    a.download = nome.replace(/[<>:"/\\|?*\p{Cc}]/gu, '-').slice(0, 100) + '-' + new Date().toISOString().slice(0, 10) + '.' + formato;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
