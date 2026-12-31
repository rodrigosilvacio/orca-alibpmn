import { converter } from "./rascunho";
import { ler, tamanho } from './leitura';
self.onmessage = async ({ data: file }) => {
    try {
        if(file.resultado) return self.postMessage({xml:await converter(file)});
        tamanho(file.size);
        self.postMessage(await ler(await file.text()));
    }
    catch (e) {
        self.postMessage({ erro: String(e).replace(/^Error: /, '') });
    }
};
