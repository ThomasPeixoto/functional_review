# Validação do piloto (app estático)

App para validar a triagem e a extração feitas pelo agy no piloto da revisão sobre abordagem funcional em peixes recifais do Atlântico Ocidental. É HTML + JS puro, sem servidor e sem dependências: abre direto no navegador ou pelo GitHub Pages.

## Como usar
1. Abra `index.html` (ou o link do GitHub Pages) e entre com seu nome.
2. **Triagem cega (100 abstracts) primeiro.** As respostas do modelo ficam escondidas, e a concordância só aparece quando os 100 estiverem respondidos.
3. **Extração:** ~23 itens por artigo (níveis funcionais e atributos aparecem só quando o modelo disse "sim", seguidos de "faltou algum?"); comece pela rodada 1. **Relações:** 60 relações com resposta funcional, sorteadas. Em "incorreto", a correção é estruturada, sem texto livre, para comparar revisores.
4. As respostas ficam salvas **neste navegador**. Ao terminar (ou para continuar em outro computador), clique em **Exportar respostas** e envie o `.json`. **Importar** carrega um `.json` exportado antes.

As cores destacam grupos de termos (Atlântico Ocidental, fora da área, funcional, método e escala, resultado); clique na legenda para ligar ou desligar cada grupo. A lista de termos fica em `highlight.js`.

Atalhos: `Ctrl+←/→` navega, `Ctrl+Enter` salva e avança. Na triagem, `1/2/3` responde Atlântico Ocidental sim/não/incerto e `7/8/9` responde funcional sim/não/incerto.

## Publicar no GitHub Pages
Este diretório é a raiz do repositório `ThomasPeixoto/functional_review`; o workflow `.github/workflows/pages.yml` publica no GitHub Pages a cada push para `main` (Settings → Pages → Source: GitHub Actions). O `data.js` traz metadados, abstracts (como o OpenAlex distribui) e os trechos curtos citados pelo modelo. Não traz PDFs nem texto completo.
Pages a partir de repositório privado exige plano pago do GitHub. Num repositório público, o conteúdo de `data.js` fica visível para qualquer pessoa.

## Regerar e juntar
- `python3 scripts/13_build_validation_app.py` regera `data.js` com os mesmos abstracts, artigos e relações da planilha `validation_pilot.xlsx` (a planilha ainda usa o formato antigo de 15 campos). A versão muda com a data, e o app avisa ao importar respostas de outra versão.
- Coloque os `.json` exportados em `validation/responses/` e rode `python3 scripts/14_merge_validation.py`. Saem tabelas e o `summary.md` em `validation/results/`, com o kappa de cada revisor contra o modelo, o kappa entre revisores e a acurácia por campo.
