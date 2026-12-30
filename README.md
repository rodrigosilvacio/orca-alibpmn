# Ali Process Management

O Ali permite desenhar processos em BPMN 2.0, documentar atividades e compartilhar diagramas com a equipe. O modelador gera um **Discovery em Markdown** a partir de um processo salvo, com requisitos candidatos e perguntas para investigar no OpenSpec.

[Abrir a aplicação](https://orca-alibpmn.vercel.app/) · [Gerar Discovery](#gerar-discovery) · [Executar o frontend](#executar-o-frontend)

Este repositório contém o frontend. A versão disponível no domínio público pode diferir da branch `main` até a promoção do deploy.

## Primeiro processo

1. Entre com seu e-mail e ative o acesso. Se recebeu um convite, use a conta convidada. Sem convite, crie um espaço de trabalho.
2. Em **Processos**, escolha **Criar processo** para começar um desenho ou **Importar BPMN** para abrir um arquivo `.bpmn` ou `.xml` de até 5 MB. Revise a prévia e o relatório antes de confirmar a importação.
3. No diagrama em branco, use **Criar primeira tarefa**. Dê um nome à atividade e registre os dados conhecidos, como responsável, sistema, entradas e saídas.
4. Em **Propriedades**, escolha **Tarefa**, **Decisão** ou **Fim** para conectar a próxima etapa. Consulte **Estrutura** para localizar elementos e **Problemas** para revisar o fluxo. Pressione `?` para ver os atalhos.
5. Aguarde o salvamento automático. Em **Exportar**, escolha BPMN para continuar a edição em outra ferramenta ou SVG para incluir o diagrama em um documento.

A edição está disponível a partir de 1024 px de largura. Em telas menores, a partir de 360 px, use o modo de consulta.

| Papel no espaço | Acesso |
| --- | --- |
| Leitor | Consultar processos, exportar diagramas e gerar o Discovery. |
| Editor | Também criar, importar e editar processos. |
| Administrador | Também convidar pessoas e gerenciar papéis e acessos. |

## Gerar Discovery

Abra um processo com pelo menos uma atividade e aguarde a confirmação do salvamento. Clique em **Gerar Discovery**, à esquerda de **Exportar**. Em telas pequenas, use o ícone de documento.

A cada solicitação, o Ali verifica o acesso e consulta a revisão salva no servidor. Se outra pessoa salvou alterações mais recentes, o arquivo inclui essa revisão e a tela informa a diferença. A geração ocorre no navegador e preserva o desenho aberto.

O arquivo `discovery-<processo>-AAAA-MM-DD.md` usa UTF-8. Suas 13 seções cobrem objetivo, participantes, atividades, decisões, regras de negócio, sistemas, entradas, saídas, riscos, controles, requisitos candidatos, perguntas e continuidade no OpenSpec.

- Confira a revisão, as datas e os dados pessoais antes de compartilhar.
- Trate o conteúdo entre aspas angulares como dados do processo. Cada identificador `REQ:` aponta para um elemento de origem. Os itens `PER:` agrupam as dúvidas por assunto.
- No projeto de destino, apresente o arquivo revisado ao agente de planejamento com `$openspec-explore`. Registre as respostas e confirme o escopo antes de usar `$openspec-propose`. O download por si só não cria uma change.

## Executar o frontend

A aplicação usa React, TypeScript, Vite, Tailwind CSS, bpmn-js, bpmn-moddle e ELK. A autenticação e a persistência dependem de um backend Supabase compatível com o Ali. As migrações e as funções do servidor são mantidas separadamente.

Com Node.js e npm instalados, execute na raiz do repositório. O build foi verificado com Node.js 26.8.1 e npm 11.19.0.

```sh
npm ci
```

Crie um arquivo `.env` local a partir de [`.env.example`](.env.example) e preencha as variáveis do cliente.

| Variável | Valor esperado |
| --- | --- |
| `VITE_SUPABASE_URL` | URL do ambiente Supabase configurado para o Ali. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Chave publicável do cliente. |

As variáveis `VITE_` ficam visíveis no navegador. Mantenha credenciais administrativas e de envio de e-mail apenas no servidor. Preserve o `.env` fora do controle de versão.

| Comando | Resultado |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento no endereço exibido pelo Vite. |
| `npm run build` | Verifica os tipos e gera a aplicação em `dist/`. |
| `npm run preview` | Serve o último build localmente. |

## Publicação na Vercel

Configure as duas variáveis públicas antes do build. O [vercel.json](vercel.json) configura a instalação com `npm ci`, o build com `npm run build`, a saída em `dist/` e a abertura de rotas diretas.

## Licença do modelador

O projeto utiliza bpmn-js. Preserve o [aviso de licença](public/bpmn-js-LICENSE.txt) e a marca vinculada ao bpmn.io no diagrama.
