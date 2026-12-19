# Rascunho protegido, ordem das seções no PDF e link do projeto

Correção pedida em conversa em 18 de dezembro de 2026. O comportamento abaixo é o contrato.

## Regras

1. Escolher um personagem, ou começar em branco, pede confirmação quando isso apagaria conteúdo da pessoa. Cancelar mantém o rascunho e a tela. Um personagem escolhido e não editado é trocado sem pergunta.
2. O PDF segue a ordem de `enabledSections`, como a prévia. Nos modelos com coluna lateral, habilidades e idiomas continuam nela.
3. O link do projeto aparece clicável na prévia e no PDF, abaixo do nome. Link inválido não aparece.

## Prova

- `node tests/smoke-test.js` cobre as três regras.
- `tests/e2e/critical-flow.spec.js` cobre a confirmação no navegador.
