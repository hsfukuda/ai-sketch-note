import {execFileSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, rmSync, writeFileSync} from 'node:fs';
import path from 'node:path';

const [source, directory] = process.argv.slice(2);
if (!source || !directory) throw new Error('Uso: node scripts/make-session-fixtures.mjs fala-real.wav pasta');
if (process.platform !== 'darwin') throw new Error('A fala sintética deste gerador usa o comando say do macOS.');
mkdirSync(directory,{recursive:true});
const out=path.resolve(directory);
const temp=mkdtempSync(path.join(out,'.turnos-'));
const turns=[
  {voice:'Eddy (Português (Brasil))',language:'pt-BR',text:'O almoxarifado travou. Por causa do bloqueio de estoque, a entrega atrasou dois dias. A equipe decidiu conferir as notas, separar os lotes e avisar os clientes.'},
  {voice:'Flo (Inglês (EUA))',language:'en',text:'The pilot was not canceled. We evaluated ten orders, and eight of them arrived on time. That is eighty percent for the original period.'},
  {voice:'Eddy (Espanhol (Espanha))',language:'es',text:'Confirmo que el proveedor entregó a tiempo. La revisión identificó que el bloqueo del inventario fue la causa del retraso. La decisión fue mantener al proveedor.'},
  {voice:'Eddy (Português (Brasil))',language:'pt-BR',text:'Uma correção posterior: o prazo planejado era de cinco dias, mas agora são sete dias. Os cinco dias são o valor antigo. O piloto continua com dois lotes.'},
  {voice:'Flo (Inglês (EUA))',language:'en',text:'Keep the comparison on the board: direct delivery is faster, while scheduled delivery gives the team more control. We will keep the scheduled option for the pilot.'},
  {voice:'Eddy (Português (Brasil))',language:'pt-BR',text:'A sequência é conferir o estoque, liberar os lotes e comunicar o prazo. Oitenta por cento era o resultado anterior. O novo resultado ficou em noventa por cento depois da conferência.'},
];

const ffmpeg=args=>execFileSync('ffmpeg',['-nostdin','-hide_banner','-v','error','-y',...args],{stdio:['ignore','ignore','inherit']});
const addNoise=(input,name)=>ffmpeg(['-i',input,'-f','lavfi','-i','anoisesrc=c=pink:r=16000:a=0.025:seed=23',
  '-filter_complex','[0:a]aresample=16000,aformat=channel_layouts=mono[voz];[voz][1:a]amix=inputs=2:duration=first:normalize=0',
  '-c:a','pcm_s16le',path.join(out,name)]);
try {
  const input=[];
  const filters=[];
  for (const [i, turn] of turns.entries()) {
    const file=path.join(temp,i+'.aiff');
    execFileSync('/usr/bin/say',['-v',turn.voice,'-r','152','-o',file,turn.text],{stdio:['ignore','ignore','inherit']});
    const length=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','csv=p=0',file],{encoding:'utf8'}).trim());
    if (!Number.isFinite(length)||length<=0) throw new Error('O macOS não gerou voz. Rode o comando em um terminal com acesso ao serviço de vozes.');
    input.push('-i',file);
    filters.push('['+i+':a]aresample=16000,aformat=channel_layouts=mono,apad=pad_dur=0.35[t'+i+']');
  }
  const clean=path.join(out,'multilingue-longo.wav');
  ffmpeg([...input,'-filter_complex',filters.join(';')+';'+turns.map((_,i)=>'[t'+i+']').join('')+'concat=n='+turns.length+':v=0:a=1',
    '-c:a','pcm_s16le',clean]);
  addNoise(source,'pt-br-ruido.wav');
  addNoise(clean,'multilingue-longo-ruido.wav');
  writeFileSync(path.join(out,'referencia-multilingue.json'),JSON.stringify(turns,null,2)+'\n');
  console.log('Gerados WAVs com ruído e gravação multilíngue sintética em '+out);
} finally {
  rmSync(temp,{recursive:true,force:true});
}
