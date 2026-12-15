# Aviso, prévia no celular e PDF como único export

Aprovado em conversa em 15 de dezembro de 2026. O comportamento abaixo é o contrato.

## Regras

1. O aviso de erro fica no topo da tela. Ele não cobre o botão "Baixar currículo em PDF" nem a barra fixa do wizard.
2. As mensagens de validação usam acento: "é obrigatório", "inválido", "Mínimo".
3. No celular, durante o preenchimento, a prévia mostra o nome digitado sem abrir a gaveta. A gaveta continua disponível para a folha inteira.
4. A exportação do produto é PDF e JSON. Word, TXT e QR Code estão fora. O PRD diz isso.

## Prova

- `node tests/smoke-test.js` inclui a posição do aviso no celular.
- No navegador, em 390px, o nome digitado aparece na prévia do wizard e o botão de PDF recebe o clique no centro.
