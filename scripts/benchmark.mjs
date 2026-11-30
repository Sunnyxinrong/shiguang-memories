import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { ruleExtract } from '../server/extractor.mjs';
const samples=JSON.parse(await readFile(new URL('../tests/holdout.json',import.meta.url),'utf8'));
let yearCorrect=0,exactPeople=0,tp=0,fp=0,fn=0;const failures=[];
for(const [i,sample]of samples.entries()){
  const result=ruleExtract(sample.text,{birthYear:sample.birthYear})[0];const expected=new Set(sample.people),predicted=new Set(result.people);
  const yearOK=result.year===sample.year;const peopleOK=expected.size===predicted.size&&[...expected].every(p=>predicted.has(p));
  yearCorrect+=Number(yearOK);exactPeople+=Number(peopleOK);
  for(const p of predicted)expected.has(p)?tp++:fp++;for(const p of expected)if(!predicted.has(p))fn++;
  if(!yearOK||!peopleOK)failures.push({sample:i+1,text:sample.text,expected:{year:sample.year,people:sample.people},actual:{year:result.year,people:result.people}});
}
const precision=tp/(tp+fp||1),recall=tp/(tp+fn||1);
const report={dataset:'40 条开发者编写的合成回归样本；非独立盲测 holdout，非真实老人语音，不含 ASR 误差。仅测本地规则基线，不代表实际用户准确率。',samples:samples.length,yearAccuracy:yearCorrect/samples.length,peopleExactAccuracy:exactPeople/samples.length,peoplePrecision:precision,peopleRecall:recall,peopleF1:2*precision*recall/(precision+recall||1),failures};
await mkdir(new URL('../reports/',import.meta.url),{recursive:true});await writeFile(new URL('../reports/benchmark.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(`样本: ${samples.length}\n年份准确率: ${(report.yearAccuracy*100).toFixed(1)}%\n人物集合完全匹配率: ${(report.peopleExactAccuracy*100).toFixed(1)}%\n人物 Precision / Recall / F1: ${precision.toFixed(3)} / ${recall.toFixed(3)} / ${report.peopleF1.toFixed(3)}\n失败样本: ${failures.length}\n完整报告: reports/benchmark.json`);
