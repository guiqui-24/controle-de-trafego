// Junta os arquivos de src/ num único dist/Code.gs, pronto para copiar e colar no Apps Script.
// Uso: npm run build
'use strict';
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const src = path.join(raiz, 'src');
const arquivos = fs.readdirSync(src).filter((f) => f.endsWith('.gs')).sort();

const partes = arquivos.map((f, i) => {
  const txt = fs.readFileSync(path.join(src, f), 'utf8').replace(/\s+$/, '');
  // o 1º arquivo abre com a assinatura do projeto; os outros ganham um marcador com o nome
  return i === 0 ? `${txt}\n` : `// ----- ${f} -----\n${txt}\n`;
});

const saida = partes.join('\n');
fs.mkdirSync(path.join(raiz, 'dist'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'dist', 'Code.gs'), saida);
console.log(`dist/Code.gs gerado a partir de ${arquivos.length} arquivos (${saida.split('\n').length} linhas).`);
