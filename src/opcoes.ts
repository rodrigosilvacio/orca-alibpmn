export const perguntas=[
 ['Com que frequência este processo acontece?','Várias vezes por dia','Toda semana','Todo mês ou menos'],
 ['As regras são sempre as mesmas?','Sempre iguais','Iguais, com exceções','Dependem de avaliação'],
 ['Como as informações chegam?','Campos ou planilhas','E-mails, documentos ou conversas','Os dois'],
 ['Como os sistemas são usados?','Trocam dados por integração','Somente pela tela','Não há sistema'],
 ['O que acontece se houver um erro?','Fácil de corrigir','Gera retrabalho','Causa prejuízo ou risco sério']
]
export const tipos={
 Gargalo:'O trabalho espera em fila',
 Desperdício:'Esforço que não melhora o resultado, como redigitar ou refazer',
 Redundância:'A mesma coisa é feita ou conferida mais de uma vez',
 Ineficiência:'A etapa é mais longa ou complicada do que precisa',
 Outro:'O problema tem outra causa'
}
export const caminhos={
 'Melhorar o processo antes':'Definir regras e eliminar etapas redundantes antes de automatizar.',
 'Manter com pessoas':'Preservar a decisão humana quando o volume é baixo ou o erro é grave e exige responsabilidade.',
 'Integração ou fluxo simples':'Trocar dados diretamente entre sistemas com regras estáveis.',
 RPA:'Um robô preenche telas quando as regras são estáveis, o volume é alto, os dados são estruturados e só há acesso pela tela.',
 'Skill de LLM':'Uma pessoa inicia e confere uma tarefa repetida de leitura ou escrita feita com IA.',
 'Aplicação desenvolvida com IA':'Criar um sistema sob medida com apoio de IA para suprir a falta de telas, histórico, permissões ou colaboração.',
 'Agente de IA':'A IA interpreta situações e escolhe entre várias ações em sistemas, com supervisão humana.'
}
