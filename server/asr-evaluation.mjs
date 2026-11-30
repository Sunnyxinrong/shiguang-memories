export function normalize(text) { return String(text).normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,''); }
export function characterErrors(reference,hypothesis) {
  const a=Array.from(normalize(reference)),b=Array.from(normalize(hypothesis));
  let prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){const row=[i];for(let j=1;j<=b.length;j++)row[j]=Math.min(row[j-1]+1,prev[j]+1,prev[j-1]+Number(a[i-1]!==b[j-1]));prev=row;}
  return {edits:prev[b.length],characters:a.length,cer:a.length?prev[b.length]/a.length:null};
}
export function evaluateTrials(trials) {
  const scored=trials.filter(t=>t.reference?.trim()).map(t=>({...t,score:characterErrors(t.reference,t.hypothesis),critical:(t.criticalTerms || []).map(term=>({term,matched:normalize(t.hypothesis).includes(normalize(term))}))}));
  const edits=scored.reduce((n,t)=>n+t.score.edits,0),characters=scored.reduce((n,t)=>n+t.score.characters,0);
  const terms=scored.flatMap(t=>t.critical);
  return {status:scored.length?'待人工复听确认':'尚无实录标注，不能报告识别准确率',trialCount:trials.length,scoredCount:scored.length,speakers:new Set(scored.map(t=>t.speaker)).size,edits,characters,cer:characters?edits/characters:null,criticalTerms:terms.length,criticalMatches:terms.filter(t=>t.matched).length,notes:['上海话输出可能为普通话。参考文本应按约定的普通话转写规范标注。','CER 按字符计算，忽略标点、空格和大小写；不做同义改写或数字转换。','关键字匹配只辅助检查；人名、地点、年份和否定句必须人工复听。','这里的试录不是独立 holdout 基准；正式验收应按说话人划分调试集与留出集。'],trials:scored};
}
