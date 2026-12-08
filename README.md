# Revisão da extração de métodos (app estático)

App para revisar as decisões do agente de métodos na revisão sobre abordagem funcional em peixes recifais (Atlântico Ocidental + Pacífico Leste Tropical). É HTML + JS puro: abre direto no navegador ou pelo GitHub Pages.

- **Amostra:** 60 artigos em 6 grupos de 10, sorteados por estrato da base de elegibilidade dada pelo modelo.
- **Em cada decisão:** marque certo, errado ou não dá para saber. Quando for errado, indique o valor certo.
- **Respostas:** ficam salvas neste navegador. Ao terminar, use **Exportar respostas** e envie o `.json`.
- **Texto completo:** vem junto, mas criptografado (AES-GCM, com chave derivada de uma senha por PBKDF2), porque o repositório é público. O site pede a senha do projeto uma vez e só decifra no navegador de quem a tem.
- **Tema:** o botão no topo alterna entre automático, claro e escuro.

O app anterior (validação do piloto, de 02 a 04/12) continua em [`antigo/`](antigo/), para quem ainda precisa exportar respostas salvas nele.
