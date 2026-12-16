#!/usr/bin/env node
// Grava a senha de acesso (só o resumo dela) ou a chave do OCI GenAI no arquivo de
// configuração do serviço, perguntando sem mostrar o que é digitado.
//
//   sudo node scripts/configurar.mjs senha /etc/sketchnote/env
//   sudo node scripts/configurar.mjs chave /etc/sketchnote/env
//
// Depois: sudo systemctl restart sketchnote

import { readFileSync, writeFileSync, existsSync, chmodSync } from 'node:fs';
import { hashPassword } from '../auth.mjs';

const [what, file = '/etc/sketchnote/env'] = process.argv.slice(2);
if (!['senha', 'chave'].includes(what)) {
  console.error('uso: node scripts/configurar.mjs senha|chave [arquivo]');
  console.error('Escreva a palavra "senha" ou "chave", não o valor: o valor é perguntado depois, sem aparecer na tela.');
  if (what) console.error('Se você digitou um valor de verdade aqui, ele ficou no histórico: rode  history -c  e troque esse valor.');
  process.exit(2);
}

/** Lê uma linha do terminal sem mostrar o que é digitado. */
function ask(prompt) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) { reject(new Error('rode num terminal (o valor não pode vir por pipe)')); return; }
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    let value = '';
    const onData = (chunk) => {
      for (const c of chunk) {
        if (c === '\r' || c === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          stdout.write('\n');
          resolve(value);
          return;
        }
        if (c === '\u0003') { stdout.write('\n'); process.exit(130); }
        if (c === '\u007f' || c === '\b') value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on('data', onData);
  });
}

let key;
let value;
if (what === 'senha') {
  const a = await ask('Nova senha de acesso: ');
  if (a.length < 10) { console.error('Use pelo menos 10 caracteres.'); process.exit(1); }
  const b = await ask('Repita a senha: ');
  if (a !== b) { console.error('As senhas não conferem.'); process.exit(1); }
  key = 'APP_PASSWORD_HASH';
  value = hashPassword(a);
} else {
  value = (await ask('Chave do OCI GenAI: ')).trim();
  if (!value) { console.error('Nada digitado.'); process.exit(1); }
  key = 'OCI_GENAI_API_KEY';
}

const lines = existsSync(file)
  ? readFileSync(file, 'utf8').split('\n').filter((l) => l && !l.startsWith(`${key}=`))
  : [];
lines.push(`${key}=${value}`);
writeFileSync(file, `${lines.join('\n')}\n`, { mode: 0o600 });
chmodSync(file, 0o600);
console.log(`${what === 'senha' ? 'Senha' : 'Chave'} gravada em ${file}. Agora: sudo systemctl restart sketchnote`);
