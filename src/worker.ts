import { ler, tamanho } from './leitura';
self.onmessage = async ({ data: file }) => {
    try {
        tamanho(file.size);
        self.postMessage(await ler(await file.text()));
    }
    catch (e) {
        self.postMessage({ erro: String(e).replace(/^Error: /, '') });
    }
};
