'use strict';
const fs = require('fs');
const path = require('path');

const raiz = path.join(__dirname, '..');
const src = path.join(raiz, 'src');
const arquivos = fs.readdirSync(src).filter((f) => f.endsWith('.gs')).sort();

const saida = arquivos.map((f) => fs.readFileSync(path.join(src, f), 'utf8').replace(/\s+$/, '') + '\n').join('\n');
fs.mkdirSync(path.join(raiz, 'dist'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'dist', 'Code.gs'), saida);
console.log(`dist/Code.gs gerado a partir de ${arquivos.length} arquivos (${saida.split('\n').length} linhas).`);
